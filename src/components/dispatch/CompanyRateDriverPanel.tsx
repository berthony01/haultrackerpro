/** Company side of the Driver Report Card.
 * A company can rate only a driver it actually worked with (completed
 * dispatched load or verified hire), the driver always sees which company
 * rated them and the factual basis, and bonus criteria are locked in
 * plain words before the period starts. No hidden notes, no blacklist:
 * a company sees only its own ratings, never another company's. */
import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import {
  ANTI_BLACKLIST_COPY, REPORT_CATEGORIES, bonusProgressLabel, categoryLabel,
  disputeLabel, ratingDateLabel,
  type BonusCriteria, type EligibleDriver, type ReportCategoryKey,
  type ReportRating,
} from '@/lib/driverReportCard';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

export function CompanyRateDriverPanel({ recruiterId }: { recruiterId: string }) {
  const [eligible, setEligible] = useState<EligibleDriver[] | null>(null);
  const [ownRatings, setOwnRatings] = useState<ReportRating[]>([]);
  const [bonuses, setBonuses] = useState<BonusCriteria[]>([]);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [driverKey, setDriverKey] = useState('');
  const [scores, setScores] = useState<Partial<Record<ReportCategoryKey, number>>>({});
  const [basis, setBasis] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  // Bonus form
  const [bonusDriver, setBonusDriver] = useState('');
  const [bonusCategory, setBonusCategory] = useState<ReportCategoryKey>('safety');
  const [bonusThreshold, setBonusThreshold] = useState('4.5');
  const [bonusAmount, setBonusAmount] = useState('');
  const [bonusStart, setBonusStart] = useState('');
  const [bonusEnd, setBonusEnd] = useState('');
  const [bonusTerms, setBonusTerms] = useState('');

  const load = useCallback(async () => {
    try {
    const [drivers, ratings, criteria] = await Promise.all([
      rpc('list_driver_report_card_eligible_drivers', { _recruiter_id: recruiterId }),
      rpc('list_my_company_driver_report_ratings', { _recruiter_id: recruiterId }),
      rpc('list_my_company_driver_bonus_criteria', { _recruiter_id: recruiterId }),
    ]);
    if (drivers.error || !Array.isArray(drivers.data)) { setFailed(true); return; }
    setEligible(drivers.data as EligibleDriver[]);
    setOwnRatings(Array.isArray(ratings.data) ? ratings.data as ReportRating[] : []);
    setBonuses(Array.isArray(criteria.data) ? criteria.data as BonusCriteria[] : []);
    } catch { setFailed(true); }
  }, [recruiterId]);

  useEffect(() => { void load(); }, [load]);

  if (failed) return (
    <section className="premium-card p-5" role="alert">
      <h2 className="text-lg font-bold">Rate a driver</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Driver ratings could not be loaded. This needs company owner or dispatch
        staff access.
      </p>
      <Button className="mt-3 min-h-12" variant="outline" onClick={() => { setFailed(false); void load(); }}>Try again</Button>
    </section>
  );
  if (!eligible) return <p role="status" className="premium-card p-5 text-sm text-muted-foreground">Loading driver report card tools…</p>;

  const selected = eligible.find(d =>
    `${d.driver_user_id}:${d.load_id ?? d.application_id}` === driverKey) ?? null;
  const bonusSelected = eligible.find(d => d.driver_user_id === bonusDriver) ?? null;

  const submitRating = async () => {
    if (!selected) { setStatus('Pick a driver you actually worked with first.'); return; }
    if (Object.keys(scores).length === 0) { setStatus('Rate at least one category.'); return; }
    if (!basis.trim()) { setStatus('Write the factual basis. The driver sees it exactly as written.'); return; }
    setBusy(true); setStatus('');
    const result = await rpc('submit_driver_report_card_rating', {
      _recruiter_id: recruiterId, _driver_user_id: selected.driver_user_id,
      _ratings: scores, _factual_basis: basis.trim(),
      _load_id: selected.load_id, _application_id: selected.application_id,
    });
    setBusy(false);
    if (result.error) {
      setStatus(result.error.message?.includes('already_rated')
        ? 'This load or hire period was already rated. One rating set per completed load, or per hire each quarter.'
        : 'The rating could not be saved. Nothing was recorded.');
      return;
    }
    setScores({}); setBasis('');
    setStatus(`Rating saved for ${selected.driver_name}. The driver sees your company name, the date, and the factual basis, and can dispute anything factually wrong. Ratings expire from scores after 12 months.`);
    void load();
  };

  const respond = async (ratingId: string) => {
    const text = (responses[ratingId] ?? '').trim();
    if (!text) { setStatus('Write a factual response first.'); return; }
    setBusy(true);
    const result = await rpc('respond_to_driver_report_dispute', {
      _rating_id: ratingId, _response: text,
    });
    setBusy(false);
    if (result.error) { setStatus('Response could not be saved.'); return; }
    setStatus('Response saved. The driver dispute note stays exactly as the driver wrote it; you cannot edit or delete it.');
    void load();
  };

  const submitBonus = async () => {
    if (!bonusSelected) { setStatus('Pick a driver for the bonus criteria.'); return; }
    const threshold = Number(bonusThreshold);
    const amount = Number(bonusAmount);
    if (!(threshold >= 1 && threshold <= 5) || !(amount > 0)
      || !bonusStart || !bonusEnd || !bonusTerms.trim()) {
      setStatus('Fill in category, threshold, amount, dates and the plain-words terms.');
      return;
    }
    setBusy(true); setStatus('');
    const result = await rpc('create_driver_bonus_criteria', {
      _recruiter_id: recruiterId, _driver_user_id: bonusSelected.driver_user_id,
      _category: bonusCategory, _threshold_score: threshold, _amount: amount,
      _period_start: bonusStart, _period_end: bonusEnd,
      _plain_terms: bonusTerms.trim(),
    });
    setBusy(false);
    if (result.error) {
      setStatus(result.error.message?.includes('future')
        ? 'The bonus period must start in the future, so the driver sees the terms before it begins.'
        : 'Bonus criteria could not be saved. Nothing was locked.');
      return;
    }
    setBonusTerms(''); setBonusAmount('');
    setStatus(`Bonus criteria locked for ${bonusSelected.driver_name}. The driver sees the exact terms now, and they cannot be edited later. HaulTrackerPro tracks progress only; the bonus is paid externally by your company.`);
    void load();
  };

  const disputed = ownRatings.filter(r =>
    r.dispute_status === 'open' || r.dispute_status === 'company_responded');

  return (
    <section aria-label="Rate a driver" className="premium-card min-w-0 space-y-5 p-4 sm:p-5">
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold nav-active-label">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Driver Report Card
        </p>
        <h2 className="mt-1 text-xl font-bold">Rate a driver you worked with</h2>
        <p className="mt-1 text-sm text-muted-foreground">{ANTI_BLACKLIST_COPY}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Only drivers with a completed dispatched load or a verified hire with
          your company can be rated. The driver sees your company name, the date
          and your factual basis, and can dispute anything factually wrong.
          Disputed ratings are excluded from scores while under review. Ratings
          expire from scores after 12 months. You see only your own ratings,
          never another company's.
        </p>
      </header>

      {eligible.length === 0 ? (
        <p className="rounded-xl border border-border/60 p-4 text-sm text-muted-foreground">
          No eligible drivers yet. A driver becomes rateable after completing a
          dispatched load with your company, or after a verified hire.
        </p>
      ) : (
        <div className="space-y-4 rounded-xl border border-border/60 p-4">
          <label className="block text-sm font-semibold">
            Driver
            <select aria-label="Driver to rate" value={driverKey}
              onChange={e => setDriverKey(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Pick a driver</option>
              {eligible.map(d => (
                <option key={`${d.driver_user_id}:${d.load_id ?? d.application_id}`}
                  value={`${d.driver_user_id}:${d.load_id ?? d.application_id}`}>
                  {d.driver_name} ({d.basis_type === 'dispatched_load'
                    ? `${d.completed_loads} completed load${d.completed_loads === 1 ? '' : 's'}`
                    : 'verified hire'})
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-3">
            {REPORT_CATEGORIES.map(({ key, label, blurb }) => (
              <div key={key} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-xs text-muted-foreground">{blurb}</span>
                </span>
                <span className="flex gap-1" role="radiogroup" aria-label={`${label} rating`}>
                  {[1, 2, 3, 4, 5].map(value => (
                    <Button key={value} type="button"
                      variant={scores[key] === value ? 'default' : 'outline'}
                      className="min-h-12 min-w-12" role="radio"
                      aria-checked={scores[key] === value}
                      aria-label={`${label} ${value} of 5`}
                      onClick={() => setScores(prev => ({ ...prev, [key]: value }))}>
                      <Star className="h-4 w-4" aria-hidden />{value}
                    </Button>
                  ))}
                </span>
              </div>
            ))}
          </div>
          <label className="block text-sm font-semibold">
            Factual basis (the driver sees this exactly)
            <Textarea className="mt-1" rows={3} maxLength={2000} value={basis}
              onChange={e => setBasis(e.target.value)}
              placeholder="Facts only. Example: Delivered on time, POD uploaded same day, called ahead about a delay at the receiver." />
          </label>
          <Button className="min-h-12" disabled={busy} onClick={() => void submitRating()}>
            Save rating
          </Button>
        </div>
      )}

      {disputed.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-bold">Disputes to answer</h3>
          <p className="text-sm text-muted-foreground">
            Respond with facts. You can never edit or delete the driver's dispute
            note. The rating stays excluded from scores until moderation decides.
          </p>
          {disputed.map(r => (
            <article key={r.id} className="rounded-xl border border-border/60 p-4">
              <p className="text-sm font-semibold">
                {categoryLabel(r.category)} {r.score}/5 for {r.driver_name ?? 'Verified driver'},
                rated {ratingDateLabel(r.created_at)}
              </p>
              <p className="mt-1 break-words text-sm">{r.factual_basis}</p>
              <p className="mt-1 text-sm font-semibold">{disputeLabel(r)}</p>
              {r.dispute_note && <p className="mt-0.5 break-words text-sm">Driver note: {r.dispute_note}</p>}
              {r.company_response && (
                <p className="mt-1 break-words text-sm">
                  <span className="font-semibold">Your response: </span>{r.company_response}
                </p>
              )}
              <label className="mt-3 block text-sm font-semibold">
                {r.company_response ? 'Update your factual response' : 'Respond with facts'}
                <Textarea className="mt-1" rows={2} maxLength={2000}
                  value={responses[r.id] ?? ''}
                  onChange={e => setResponses(prev => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Facts that answer the correction, with dates or record references." />
              </label>
              <Button className="mt-2 min-h-12" variant="outline" disabled={busy}
                onClick={() => void respond(r.id)}>Save response</Button>
            </article>
          ))}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-border/60 p-4">
        <div>
          <h3 className="font-bold">Set transparent bonus criteria</h3>
          <p className="text-sm text-muted-foreground">
            The driver sees the category, threshold, amount and dates in plain
            words before the period starts. Once saved, the terms are locked and
            cannot be edited. HaulTrackerPro tracks progress only; any bonus is
            paid externally by your company and is not guaranteed.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Driver
            <select aria-label="Driver for bonus criteria" value={bonusDriver}
              onChange={e => setBonusDriver(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Pick a driver</option>
              {eligible.map(d => (
                <option key={d.driver_user_id} value={d.driver_user_id}>{d.driver_name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Category
            <select aria-label="Bonus category" value={bonusCategory}
              onChange={e => setBonusCategory(e.target.value as ReportCategoryKey)}
              className="mt-1 min-h-12 w-full rounded-md border border-input bg-background px-3 text-sm">
              {REPORT_CATEGORIES.map(c => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Threshold average (1 to 5)
            <Input className="mt-1 min-h-12" type="number" min="1" max="5" step="0.1"
              value={bonusThreshold} onChange={e => setBonusThreshold(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">
            Bonus amount (USD)
            <Input className="mt-1 min-h-12" type="number" min="1" step="1"
              value={bonusAmount} onChange={e => setBonusAmount(e.target.value)}
              placeholder="500" />
          </label>
          <label className="block text-sm font-semibold">
            Period starts
            <Input className="mt-1 min-h-12" type="date" value={bonusStart}
              onChange={e => setBonusStart(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">
            Period ends
            <Input className="mt-1 min-h-12" type="date" value={bonusEnd}
              onChange={e => setBonusEnd(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm font-semibold">
          Terms in plain words (the driver sees this exactly)
          <Textarea className="mt-1" rows={3} maxLength={2000} value={bonusTerms}
            onChange={e => setBonusTerms(e.target.value)}
            placeholder="Example: Keep your Safety average at 4.5 or higher on our verified ratings this quarter and we pay a $500 bonus with the first settlement after the period ends." />
        </label>
        <Button className="min-h-12" disabled={busy} onClick={() => void submitBonus()}>
          Lock bonus criteria
        </Button>
        {bonuses.length > 0 && (
          <ul className="space-y-2">
            {bonuses.map(b => (
              <li key={b.id} className="rounded-lg bg-muted/40 p-3 text-sm">
                <span className="font-semibold">
                  ${Number(b.amount).toLocaleString()} {categoryLabel(b.category)} bonus, locked.
                </span>{' '}
                {bonusProgressLabel(b)}
              </li>
            ))}
          </ul>
        )}
      </div>

      {status && <p role="status" className="text-sm font-medium">{status}</p>}
    </section>
  );
}
