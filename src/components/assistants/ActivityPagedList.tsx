import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatAuditAction } from '@/hooks/useAssistantAudit';

type Row={id:string;created_at:string;action:string;entity_type:string;entity_id:string|null;metadata:any;driver_email?:string|null;assistant_email?:string|null};
export function ActivityPagedList({rows,total,page,setPage,entity,setEntity,days,setDays,who,person='',setPerson}:{rows:Row[];total:number;page:number;setPage:(n:number)=>void;entity:string;setEntity:(s:string)=>void;days:number;setDays:(n:number)=>void;who:'driver'|'assistant';person?:string;setPerson?:(s:string)=>void}){
 const [selected,setSelected]=useState<Row|null>(null); const pages=Math.max(1,Math.ceil(total/10));
 const pageNums=[...new Set([1,page-1,page,page+1,pages].filter(n=>n>=1&&n<=pages))].sort((a,b)=>a-b);
 return <div className="space-y-3">
  <div className="flex flex-wrap gap-2">
   {setPerson&&<input aria-label="Filter by person email" placeholder="Filter by email" className="min-h-12 rounded-xl border border-border bg-background px-3" value={person} onChange={e=>{setPerson(e.target.value);setPage(1);}} />}
   <select aria-label="Activity type" className="min-h-12 rounded-xl border border-border bg-background px-3" value={entity} onChange={e=>{setEntity(e.target.value);setPage(1);}}><option value="">All activity</option><option value="loads">Loads</option><option value="expenses">Expenses</option><option value="fuel_logs">Fuel</option></select>
   <select aria-label="Activity date range" className="min-h-12 rounded-xl border border-border bg-background px-3" value={days} onChange={e=>{setDays(Number(e.target.value));setPage(1);}}><option value={0}>All time</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
  </div>
  {rows.length===0?<p className="premium-card p-4 text-sm text-muted-foreground">No activity matches.</p>:
  <ul className="premium-card divide-y divide-border/60">{rows.map(r=><li key={r.id}><button type="button" className="block min-h-12 w-full p-4 text-left text-sm hover:bg-muted/30" onClick={()=>setSelected(r)}>
   <span className="font-medium">{who==='driver'?`You ${formatAuditAction(r.action,r.entity_type)} for ${r.driver_email??'driver'}`:`${r.assistant_email??'Assistant'} ${formatAuditAction(r.action,r.entity_type)}`}</span>
   <span className="block text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()} · Tap for details</span></button></li>)}</ul>}
  <div className="flex flex-wrap items-center gap-2" aria-label="Activity pages">
   <Button variant="outline" className="min-h-12" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</Button>
   {pageNums.map(n=><Button key={n} variant={n===page?'default':'outline'} className="min-h-12 min-w-12" aria-current={n===page?'page':undefined} onClick={()=>setPage(n)}>{n}</Button>)}
   <Button variant="outline" className="min-h-12" disabled={page>=pages} onClick={()=>setPage(page+1)}>Next</Button>
   <span className="text-sm text-muted-foreground">Showing {total===0?0:(page-1)*10+1}-{Math.min(page*10,total)} of {total}</span>
  </div>
  <Dialog open={!!selected} onOpenChange={o=>!o&&setSelected(null)}><DialogContent><DialogHeader><DialogTitle>Activity details</DialogTitle></DialogHeader>
   {selected&&<div className="space-y-3 text-sm"><p className="font-bold">{formatAuditAction(selected.action,selected.entity_type)}</p>
   <p>{who==='driver'?selected.driver_email:selected.assistant_email}</p><p className="text-muted-foreground">{new Date(selected.created_at).toLocaleString()}</p>
   <p className="text-muted-foreground">Record kept for proof. Open the driver workspace from My drivers if access is still active; deleted items and ended access stay proof-only here.</p>
   </div>}</DialogContent></Dialog>
 </div>;
}
