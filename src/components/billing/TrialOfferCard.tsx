import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePlanTrials } from '@/hooks/usePlanTrials';
import { TRIAL_OFFERS, trialDaysLeft, type TrialFamily } from '@/lib/planTrials';
export function TrialOfferCard({family,onStarted}:{family:TrialFamily;onStarted?:()=>void}){
 const offer=TRIAL_OFFERS[family]; const {trials,startTrial,starting}=usePlanTrials(); const trial=trials.find(t=>t.family===family); const [msg,setMsg]=useState<string|null>(null);
 if(trial?.status==='active') return <Card className="p-5 border-primary/40" data-testid={`trial-active-${family}`}><h3 className="font-black">{offer.label} trial active</h3><p className="mt-1 text-sm text-muted-foreground">{trialDaysLeft(trial.ends_at)} days left. Trial ends {new Date(trial.ends_at).toLocaleDateString()}. Then {offer.price} if you choose to continue. No card was charged.</p></Card>;
 if(trial) return <Card className="p-5" data-testid={`trial-used-${family}`}><h3 className="font-black">{offer.label} trial used</h3><p className="mt-1 text-sm text-muted-foreground">Your data is preserved. Continue at {offer.price} when ready.</p></Card>;
 return <Card className="p-5 border-primary/30" data-testid={`trial-offer-${family}`}>
  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Preview before you pay</p>
  <h3 className="mt-1 text-lg font-black">Try {offer.label} free for 7 days</h3>
  <p className="mt-1 text-sm text-muted-foreground">{offer.preview}</p>
  <p className="mt-2 text-sm font-semibold">No card upfront. Trial starts when you tap Start, not at signup. After 7 days it ends unless you choose {offer.price}. Your data stays.</p>
  <Button className="mt-4 min-h-11" disabled={starting} onClick={async()=>{setMsg(null);try{await startTrial(family);setMsg('Trial started.');onStarted?.();}catch(e:any){setMsg(e?.message||'Could not start trial.');}}}>{starting?'Starting…':'Start 7-day trial'}</Button>
  {msg&&<p role="status" className="mt-2 text-sm text-muted-foreground">{msg}</p>}
 </Card>;
}
