import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

const SITE_NAME = 'HaulTrackerPro'

interface InviteProps {
  inviteUrl?: string
  inviterName?: string
}

function makeInviteEmail(kind: 'assistant' | 'company' | 'agency' | 'recruiter') {
  const copy = {
    assistant: {
      heading: 'You are invited to assist a driver',
      body: 'A driver invited you to help manage their loads and paperwork on HaulTrackerPro. You start with only the permissions they granted, and they can revoke access anytime.',
      cta: 'Review and accept invitation',
      subject: 'You are invited to assist a driver on HaulTrackerPro',
    },
    company: {
      heading: 'A company wants to connect for dispatch',
      body: 'A carrier invited you to connect on HaulTrackerPro so they can assign loads and share settlement statements. Nothing connects until you review and accept. Your other loads, expenses, and tax settings stay private.',
      cta: 'Review connection request',
      subject: 'Dispatch connection request on HaulTrackerPro',
    },
    recruiter: {
      heading: 'You are invited to a company workspace',
      body: 'A company owner invited you to join their HaulTrackerPro workspace as a team member, for example Dispatch or Safety. You start with only the permissions they granted, and they can revoke access anytime.',
      cta: 'Review and accept invitation',
      subject: 'You are invited to a company workspace on HaulTrackerPro',
    },
    agency: {
      heading: 'You are invited to join an agency team',
      body: 'An agency owner invited you to their HaulTrackerPro back-office workspace. Joining the team does not by itself give you access to any driver account. Each driver still approves delegation separately.',
      cta: 'Review and accept invitation',
      subject: 'You are invited to join an agency on HaulTrackerPro',
    },
  }[kind]

  const InviteEmail = ({ inviteUrl, inviterName }: InviteProps) => (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>{copy.heading}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>{copy.heading}</Heading>
          <Text style={text}>
            {inviterName ? `${inviterName} sent this invitation. ` : ''}{copy.body}
          </Text>
          <Text style={text}>
            Sign in with the exact email address this invitation was sent to, then accept. You can also accept inside HaulTrackerPro: open Choose a workspace, Dispatch, Safety, or Assistant and look for Pending invitations.
            If you were not expecting this, you can ignore this email. Nothing changes on your account.
          </Text>
          {inviteUrl ? (
            <Section style={buttonContainer}>
              <Button style={button} href={inviteUrl}>{copy.cta}</Button>
            </Section>
          ) : null}
          <Hr style={hr} />
          <Text style={footer}>Drive smart,<br />The {SITE_NAME} Team</Text>
        </Container>
      </Body>
    </Html>
  )

  return {
    component: InviteEmail,
    subject: copy.subject,
    displayName: `${kind} invite`,
    previewData: { inviteUrl: 'https://haultrackerpro.com', inviterName: 'Sam' },
  } satisfies TemplateEntry
}

export const assistantInviteTemplate = makeInviteEmail('assistant')
export const companyInviteTemplate = makeInviteEmail('company')
export const agencyInviteTemplate = makeInviteEmail('agency')
export const recruiterInviteTemplate = makeInviteEmail('recruiter')

const main = {
  backgroundColor: '#ffffff',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
}
const container = { padding: '32px 24px', maxWidth: '560px', margin: '0 auto' }
const h1 = { fontSize: '24px', fontWeight: 'bold', color: '#0b1220', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#374151', lineHeight: '1.6', margin: '0 0 16px' }
const buttonContainer = { margin: '28px 0' }
const button = {
  backgroundColor: '#f59e0b', color: '#0b1220', fontSize: '15px', fontWeight: 'bold',
  padding: '12px 22px', borderRadius: '8px', textDecoration: 'none', display: 'inline-block',
}
const hr = { borderColor: '#e5e7eb', margin: '28px 0' }
const footer = { fontSize: '13px', color: '#6b7280', margin: '28px 0 0' }
