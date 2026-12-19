import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Crown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { TrialOfferCard } from '@/components/billing/TrialOfferCard';

interface ProUpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  featureName: string;
}

export function ProUpgradeModal({ open, onOpenChange, featureName }: ProUpgradeModalProps) {
  const navigate = useNavigate();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="text-center items-center">
          <div className="rounded-2xl bg-primary/10 p-4 mb-2">
            <Crown className="h-8 w-8 text-primary" />
          </div>
          <DialogTitle className="font-heading text-lg">Pro Feature</DialogTitle>
          <DialogDescription className="text-sm">
            {featureName} is available with the Pro plan.
          </DialogDescription>
        </DialogHeader>
        <TrialOfferCard family="driver" />
        <Button
          className="w-full h-11 font-bold mt-2"
          onClick={() => {
            onOpenChange(false);
            window.location.hash = '';
            navigate('/pricing');
          }}
        >
          <Crown className="h-4 w-4 mr-2" />
          Upgrade to Pro
        </Button>
      </DialogContent>
    </Dialog>
  );
}
