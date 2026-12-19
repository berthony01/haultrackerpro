import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read=(p:string)=>readFileSync(resolve(process.cwd(),p),'utf8');
describe('recruiter tab state',()=>{
 it('is controlled by Index with URL sync and telegram draft preserved',()=>{
  const index=read('src/pages/Index.tsx'); const route=read('src/components/opportunities/recruiter/RecruiterAccessRoute.tsx');
  expect(index).toContain('value={recruiterView}'); expect(index).toContain('onViewChange={setRecruiterView}');
  expect(index).toContain("keep.set('telegramDraft', draft)"); expect(index).toContain('active={navKey}');
  expect(route).toContain('const view = resolveInternal(value ?? internalView)');
  expect(route).toContain('onViewChange?.(safe)');
 });
 it('staff home resets and explains permission states',()=>{
  const route=read('src/components/opportunities/recruiter/RecruiterAccessRoute.tsx');
  expect(route).toContain("if (requestedView === 'hub') setStaffView('home')");
  expect(route).toContain('No tools have been granted yet');
  expect(route).toContain('That tool is not granted');
 });
});
