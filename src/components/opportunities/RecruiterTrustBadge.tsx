/** Locked Batch B1: honest DOT/MC verification badge.
 * Verified means HaulTrackerPro checked the carrier numbers. Numbers the
 * recruiter typed are labeled self-reported. Nothing is dressed up. */
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ShieldAlert, ShieldQuestion } from 'lucide-react';
import { dotMcBadge } from '@/lib/recruiterTrust';

export function RecruiterTrustBadge({ profile, className }: {
  profile: {
    dot_number?: string | null; mc_number?: string | null;
    dot_mc_verification_status?: string | null;
    carrier_dot_number?: string | null; carrier_mc_number?: string | null;
  } | null | undefined;
  className?: string;
}) {
  const badge = dotMcBadge({
    dot_number: profile?.dot_number ?? profile?.carrier_dot_number,
    mc_number: profile?.mc_number ?? profile?.carrier_mc_number,
    dot_mc_verification_status: profile?.dot_mc_verification_status,
  });
  const Icon = badge.state === 'verified' ? ShieldCheck
    : badge.state === 'rejected' ? ShieldAlert : ShieldQuestion;
  const tone = badge.state === 'verified'
    ? 'border-success/40 text-success'
    : badge.state === 'rejected'
      ? 'border-destructive/40 text-destructive'
      : 'border-border text-muted-foreground';
  return <Badge variant="outline" className={`gap-1 text-[10px] font-semibold ${tone} ${className ?? ''}`}
    title={badge.detail} aria-label={`${badge.label}. ${badge.detail}`}>
    <Icon className="h-3 w-3" aria-hidden /> {badge.label}
  </Badge>;
}
