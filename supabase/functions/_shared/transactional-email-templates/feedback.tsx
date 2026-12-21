import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

const SITE_NAME = 'HaulTrackerPro'
const SUPPORT_EMAIL = 'support@haultrackerpro.com'
const ADMIN_FEEDBACK_URL = 'https://haultrackerpro.com/admin'

interface BugAlertProps {
  role?: string
  channel?: string
  companyName?: string
  page?: string
  appVersion?: string
  deviceClass?: string
  submittedAt?: string
}

// Private owner alert. Deliberately minimal: no message body and no sender
// email in the alert itself. The full report stays in Admin > Feedback.
const BugAlertEmail = (p: BugAlertProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>New bug report in HaulTrackerPro Admin Feedback</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>New bug report</Heading>
        <Text style={text}>
          A signed-in user reported a bug. Details and the message are in
          Admin Feedback; this alert intentionally carries no message body
          and no sender email.
        </Text>
        <Text style={text}>
          From: {p.role || 'unknown'} workspace{p.channel === 'telegram' ? ' (Telegram channel reported by device, unverified)' : p.channel === 'web' ? ' (web channel reported by device, unverified)' : ''}
          {p.companyName ? <><br />Company: {p.companyName}</> : null}
          {p.page ? <><br />Page: {p.page}</> : null}
          {p.appVersion ? <><br />App version (reported, unverified): {p.appVersion}</> : null}
          {p.deviceClass ? <><br />Device (reported, unverified): {p.deviceClass}</> : null}
          {p.submittedAt ? <><br />Submitted: {p.submittedAt}</> : null}
        </Text>
        <Section style={buttonContainer}>
          <Button style={button} href={ADMIN_FEEDBACK_URL}>Open Admin Feedback</Button>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>{SITE_NAME} support</Text>
      </Container>
    </Body>
  </Html>
)

export const feedbackBugAlertTemplate = {
  component: BugAlertEmail,
  subject: (data: Record<string, any>) =>
    `Bug report: ${data.role || 'unknown'} workspace${data.channel === 'telegram' ? ' (Telegram)' : ''}`,
  to: SUPPORT_EMAIL,
  displayName: 'Feedback bug alert (private)',
  previewData: { role: 'dispatcher', channel: 'web', companyName: 'Example Carrier', page: '/dispatch' },
} satisfies TemplateEntry

interface DigestProps {
  count?: number
  lines?: string[]
}

// Daily digest to the private support inbox. Summary lines only (category,
// role, company, page); message bodies stay in Admin.
const DigestEmail = (p: DigestProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>HaulTrackerPro feedback digest</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Feedback digest</Heading>
        <Text style={text}>
          {p.count ?? 0} feedback item{(p.count ?? 0) === 1 ? '' : 's'} since the last digest.
          Bug reports alert immediately and are only listed here if that alert
          did not go out. Full messages are in Admin Feedback.
        </Text>
        {(p.lines ?? []).map((line, i) => (
          <Text key={i} style={lineStyle}>{line}</Text>
        ))}
        <Section style={buttonContainer}>
          <Button style={button} href={ADMIN_FEEDBACK_URL}>Open Admin Feedback</Button>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>{SITE_NAME} support</Text>
      </Container>
    </Body>
  </Html>
)

export const feedbackDigestTemplate = {
  component: DigestEmail,
  subject: (data: Record<string, any>) =>
    `Feedback digest: ${data.count ?? 0} item${data.count === 1 ? '' : 's'}`,
  to: SUPPORT_EMAIL,
  displayName: 'Feedback daily digest (private)',
  previewData: { count: 2, lines: ['suggestion · driver · /dashboard', 'question · agency · Example Agency · /agency'] },
} satisfies TemplateEntry

interface ReplyProps {
  replyText?: string
  category?: string
}

// Admin reply to the feedback sender. The sending address is a no-reply
// notify address, so the email honestly points follow-ups at support.
const ReplyEmail = (p: ReplyProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Reply to your HaulTrackerPro feedback</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Reply to your feedback</Heading>
        <Text style={text}>Thanks for sending feedback{p.category ? ` (${p.category})` : ''}. Here is our reply:</Text>
        <Text style={text}>{p.replyText || ''}</Text>
        <Text style={text}>
          Need to follow up? Email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>{' '}
          from the email on your account. Replies to this message are not monitored.
        </Text>
        <Hr style={hr} />
        <Text style={footer}>Drive smart,<br />The {SITE_NAME} Team</Text>
      </Container>
    </Body>
  </Html>
)

export const feedbackReplyTemplate = {
  component: ReplyEmail,
  subject: 'Reply to your HaulTrackerPro feedback',
  displayName: 'Feedback admin reply',
  previewData: { replyText: 'Thanks, we fixed that screen. Please try again.', category: 'bug' },
} satisfies TemplateEntry

const main = {
  backgroundColor: '#ffffff',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
}
const container = { padding: '32px 24px', maxWidth: '560px', margin: '0 auto' }
const h1 = { fontSize: '24px', fontWeight: 'bold', color: '#0b1220', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#374151', lineHeight: '1.6', margin: '0 0 16px' }
const lineStyle = { fontSize: '14px', color: '#374151', lineHeight: '1.5', margin: '0 0 8px' }
const buttonContainer = { margin: '28px 0' }
const button = {
  backgroundColor: '#f59e0b', color: '#0b1220', fontSize: '15px', fontWeight: 'bold',
  padding: '12px 22px', borderRadius: '8px', textDecoration: 'none', display: 'inline-block',
}
const hr = { borderColor: '#e5e7eb', margin: '28px 0' }
const footer = { fontSize: '13px', color: '#6b7280', margin: '28px 0 0' }
