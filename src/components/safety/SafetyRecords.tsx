import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

const soon=(d?:string|null)=>d && (new Date(d).getTime()-Date.now())/86400000<=30;
export function SafetyDriverExpiry({recruiterId,canWrite}:{recruiterId:string;canWrite:boolean}){
 const [rows,setRows]=useState<any[]>([]); const [form,setForm]=useState({driver_name:'',cdl_expiry:'',medical_expiry:'',annual_review_expiry:'',status:'active'}); const [id,setId]=useState<string|null>(null); const [err,setErr]=useState('');
 const load=useCallback(async()=>{const {data,error}=await (supabase as any).rpc('list_safety_driver_expiry',{_recruiter_id:recruiterId}); if(error)setErr('Driver expiry records could not load.'); else setRows(data??[]);},[recruiterId]);
 useEffect(()=>{void load();},[load]);
 async function save(){const {error}=await (supabase as any).rpc('upsert_safety_driver_expiry',{_recruiter_id:recruiterId,_id:id,_driver_name:form.driver_name,_cdl_expiry:form.cdl_expiry||null,_medical_expiry:form.medical_expiry||null,_annual_review_expiry:form.annual_review_expiry||null,_status:form.status}); if(error){setErr(error.message);return;} setForm({driver_name:'',cdl_expiry:'',medical_expiry:'',annual_review_expiry:'',status:'active'});setId(null);void load();}
 return <section aria-label="Driver expiry dates" className="premium-card space-y-4 p-5"><div><h2 className="text-lg font-bold">Driver expiry dates ({rows.length})</h2><p className="text-sm text-muted-foreground">Name and expiry dates only. Do not enter a CDL number, CDL image, date of birth, or medical details.</p></div>
 {err&&<p role="alert" className="text-sm font-semibold text-destructive">{err}</p>}
 {canWrite&&<div className="grid gap-3 sm:grid-cols-2"><div><Label>Driver name</Label><Input className="min-h-12" value={form.driver_name} onChange={e=>setForm({...form,driver_name:e.target.value})}/></div>
 {([['cdl_expiry','CDL expiry'],['medical_expiry','Medical card expiry'],['annual_review_expiry','Annual review expiry']] as const).map(([k,l])=><div key={k}><Label>{l}</Label><Input type="date" className="min-h-12" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></div>)}
 <Button className="min-h-12" disabled={!form.driver_name.trim()} onClick={()=>void save()}>{id?'Save driver':'Add driver'}</Button></div>}
 {rows.length===0?<p className="text-sm text-muted-foreground">No driver expiry dates recorded yet.</p>:rows.map(r=><article key={r.id} className="rounded-xl border border-border/60 p-4"><div className="flex justify-between gap-2"><h3 className="font-bold">{r.driver_name}</h3>{canWrite&&<Button variant="outline" className="min-h-11" onClick={()=>{setId(r.id);setForm({driver_name:r.driver_name,cdl_expiry:r.cdl_expiry??'',medical_expiry:r.medical_expiry??'',annual_review_expiry:r.annual_review_expiry??'',status:r.status});}}>Edit</Button>}</div>
 <p className="text-sm text-muted-foreground">CDL {r.cdl_expiry||'not recorded'} · Medical {r.medical_expiry||'not recorded'} · Annual review {r.annual_review_expiry||'not recorded'}</p>
 {(soon(r.cdl_expiry)||soon(r.medical_expiry)||soon(r.annual_review_expiry))&&<p className="text-sm font-bold text-primary">Expiring within 30 days or expired.</p>}</article>)}
 </section>;
}
export function SafetyIncidents({recruiterId,canWrite}:{recruiterId:string;canWrite:boolean}){
 const [rows,setRows]=useState<any[]>([]); const [form,setForm]=useState({incident_date:new Date().toISOString().slice(0,10),driver_name:'',incident_type:'roadside',summary:'',follow_up_due:'',status:'open'}); const [err,setErr]=useState('');
 const load=useCallback(async()=>{const {data,error}=await (supabase as any).rpc('list_safety_incidents',{_recruiter_id:recruiterId}); if(error)setErr('Incidents could not load.'); else setRows(data??[]);},[recruiterId]);
 useEffect(()=>{void load();},[load]);
 async function save(){const {error}=await (supabase as any).rpc('upsert_safety_incident',{_recruiter_id:recruiterId,_id:null,_incident_date:form.incident_date,_driver_name:form.driver_name,_incident_type:form.incident_type,_summary:form.summary,_follow_up_due:form.follow_up_due||null,_status:form.status}); if(error){setErr(error.message);return;} setForm({...form,driver_name:'',summary:'',follow_up_due:''});void load();}
 async function resolve(r:any){await (supabase as any).rpc('upsert_safety_incident',{_recruiter_id:recruiterId,_id:r.id,_incident_date:r.incident_date,_driver_name:r.driver_name,_incident_type:r.incident_type,_summary:r.summary,_follow_up_due:r.follow_up_due,_status:'resolved'});void load();}
 return <section aria-label="Safety incidents" className="premium-card space-y-4 p-5"><div><h2 className="text-lg font-bold">Incidents and roadside follow-up ({rows.filter(r=>r.status==='open').length} open)</h2><p className="text-sm text-muted-foreground">Plain record and follow-up date. No CDL number or medical details.</p></div>
 {err&&<p role="alert" className="text-sm font-semibold text-destructive">{err}</p>}
 {canWrite&&<div className="grid gap-3 sm:grid-cols-2"><div><Label>Date</Label><Input type="date" className="min-h-12" value={form.incident_date} onChange={e=>setForm({...form,incident_date:e.target.value})}/></div>
 <div><Label>Driver name</Label><Input className="min-h-12" value={form.driver_name} onChange={e=>setForm({...form,driver_name:e.target.value})}/></div>
 <div><Label>Type</Label><select className="min-h-12 w-full rounded-xl border border-border bg-background px-3" value={form.incident_type} onChange={e=>setForm({...form,incident_type:e.target.value})}><option value="accident">Accident</option><option value="roadside">Roadside inspection</option><option value="violation">Violation</option><option value="near_miss">Near miss</option><option value="other">Other</option></select></div>
 <div><Label>Follow-up due</Label><Input type="date" className="min-h-12" value={form.follow_up_due} onChange={e=>setForm({...form,follow_up_due:e.target.value})}/></div>
 <div className="sm:col-span-2"><Label>What happened / next step</Label><Input className="min-h-12" value={form.summary} onChange={e=>setForm({...form,summary:e.target.value})}/></div>
 <Button className="min-h-12" disabled={!form.driver_name.trim()||form.summary.trim().length<3} onClick={()=>void save()}>Add incident</Button></div>}
 {rows.length===0?<p className="text-sm text-muted-foreground">No incidents recorded.</p>:rows.map(r=><article key={r.id} className="rounded-xl border border-border/60 p-4"><div className="flex justify-between gap-2"><h3 className="font-bold">{r.driver_name} · {r.incident_type.replace('_',' ')}</h3><span className="text-xs font-bold uppercase">{r.status}</span></div><p className="text-sm">{r.incident_date}: {r.summary}</p>{r.follow_up_due&&<p className="text-sm text-muted-foreground">Follow up by {r.follow_up_due}</p>}{canWrite&&r.status==='open'&&<Button variant="outline" className="mt-2 min-h-11" onClick={()=>void resolve(r)}>Mark resolved</Button>}</article>)}
 </section>;
}

export function SafetyCancelNotes({recruiterId}:{recruiterId:string}){
 const q=useQuery({queryKey:['safety-cancel-notes',recruiterId],queryFn:async()=>{const {data,error}=await (supabase as any).rpc('list_safety_cancel_notes',{_recruiter_id:recruiterId}); if(error) throw error; return data??[];}});
 return <section className="premium-card p-5 space-y-3"><h3 className="font-semibold">Cancellation reasons</h3>{q.isLoading?<p className="text-sm text-muted-foreground">Loading…</p>:q.error?<p className="text-sm text-muted-foreground">Cancellation reasons could not load.</p>:!q.data?.length?<p className="text-sm text-muted-foreground">No safety cancellations recorded yet.</p>:q.data.map((n:any)=><div key={n.id} className="rounded-xl border border-border p-3 text-sm"><p>{n.reason}</p><p className="text-muted-foreground">{new Date(n.created_at).toLocaleString()}</p></div>)}</section>;
}
