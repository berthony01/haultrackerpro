// Phase 1F-A.2.2 — canonical eligibility source-integrity & behavior tests.
//
// The full component render matrix requires QueryClient/router wiring that
// is not stood up in this suite. Instead this file locks in the invariants
// that matter for the phase: (1) both components consume the canonical
// eligibility helper, (2) neither reimplements a local three-field
// completeness rule, (3) neither gates posting on verification=approved,
// (4) explicit incomplete-copy mentions the actual required fields,
// (5) statusCfg wording reflects the eligibility-first ordering.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import {
  describeRecruiterEligibility,
  getRecruiterTrustView,
} from '@/lib/opportunities/recruiterEligibility';

function makeProfile(overrides: Partial<RecruiterProfile> = {}): RecruiterProfile {
  return {
    id: 'rp-1',
    user_id: 'u-1',
    recruiter_name: 'Alice',
    company_name: 'Acme',
    recruiter_email: 'alice@acme.example',
    company_phone: '(713) 555-0142', // required since Dec 21, 2026 phone gate
    // Phase 1P-A1: company_type is a required completeness field.
    company_type: 'carrier',
    dot_number: '1234567',
    mc_number: null,
    hiring_states: [],
    equipment_types: [],
    driver_types_hired: [],
    status: 'active',
    verification_status: 'pending',
    posting_terms_accepted_at: '2026-07-17T00:00:00Z',
    posting_terms_version: '2026-07-17.v1',
    legacy_terms_grandfathered_at: null,
    ...overrides,
  } as unknown as RecruiterProfile;
}

