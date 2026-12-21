// Feedback notifications (Dec 20, 2026). Internal callers only
// (x-internal-secret): the DB trigger on a new bug row, and the daily
// pg_cron digest. Alerts go to the private support inbox through the
// existing transactional email infra, never to a group, and carry no
// message body and no sender email. Channel/version/device are
// device-reported and labeled unverified in the alert.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from 'jsr:@supabase/supabase-js@2/cors'
import {
  emailSendAccepted, isFeedbackBug, isUuid, selectDigestItems,
} from '../_shared/feedback-helpers.ts'

const ALERT_CAP_PER_HOUR = 5
const DIGEST_LIMIT = 50
const DIGEST_SCAN_LIMIT = 500

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const internalSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')
  const provided = req.headers.get('x-internal-secret') ?? ''
  if (!internalSecret || provided !== internalSecret) {
    return json({ error: 'Unauthorized' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(supabaseUrl, serviceKey)

  let body: Record<string, unknown> = {}
  try { body = await req.json() } catch { /* mode defaults below */ }
  const mode = String(body.mode || '')

  // A 200 response is not a sent email: suppressed/rate-limited sends
  // return success:false / queued:false in the body. Bookkeeping
  // (alert_sent_at / digest_sent_at) only sticks when this accepts.
  const sendTemplate = async (
    templateName: string,
    idempotencyKey: string,
    templateData: Record<string, unknown>,
  ) => {
    const { data, error } = await admin.functions.invoke('send-transactional-email', {
      headers: { 'x-internal-secret': internalSecret },
      body: { templateName, idempotencyKey, templateData },
    })
    return emailSendAccepted(data, error)
  }

  try {
    if (mode === 'alert') {
      const feedbackId = String(body.feedback_id || '')
      if (!isUuid(feedbackId)) return json({ error: 'feedback_id required' }, 400)

      const { data: row } = await admin
        .from('feedback_responses')
        .select('id, category, response, source_role, source_channel, source_company_name, source_page, app_version, device_class, created_at')
        .eq('id', feedbackId)
        .maybeSingle()
      const isBug = !!row && (isFeedbackBug(row.category) ||
        (row.category === null && row.response === 'found_bug'))
      if (!row || !isBug) return json({ sent: false, reason: 'not_a_bug' })

      // Atomic claim under the hourly cap (advisory-locked RPC): a
      // concurrent burst cannot count-then-claim past the cap, and
      // duplicate trigger deliveries send one alert. Capped rows keep
      // alert_sent_at null and land in the daily digest.
      const { data: claim, error: claimErr } = await admin.rpc(
        'claim_feedback_alert',
        { _feedback_id: feedbackId, _cap_per_hour: ALERT_CAP_PER_HOUR },
      )
      if (claimErr) return json({ sent: false, reason: 'claim_failed' }, 500)
      if (claim === 'cap') return json({ sent: false, reason: 'alert_cap' })
      if (claim !== 'claimed') return json({ sent: false, reason: 'already_alerted' })

      const result = await sendTemplate('feedback-bug-alert', `feedback-bug-${feedbackId}`, {
        role: row.source_role ?? 'unknown',
        channel: row.source_channel ?? 'unknown',
        companyName: row.source_company_name ?? undefined,
        page: row.source_page ?? undefined,
        appVersion: row.app_version ?? undefined,
        deviceClass: row.device_class ?? undefined,
        submittedAt: row.created_at,
      })
      if (!result.accepted) {
        // Unclaim so the digest (or a retry) still surfaces this bug;
        // a suppressed support inbox must not mark the alert sent.
        await admin.from('feedback_admin_state')
          .update({ alert_sent_at: null }).eq('feedback_id', feedbackId)
        return json({ sent: false, reason: result.reason ?? 'email_failed' }, 500)
      }
      return json({ sent: true })
    }

    if (mode === 'digest') {
      // Undigested feedback, oldest first: non-bug items plus bugs whose
      // immediate alert never went out (cap, missing secret, email
      // failure, deploy-window rows). The scan window is the OLDEST
      // undigested rows, so a backlog drains in order across days.
      const { data: rows, error: rowErr } = await admin
        .from('feedback_responses')
        .select('id, category, response, source_role, source_channel, source_company_name, source_page, created_at, feedback_admin_state!inner(alert_sent_at, digest_sent_at)')
        .is('feedback_admin_state.digest_sent_at', null)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(DIGEST_SCAN_LIMIT)
      if (rowErr) return json({ error: rowErr.message }, 500)

      const candidates = (rows ?? []).map((r: Record<string, any>) => {
        const state = Array.isArray(r.feedback_admin_state)
          ? r.feedback_admin_state[0]
          : r.feedback_admin_state
        return {
          ...r,
          category: r.category === null && r.response === 'found_bug'
            ? 'bug'
            : r.category,
          alert_sent_at: state?.alert_sent_at ?? null,
        }
      })
      const { eligible, alreadyAlertedBugIds } = selectDigestItems(
        candidates, DIGEST_LIMIT,
      )

      // Bug rows that already alerted are marked digested silently so
      // they do not accumulate forever.
      if (alreadyAlertedBugIds.length > 0) {
        await admin.from('feedback_admin_state')
          .update({ digest_sent_at: new Date().toISOString() })
          .in('feedback_id', alreadyAlertedBugIds)
          .is('digest_sent_at', null)
      }
      if (eligible.length === 0) return json({ sent: false, count: 0 })

      // Claim before sending: only rows this run actually flips from
      // undigested are emailed, so concurrent digests cannot double-send
      // the same items. A failed/suppressed send unclaims them.
      const claimAt = new Date().toISOString()
      const { data: claimed, error: claimErr } = await admin
        .from('feedback_admin_state')
        .update({ digest_sent_at: claimAt })
        .in('feedback_id', eligible.map((r) => r.id))
        .is('digest_sent_at', null)
        .select('feedback_id')
      if (claimErr) return json({ error: claimErr.message }, 500)
      const claimedIds = new Set((claimed ?? []).map((c) => c.feedback_id))
      const toSend = eligible.filter((r) => claimedIds.has(r.id))
      if (toSend.length === 0) return json({ sent: false, count: 0, reason: 'already_claimed' })

      const lines = toSend.map((r) => [
        r.category ?? 'feedback',
        r.source_role ?? 'unknown',
        r.source_channel === 'telegram' ? 'telegram (reported)' : null,
        r.source_company_name || null,
        r.source_page || null,
        new Date(r.created_at).toISOString().slice(0, 10),
      ].filter(Boolean).join(' · '))

      const day = new Date().toISOString().slice(0, 10)
      const result = await sendTemplate(
        'feedback-digest',
        `feedback-digest-${day}-${toSend[0].id}-${toSend[toSend.length - 1].id}-${toSend.length}`,
        { count: toSend.length, lines },
      )
      if (!result.accepted) {
        await admin.from('feedback_admin_state')
          .update({ digest_sent_at: null })
          .in('feedback_id', toSend.map((r) => r.id))
          .eq('digest_sent_at', claimAt)
        return json({ sent: false, reason: result.reason ?? 'email_failed' }, 500)
      }
      return json({ sent: true, count: toSend.length })
    }

    return json({ error: 'Unknown mode' }, 400)
  } catch (err) {
    return json({ error: (err as Error).message }, 500)
  }
})
