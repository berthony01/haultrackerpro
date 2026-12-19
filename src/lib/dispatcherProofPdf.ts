/** Dispatcher proof PDF content. Only privacy-enabled sections are
 * included, every metric carries its sample size and date range, and
 * thin samples are labelled instead of dressed up. Rendering lives in
 * the shared proofPdf builder so recruiter proof can reuse it. */
import {
  dateRangeLabel, driverScoreLabel, pct, sampleLabel,
  type ProofMetrics, type ProofSectionKey,
} from '@/lib/dispatcherProof';
import type { ProofPdfSection } from '@/lib/proofPdf';

export function dispatcherProofPdfSections(
  metrics: ProofMetrics,
  enabled: Partial<Record<ProofSectionKey, boolean>>,
): ProofPdfSection[] {
  const m = metrics;
  const range = dateRangeLabel(m);
  const sections: ProofPdfSection[] = [];
  const on = (key: ProofSectionKey) => enabled[key] === true;

  if (on('volume') && m.volume) sections.push({
    title: 'Loads dispatched',
    lines: [
      `${m.volume.dispatched} dispatched, ${m.volume.completed} completed, ${m.volume.cancelled} cancelled, ${m.volume.in_progress} in progress.`,
      `Sample size: ${m.volume.sample_size} dispatched loads. ${range}`,
      ...(m.volume.insufficient_sample ? ['Insufficient sample for rates yet. Counts above are exact.'] : []),
    ],
  });
  if (on('completion') && m.completion) sections.push({
    title: 'Completion rate',
    lines: [
      m.completion.rate == null
        ? 'Not enough data yet for a completion rate.'
        : `${pct(m.completion.rate)} of finished loads completed.`,
      `${m.completion.completed} completed, ${m.completion.cancelled} cancelled. Sample size: ${m.completion.sample_size} finished loads. ${range}`,
      sampleLabel(m.completion.sample_size, 'finished loads', m.completion.insufficient_sample),
    ],
  });
  if (on('acceptance') && m.acceptance) sections.push({
    title: 'Driver acceptance',
    lines: [
      m.acceptance.rate == null
        ? 'Not enough data yet for an acceptance rate.'
        : `${pct(m.acceptance.rate)} of driver responses accepted the load.`,
      `${m.acceptance.accepted} accepted, ${m.acceptance.declined} declined, ${m.acceptance.awaiting_response} awaiting response. Sample size: ${m.acceptance.sample_size} driver responses. ${range}`,
      ...(m.acceptance.median_response_hours != null
        ? [`Median driver response: ${m.acceptance.median_response_hours} hours from load created, based on ${m.acceptance.response_sample_size} responses.`]
        : ['Median response time: not enough data yet (needs 10 responses).']),
    ],
  });
  if (on('accessorials') && m.accessorials) sections.push({
    title: 'Detention and accessorial capture',
    lines: [
      m.accessorials.capture_rate == null
        ? 'Not enough data yet for a capture rate.'
        : `${pct(m.accessorials.capture_rate)} of completed loads had detention or accessorial time captured.`,
      `${m.accessorials.loads_with_capture} of ${m.accessorials.completed_loads} completed loads. ${m.accessorials.approved_or_included} approved or included, ${m.accessorials.denied} denied, ${m.accessorials.awaiting_decision} awaiting decision. Amounts stay private. Sample size: ${m.accessorials.sample_size} completed loads. ${range}`,
    ],
  });
  if (on('paperwork') && m.paperwork) sections.push({
    title: 'Paperwork completion',
    lines: [
      m.paperwork.rate == null
        ? 'Not enough data yet for a paperwork rate.'
        : `${pct(m.paperwork.rate)} of completed loads have POD recorded.`,
      `${m.paperwork.pod_recorded} of ${m.paperwork.completed_loads} completed loads. Sample size: ${m.paperwork.sample_size} completed loads. ${range}`,
    ],
  });
  if (on('retention') && m.retention) sections.push({
    title: 'Repeat drivers',
    lines: [
      m.retention.repeat_share == null
        ? 'Not enough data yet for a repeat-driver share.'
        : `${pct(m.retention.repeat_share)} of drivers completed more than one load.`,
      `${m.retention.repeat_drivers} of ${m.retention.drivers_with_completed_loads} drivers. ${m.retention.active_relationships} active driver connections. Driver names stay private. Sample size: ${m.retention.sample_size} drivers. ${range}`,
    ],
  });
  if (on('reviews') && m.reviews) {
    const score = driverScoreLabel(m);
    sections.push({
      title: 'Verified anonymous driver score',
      lines: [
        score.value,
        score.detail,
        `Sample size: ${m.reviews.sample_size} verified reviews. ${range}`,
        ...(m.reviews.items ?? []).filter(r => !r.withdrawn && !r.withdrawn_at).slice(0, 5).map(r =>
          `${r.rating}/5, ${r.is_anonymous || !r.display_name ? 'verified driver (anonymous)' : r.display_name}, ${new Date(r.created_at).toLocaleDateString()}: ${r.body}` +
          (r.driver_updated_at ? ` (Updated by driver after response/resolution, ${new Date(r.driver_updated_at).toLocaleDateString()}. Original: ${r.original_rating ?? r.rating}/5.)` : '') +
          (r.resolved_at ? ' Marked resolved by the driver.' : '')),
      ],
    });
  }
  return sections;
}
