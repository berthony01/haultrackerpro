import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { analyzeContractDeterministic, rewriteClauseDeterministic } from '../../supabase/functions/_shared/deterministic';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('contract deterministic review (synthetic TEST contract)', () => {
  const text = [
    'TEST ONLY synthetic agreement. An escrow of $7,500 will be deducted weekly.',
    'The company may chargeback fuel costs. Driver must accept all dispatched loads.',
    'Either party may terminate with notice. A non-compete applies for 12 months.',
    'Settlement is paid every Friday. No escrow refund is guaranteed.',
  ].join(' ');
  it('flags known risks with excerpts and questions, tier in UI vocabulary', () => {
    const r = analyzeContractDeterministic(text);
    expect(r.risk_score).toBeGreaterThan(0);
    expect(['low', 'moderate', 'elevated', 'high', 'severe']).toContain(r.risk_tier);
    expect(r.clauses.map((c) => c.clause_type)).toContain('escrow');
    expect(r.clauses[0].raw_excerpt.length).toBeGreaterThan(0);
    expect(r.clauses[0].metadata.recommendation).toMatch(/\?/);
    expect(r.plain_summary).toMatch(/not legal advice/i);
  });
  it('negated wording is not flagged as risk', () => {
    const r = analyzeContractDeterministic('There is no escrow. The company shall not deduct repair costs.');
    expect(r.clauses.map((c) => c.clause_type)).not.toContain('escrow');
  });
  it('clean text is not a clean bill of health', () => {
    const r = analyzeContractDeterministic('Driver operates a dry van between Dallas and Houston.');
    expect(r.risk_score).toBe(0);
    expect(r.plain_summary).toMatch(/not a clean bill of health/i);
  });
  it('clause rewrite is deterministic with disclaimer', () => {
    const r = rewriteClauseDeterministic('An escrow of $5,000 will be held and refunded at company discretion.');
    expect(r.plain_english).toMatch(/escrow/i);
    expect(r.questions_to_ask.length).toBeGreaterThan(0);
    expect(r.reminder).toMatch(/not legal advice/i);
  });
});

describe('contract flow guards', () => {
  it('deterministic review does not require an AI key', () => {
    expect(read('supabase/functions/analyze-contract/index.ts')).not.toMatch(/LOVABLE_API_KEY not configured/);
    expect(read('supabase/functions/rewrite-contract-clause/index.ts')).not.toMatch(/AI is not configured/);
  });
  it('upload is PDF-only so review cannot strand on images', () => {
    expect(read('supabase/functions/upload-contract/index.ts')).toMatch(/ALLOWED_MIME = new Set\(\["application\/pdf"\]\)/);
    expect(read('src/components/contracts/ContractAttachment.tsx')).toMatch(/const ACCEPT = 'application\/pdf'/);
  });
  it('flagged clauses render for driver/recruiter', () => {
    expect(read('src/components/contracts/ContractAttachment.tsx')).toMatch(/Flagged clauses/);
  });
});
