import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const read=(p:string)=>readFileSync(resolve(p),'utf8');
describe('private contract send label',()=>{
 it('names applicant and explains privacy',()=>{
  const s=read('src/components/contracts/ContractAttachment.tsx');
  expect(s).toContain('Send contract to ${applicantName}');
  expect(s).toContain('Private: only {applicantName} can see, review, and sign this contract');
  expect(s).toContain('not added');
  expect(s).toContain('public job posting');
  expect(s).not.toContain('Attach Contract');
 });
 it('passes driver name on website and Mini App applicant surfaces',()=>{
  expect(read('src/components/opportunities/RecruiterApplicationsDashboard.tsx')).toContain('driverName={dp?.full_name}');
  expect(read('src/components/contracts/RecruiterContractsView.tsx')).toContain('driverName={dp?.full_name}');
  expect(read('src/components/contracts/RecruiterStaffContractsView.tsx')).toContain('driverName={row.driverFullName}');
 });
});
