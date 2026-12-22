import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  freeAccountUrl,
  signInResumeUrl,
  type PublicJobIntent,
} from '@/lib/opportunities/publicJobs';

const COPY: Record<
  PublicJobIntent,
  { title: string; body: string; cta: string }
> = {
  apply: {
    title: 'Create a free account to apply',
    body: 'Browsing is public. Applying takes a free HaulTrackerPro account so the recruiter gets your application in one place and your contact stays private until you choose to share it. After you sign up, you come straight back to this job to finish applying.',
    cta: 'Create free account and apply',
  },
  message: {
    title: 'Create a free account to message',
    body: 'Browsing is public. Messaging the recruiter takes a free HaulTrackerPro account so the conversation stays private and in one inbox. No phone or email is shown publicly. After you sign up, you come straight back to this job to send your message.',
    cta: 'Create free account and message',
  },
  refer: {
    title: 'Sign in for a tracked referral',
    body: 'Sharing this job publicly is free and generic: that link carries no referrer and tracks nothing. A tracked referral needs a free account, so the referral can be credited to you and you can track it. After you sign up, you come straight back to this job for your tracked link.',
    cta: 'Create free account for tracked referral',
  },
};

/**
 * Signed-out apply / message / tracked-referral prompt. The free account
 * is the gate; the exact job and intent resume after sign-up or sign-in,
 * and an incoming tracked ref is preserved through both doors.
 */
export function FreeAccountPrompt({
  open,
  onOpenChange,
  jobId,
  jobTitle,
  intent,
  shareRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  jobTitle?: string | null;
  intent: PublicJobIntent;
  shareRef?: string | null;
}) {
  const copy = COPY[intent];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="free-account-prompt">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary" aria-hidden="true" />
            {copy.title}
          </DialogTitle>
          <DialogDescription>
            {jobTitle ? `${jobTitle}. ` : ''}
            {copy.body}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
          <Button asChild className="min-h-11 w-full">
            <Link to={freeAccountUrl(jobId, intent, shareRef)}>{copy.cta}</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11 w-full">
            <Link to={signInResumeUrl(jobId, intent, shareRef)}>
              I already have an account. Sign in
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="min-h-11 w-full"
            onClick={() => onOpenChange(false)}
          >
            Keep browsing jobs
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
