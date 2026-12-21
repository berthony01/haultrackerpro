import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SendFeedbackModal } from '@/components/SendFeedbackModal';
import type { FeedbackSource } from '@/lib/feedback';

/** One feedback door for every workspace. Same modal everywhere. */
export function FeedbackButton({
  source, label = 'Send Feedback', variant = 'outline', className = 'min-h-11',
  initialCategory, fullWidth = false,
}: {
  source: FeedbackSource;
  label?: string;
  variant?: 'outline' | 'ghost' | 'default';
  className?: string;
  initialCategory?: string;
  fullWidth?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        className={`${className}${fullWidth ? ' w-full justify-start' : ''}`}
        onClick={() => setOpen(true)}
        data-testid={`feedback-button-${source.role}${source.channel === 'telegram' ? '-telegram' : ''}`}
      >
        <MessageSquare className="mr-2 h-4 w-4" aria-hidden="true" />
        {label}
      </Button>
      <SendFeedbackModal open={open} onOpenChange={setOpen} source={source} initialCategory={initialCategory} />
    </>
  );
}
