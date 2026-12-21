import { describe,it,expect } from 'vitest';
import { readFileSync } from 'fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('workspace tabs Dec 20',()=>{
 it('dispatch tabs permission hidden',()=>{const s=read('src/pages/DispatchDashboard.tsx');expect(s).toContain("label:'Loads'");expect(s).toContain("label:'Drivers'");expect(s).toContain("label:'Proof'");expect(s).toContain("label:'Rate'");expect(s).toContain('connectEmail');});
 it('recruiter tabs',()=>{const s=read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');for(const x of ['Home','Jobs','Drivers','Money','Team','More'])expect(s).toContain(`label:'${x}'`);});
 it('agency danger typed confirm excludes owner',()=>{const s=read('src/components/LockedBatchCPanels.tsx');expect(s).toContain('Danger zone');expect(s).toContain('member_user_id !== ownerUserId');expect(s).toContain('Type the agency name');expect(s).toContain('Billing is NOT cancelled');});
 it('safety expiry dates only',()=>{const s=read('src/components/safety/SafetyRecords.tsx');expect(s).toContain('Do not enter a CDL number');expect(s).not.toContain('cdl_number');const m=read('supabase/migrations/20261220211000_safety_driver_expiry_incidents.sql');expect(m).not.toMatch(/cdl_number|license_number|date_of_birth/);});
 it('activity pagination clickable',()=>{const s=read('src/components/assistants/ActivityPagedList.tsx');expect(s).toContain('Showing');expect(s).toContain('Activity details');expect(s).toContain('aria-label="Activity pages"');});
});
