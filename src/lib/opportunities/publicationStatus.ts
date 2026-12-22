export type PublicationBadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive';

export type RecruiterQaPublicationContext = 'public' | 'qa_only' | 'unknown';

export type OpportunityPublicationStateKey =
  | 'live'
  | 'qa_only'
  | 'visibility_unknown'
  | 'draft'
  | 'paused'
  | 'closed'
  | 'pending'
  | 'rejected'
  | 'incomplete'
  | 'not_visible';

export interface OpportunityPublicationInput {
  status: string;
  admin_review_status: string | null;
  published_at: string | null;
}

export interface OpportunityPublicationStatus {
  key: OpportunityPublicationStateKey;
  label: string;
  description: string;
  variant: PublicationBadgeVariant;
  isDriverVisible: boolean;
}

export function getOpportunityPublicationStatus(
  opportunity: OpportunityPublicationInput,
  context: RecruiterQaPublicationContext = 'unknown',
): OpportunityPublicationStatus {
  // published_at is accepted for call-site compatibility but is not a
  // visibility input (D4: the server predicate does not require it).
  const { status, admin_review_status } = opportunity;

  if (status === 'draft') {
    return {
      key: 'draft',
      label: 'Draft — not visible',
      description: 'Not visible to drivers until you publish it.',
      variant: 'outline',
      isDriverVisible: false,
    };
  }

  if (status === 'paused') {
    return {
      key: 'paused',
      label: 'Paused — not visible',
      description: 'Not visible to drivers while the listing is paused.',
      variant: 'secondary',
      isDriverVisible: false,
    };
  }

  if (status === 'closed') {
    return {
      key: 'closed',
      label: 'Closed — not visible',
      description: 'Not visible to drivers because the listing is closed.',
      variant: 'secondary',
      isDriverVisible: false,
    };
  }

  if (status === 'active') {
    if (admin_review_status === 'rejected') {
      return {
        key: 'rejected',
        label: 'Changes required',
        description: 'Not visible to drivers because this opportunity was rejected.',
        variant: 'destructive',
        isDriverVisible: false,
      };
    }
    if (admin_review_status === 'pending') {
      return {
        key: 'pending',
        label: 'Pending publication',
        description:
          'Active in your dashboard, but not visible to drivers while publication is pending.',
        variant: 'secondary',
        isDriverVisible: false,
      };
    }
    if (admin_review_status === 'approved') {
      // D4: published_at is not part of the server visibility predicate
      // (it only orders results), so a null published_at must not be
      // reported as hidden or incomplete here either.
      if (context === 'qa_only') {
        return {
          key: 'qa_only',
          label: 'QA only · Hidden from other drivers',
          description: 'This QA listing is hidden from ordinary drivers in the opportunities marketplace.',
          variant: 'secondary',
          isDriverVisible: false,
        };
      }
      if (context !== 'public') {
        return {
          key: 'visibility_unknown',
          label: 'Visibility not verified',
          description: 'Unable to confirm driver visibility for this listing.',
          variant: 'outline',
          isDriverVisible: false,
        };
      }
      return {
        key: 'live',
        label: 'Live to drivers',
        description: 'Visible in the driver opportunities marketplace.',
        variant: 'default',
        isDriverVisible: true,
      };
    }
  }

  return {
    key: 'not_visible',
    label: 'Not visible to drivers',
    description: 'This opportunity is not currently visible in the driver marketplace.',
    variant: 'outline',
    isDriverVisible: false,
  };
}