// ---------------------------------------------------------------------------
// Eligibility matrix — the same signal both components must consume.
// ---------------------------------------------------------------------------
describe('canonical eligibility matrix — required by both components', () => {
  const complete = makeProfile;
  const incomplete = (overrides: Partial<RecruiterProfile> = {}) =>
    makeProfile({ company_name: '', ...overrides });

  it('incomplete + pending → canPost=false, not verified', () => {
    const e = describeRecruiterEligibility(incomplete({ verification_status: 'pending' }), {});
    expect(e.canPost).toBe(false);
    expect(e.isVerified).toBe(false);
  });

  it('incomplete + rejected → canPost=false', () => {
    const e = describeRecruiterEligibility(incomplete({ verification_status: 'rejected' }), {});
    expect(e.canPost).toBe(false);
  });

  it('incomplete + approved → canPost=false (approval never overrides completeness)', () => {
    const e = describeRecruiterEligibility(incomplete({ verification_status: 'approved' }), {});
    expect(e.canPost).toBe(false);
  });

  it('complete + pending → canPost=true, isVerified=false', () => {
    const e = describeRecruiterEligibility(complete({ verification_status: 'pending' }), {});
    expect(e.canPost).toBe(true);
    expect(e.isVerified).toBe(false);
  });

  it('complete + rejected + not suspended → canPost=true, isVerified=false', () => {
    const e = describeRecruiterEligibility(complete({ verification_status: 'rejected' }), {});
    expect(e.canPost).toBe(true);
    expect(e.isVerified).toBe(false);
  });

  it('complete + approved → canPost=true, isVerified=true', () => {
    const e = describeRecruiterEligibility(complete({ verification_status: 'approved' }), {});
    expect(e.canPost).toBe(true);
    expect(e.isVerified).toBe(true);
  });

  it('status suspended → canPost=false regardless of verification', () => {
    const e = describeRecruiterEligibility(
      complete({ status: 'suspended', verification_status: 'approved' }),
      {},
    );
    expect(e.canPost).toBe(false);
  });

  it('verification suspended → canPost=false', () => {
    const e = describeRecruiterEligibility(
      complete({ verification_status: 'suspended' }),
      {},
    );
    expect(e.canPost).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Source integrity — both files must consume the canonical helper and must
// NOT reintroduce a separate field-completeness rule or approval gating.
// ---------------------------------------------------------------------------
describe('Source integrity — one canonical completeness rule', () => {
  const files = [
    'src/components/opportunities/recruiter/RecruiterAccessPage.tsx',
    'src/components/opportunities/RecruiterOnboarding.tsx',
  ];

  for (const rel of files) {
    const body = readFileSync(resolve(process.cwd(), rel), 'utf8');

    it(`${rel} consumes canonical eligibility helper`, () => {
      // getRecruiterTrustView is a pure delegator over
      // describeRecruiterEligibility, so consuming it satisfies the
      // "single canonical completeness rule" invariant.
      const usesHelper =
        body.includes('describeRecruiterEligibility') ||
        body.includes('getRecruiterTrustView') ||
        body.includes('isProfileCompleteForPosting');
      expect(usesHelper, `${rel} must consume canonical eligibility`).toBe(true);
    });


    it(`${rel} does not declare a local isNonEmpty helper`, () => {
      const hasIsNonEmpty = /function\s+isNonEmpty\b/.test(body);
      expect(hasIsNonEmpty).toBe(false);
    });

    it(`${rel} does not co-locate a name+company+email trim-based completeness rule`, () => {
      const nameAndCompany =
        /recruiter_name[\s\S]{0,160}company_name[\s\S]{0,160}recruiter_email/.test(body);
      const looksLikeLocalRule =
        nameAndCompany && /\.trim\(\)\.length|isNonEmpty\(|\.trim\(\)\s*!==?\s*['"]/.test(body);
      expect(looksLikeLocalRule).toBe(false);
    });

    it(`${rel} does not gate posting on verification === 'approved'`, () => {
      // Inspect posting decisions, not JSX for separately verified features
      // such as driver discovery. Rendered pending/rejected-profile tests
      // independently assert that the actual Post button remains available.
      const decisions = body.match(/\b(?:const|let|var)\s+(?:canPost|postDisabled|allowPost|eligible)\b[^;]{0,500};/g) ?? [];
      const gated = decisions.some(decision => /verification_status\s*===?\s*['"]approved['"]/.test(decision));
      expect(gated).toBe(false);
    });
  }
});

// ---------------------------------------------------------------------------
// Copy invariants for the incomplete state — must reference the actual
// required fields so users know what to fix.
// ---------------------------------------------------------------------------
describe('RecruiterAccessPage — incomplete copy references actual requirements', () => {
  const body = readFileSync(
    resolve(process.cwd(), 'src/components/opportunities/recruiter/RecruiterAccessPage.tsx'),
    'utf8',
  );
  it('mentions DOT or MC and posting terms in incomplete copy', () => {
    expect(body).toMatch(/DOT or MC/);
    expect(body).toMatch(/posting terms/i);
  });
  it('mentions recruiter name and company name in incomplete copy', () => {
    expect(body).toMatch(/recruiter name/i);
    expect(body).toMatch(/company name/i);
  });
});

// ---------------------------------------------------------------------------
// RecruiterOnboarding — statusCfg wording invariants.
// ---------------------------------------------------------------------------
describe('RecruiterOnboarding — statusCfg wording is eligibility-first', () => {
  const body = readFileSync(
    resolve(process.cwd(), 'src/components/opportunities/RecruiterOnboarding.tsx'),
    'utf8',
  );
  it('incomplete branch tells users posting is NOT yet enabled', () => {
    expect(body).toMatch(/Standard posting is not enabled yet/);
    expect(body).toMatch(/DOT or MC/);
  });
  it('complete + pending branch says Standard Posting Enabled + Pending Verification', () => {
    expect(body).toMatch(/Standard Posting Enabled/);
    expect(body).toMatch(/Pending Verification/);
  });
  it('complete + rejected branch keeps posting enabled + shows Unverified', () => {
    expect(body).toMatch(/Standard Posting Enabled — Verification Not Approved/);
    expect(body).toMatch(/Unverified/);
  });
  it('complete + approved branch shows Verified Recruiter with posting enabled', () => {
    expect(body).toMatch(/Verified Recruiter — Standard Posting Enabled/);
  });
  it('suspended branch says Access Suspended', () => {
    expect(body).toMatch(/Recruiter Access Suspended/);
  });
  it('footer copy separates standard posting eligibility from verification review', () => {
    expect(body).toMatch(/standard posting eligibility[\s\S]{0,120}(verification|Verified Recruiter)/i);
  });
});

// ---------------------------------------------------------------------------
// Phase 1F-A.2.2-R1A — pure trust view derived from canonical eligibility.
// ---------------------------------------------------------------------------
describe('getRecruiterTrustView — visible trust invariants', () => {
  const complete = (o: Partial<RecruiterProfile> = {}) => ({
    id: 'rp-1', user_id: 'u-1',
    recruiter_name: 'Alice', company_name: 'Acme',
    recruiter_email: 'alice@acme.example',
    company_phone: '(713) 555-0142', // required since Dec 21, 2026 phone gate
    // Phase 1P-A1: company_type participates in completeness.
    company_type: 'carrier',
    dot_number: '1234567', mc_number: null,
    hiring_states: [], equipment_types: [], driver_types_hired: [],
    status: 'active', verification_status: 'pending',
    posting_terms_accepted_at: '2026-07-17T00:00:00Z',
    posting_terms_version: '2026-07-17.v1',
    legacy_terms_grandfathered_at: null,
    ...o,
  } as unknown as RecruiterProfile);

  it('showVerifiedBadge TRUE only for complete + approved (not suspended)', () => {
    expect(getRecruiterTrustView(complete({ verification_status: 'approved' })).showVerifiedBadge).toBe(true);
    expect(getRecruiterTrustView(complete({ verification_status: 'pending' })).showVerifiedBadge).toBe(false);
    expect(getRecruiterTrustView(complete({ verification_status: 'rejected' })).showVerifiedBadge).toBe(false);
    expect(getRecruiterTrustView(complete({ status: 'suspended', verification_status: 'approved' })).showVerifiedBadge).toBe(false);
    expect(getRecruiterTrustView(complete({ company_name: '', verification_status: 'approved' })).showVerifiedBadge).toBe(false);
    expect(getRecruiterTrustView(null).showVerifiedBadge).toBe(false);
  });

  it('postingLabel says "not enabled" for missing / incomplete, "suspended" for suspended', () => {
    expect(getRecruiterTrustView(null).postingLabel).toMatch(/not enabled/i);
    expect(getRecruiterTrustView(complete({ company_name: '' })).postingLabel).toMatch(/not enabled/i);
    expect(getRecruiterTrustView(complete({ status: 'suspended' })).postingLabel).toMatch(/suspended/i);
  });

  it('postingLabel is exactly "Standard posting enabled" for complete + non-suspended', () => {
    for (const v of ['pending', 'rejected', 'approved'] as const) {
      expect(getRecruiterTrustView(complete({ verification_status: v })).postingLabel).toBe(
        'Standard posting enabled',
      );
    }
  });

  it('verificationLabel distinguishes pending / rejected / approved / suspended / missing', () => {
    expect(getRecruiterTrustView(complete({ verification_status: 'pending' })).verificationLabel).toMatch(/Pending Verification/i);
    expect(getRecruiterTrustView(complete({ verification_status: 'rejected' })).verificationLabel).toMatch(/Verification Not Approved/i);
    expect(getRecruiterTrustView(complete({ verification_status: 'approved' })).verificationLabel).toMatch(/Verified Recruiter/);
    expect(getRecruiterTrustView(complete({ status: 'suspended' })).verificationLabel).toMatch(/Suspended/i);
    expect(getRecruiterTrustView(null).verificationLabel).toMatch(/Not submitted/i);
  });
});

