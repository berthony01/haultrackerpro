import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Package, Pencil, Plus, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  useAgencyPackageMutations,
  useAgencyPackages,
  type ServicePackage,
} from '@/hooks/useAgencyWorkflow';
import { useAgencyEntitlement } from '@/hooks/useAgencyEntitlement';
import { useAgencyWorkspacePermissions } from '@/hooks/useAgencyWorkspacePermissions';
import {
  ASSISTANT_PERMISSION_KEYS,
  PERMISSION_LABELS,
  type AssistantPermissionKey,
  type AssistantPermissions,
} from '@/lib/assistantPermissions';
import { ASSISTANT_PRESETS, presetPermissions, type AssistantPreset } from '@/lib/lockedBatchB2';

export function ServicePackagesSection({ agencyId }: { agencyId: string }) {
  // Phase AM-1C-A — packages are the first AM-1B permission consumer.
  // `packages_view` gates the private list; `packages_manage` gates mutations.
  // Role labels are never consulted, and manage never implies view.
  const {
    canViewPackages,
    canManagePackages,
    isLoading: permissionsLoading,
    isError: permissionsError,
  } = useAgencyWorkspacePermissions(agencyId);

  const { data: packages, isLoading } = useAgencyPackages(agencyId, {
    enabled: canViewPackages,
  });
  const { entitlement } = useAgencyEntitlement(agencyId);
  const billingCancelled = entitlement.status === 'cancelled';
  const createDisabled = billingCancelled || !canManagePackages;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            Service packages drivers can pick
          </CardTitle>
          {!permissionsLoading && !permissionsError && canManagePackages && (
            <PackageEditorDialog agencyId={agencyId} disabled={createDisabled} />
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {permissionsLoading ? (
          <p className="text-sm text-muted-foreground">Checking your access…</p>
        ) : permissionsError ? (
          <p className="text-sm text-muted-foreground">
            Service packages are unavailable right now.
          </p>
        ) : !canViewPackages && !canManagePackages ? (
          <p className="text-sm text-muted-foreground">
            You do not have access to service packages in this agency workspace.
          </p>
        ) : (
          <>
            <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">
              <p>
                A package is one offer a driver can pick, like monthly bookkeeping. Drivers see
                your active packages when they open your share link in Setup &amp; Billing
                (“Share with drivers who may hire you”).
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Name the help and say what is included.</li>
                <li>Write the price drivers see. It is display text only: HaulTrackerPro does not charge the driver or process your service payment. You agree and collect payment outside the platform.</li>
                <li>Suggest the access you need. That is a suggestion only. The driver approves the exact access later and can revoke it anytime.</li>
                <li>Keep it Active so drivers can pick it. Inactive packages stay hidden from drivers.</li>
              </ol>
            </div>

            {billingCancelled && canManagePackages && (
              <p className="text-xs text-muted-foreground">
                Agency billing is not active. Start or restart billing from Setup & Billing before creating
                a new service package. Existing packages can still be edited or deactivated.
              </p>
            )}

            {!canViewPackages ? (
              <p className="text-xs text-muted-foreground">
                You can create service packages, but you do not have permission to view this
                agency’s existing packages.
              </p>
            ) : isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading…</p>
            ) : !packages || packages.length === 0 ? (
              <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground space-y-2">
                <p className="font-medium text-foreground">No packages yet. Create your first one.</p>
                <p>Examples drivers understand:</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><em>Basic Load Entry</em>: you enter their loads for them.</li>
                  <li><em>Expense and Fuel Tracking</em>: you keep expenses and fuel logs up to date.</li>
                  <li><em>Monthly Bookkeeping Support</em>: loads, expenses, fuel, and a monthly report check.</li>
                  <li><em>Full Back Office Management</em>: day-to-day paperwork, settlements help, and reports.</li>
                </ul>
              </div>
            ) : (
              <div className="space-y-2">
                {packages.map((pk) => (
                  <PackageRow
                    key={pk.id}
                    pkg={pk}
                    agencyId={agencyId}
                    canManage={canManagePackages}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}


function PackageRow({
  pkg,
  agencyId,
  canManage,
}: {
  pkg: ServicePackage;
  agencyId: string;
  canManage: boolean;
}) {
  return (
    <div className="rounded-md border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-medium truncate">{pkg.name}</p>
            {pkg.is_active
              ? <Badge variant="outline">Active: drivers can pick this</Badge>
              : <Badge variant="outline">Inactive: hidden from drivers</Badge>}
          </div>
          {pkg.description && (
            <p className="text-xs text-muted-foreground mt-1">{pkg.description}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
            {pkg.price_display_text && <span>Price drivers see: {pkg.price_display_text}</span>}
            {pkg.billing_frequency_display_text && (
              <span>How often: {pkg.billing_frequency_display_text}</span>
            )}
          </div>
          {ASSISTANT_PERMISSION_KEYS.filter((k) => pkg.recommended_permissions?.[k]).length > 0 && (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Suggested access (driver approves the real access later):{' '}
              {ASSISTANT_PERMISSION_KEYS.filter((k) => pkg.recommended_permissions?.[k])
                .map((k) => PERMISSION_LABELS[k]).join('; ')}
            </p>
          )}
        </div>
        {canManage && <PackageEditorDialog agencyId={agencyId} existing={pkg} />}
      </div>
    </div>
  );
}

function PackageEditorDialog({
  agencyId,
  existing,
  disabled,
}: {
  agencyId: string;
  existing?: ServicePackage;
  disabled?: boolean;
}) {

  const { create, update } = useAgencyPackageMutations();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [price, setPrice] = useState(existing?.price_display_text ?? '');
  const [freq, setFreq] = useState(existing?.billing_frequency_display_text ?? '');
  const [isActive, setIsActive] = useState(existing?.is_active ?? true);
  const [perms, setPerms] = useState<AssistantPermissions>(existing?.recommended_permissions ?? {});
  const [appliedPreset, setAppliedPreset] = useState<AssistantPreset | null>(null);

  // Re-audit fix: presets apply here, not only at assistant invite time.
  // Applying sets the recommended scopes; the driver still approves the
  // actual delegation, so no approved access changes silently.
  const applyPreset = (preset: AssistantPreset) => {
    setPerms(presetPermissions(preset));
    setAppliedPreset(preset);
  };

  const togglePerm = (k: AssistantPermissionKey) => {
    setAppliedPreset(null);
    setPerms((p) => ({ ...p, [k]: !p[k] }));
  };

  async function save() {
    try {
      if (existing) {
        await update.mutateAsync({
          id: existing.id,
          agency_id: agencyId,
          name,
          description,
          price_display_text: price,
          billing_frequency_display_text: freq,
          recommended_permissions: perms,
          is_active: isActive,
        });
        toast({ title: 'Package updated' });
      } else {
        await create.mutateAsync({
          agency_id: agencyId,
          name,
          description,
          price_display_text: price,
          billing_frequency_display_text: freq,
          recommended_permissions: perms,
        });
        toast({ title: 'Package created' });
      }
      setOpen(false);
    } catch (e: any) {
      toast({ title: 'Could not save package', description: e?.message, variant: 'destructive' });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (disabled ? setOpen(false) : setOpen(o))}>
      <DialogTrigger asChild>
        {existing ? (
          <Button variant="outline" className="min-h-11 shrink-0" aria-label={`Edit package ${existing.name}`}>
            <Pencil className="mr-1 h-4 w-4" aria-hidden /> Edit
          </Button>
        ) : (
          <Button className="min-h-11" disabled={disabled}>
            <Plus className="mr-1 h-4 w-4" />
            New package
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-h-[90dvh] sm:max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{existing ? 'Edit package' : 'New service package'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Package name drivers see</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. Monthly Bookkeeping Support" />
          </div>
          <div className="space-y-2">
            <Label>What is included</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Price drivers see (display only)</Label>
              <Input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$150" />
              <p className="text-xs text-muted-foreground">HaulTrackerPro does not charge the driver. You collect payment outside the platform.</p>
            </div>
            <div className="space-y-2">
              <Label>How often</Label>
              <Input
                value={freq}
                onChange={(e) => setFreq(e.target.value)}
                placeholder="per month"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Suggested access (suggestion only)</Label>
            <p className="text-xs text-muted-foreground">Pick a starting point, then adjust. The driver approves the exact access before anyone can act, and can revoke it anytime.</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Apply a preset">
              {(Object.keys(ASSISTANT_PRESETS) as AssistantPreset[]).map((k) => (
                <Button
                  key={k}
                  type="button"
                  size="sm"
                  variant={appliedPreset === k ? 'default' : 'outline'}
                  className="min-h-11"
                  aria-pressed={appliedPreset === k}
                  onClick={() => applyPreset(k)}
                >
                  Apply {ASSISTANT_PRESETS[k].label}
                </Button>
              ))}
            </div>
            <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
              {(Object.keys(ASSISTANT_PRESETS) as AssistantPreset[]).map((k) => (
                <li key={k}><span className="font-semibold text-foreground">{ASSISTANT_PRESETS[k].label}:</span> {ASSISTANT_PRESETS[k].plain}</li>
              ))}
            </ul>
            {appliedPreset && (
              <p className="text-xs text-muted-foreground" data-testid="applied-preset-note">
                {ASSISTANT_PRESETS[appliedPreset].label} applied below. You can still turn any switch on or off.
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 rounded-md border p-3">
              {ASSISTANT_PERMISSION_KEYS.map((k) => (
                <label
                  key={k}
                  className="flex items-center justify-between gap-3 text-sm cursor-pointer"
                >
                  <span>{PERMISSION_LABELS[k]}</span>
                  <Switch aria-label={PERMISSION_LABELS[k]} checked={!!perms[k]} onCheckedChange={() => togglePerm(k)} />
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              This never grants access by itself. The driver still has to approve every
              assistant individually. Billing, account deletion, and inviting other assistants
              are never included.
            </p>
          </div>
          {existing && (
            <label className="flex items-center justify-between text-sm">
              <span>Active: drivers can pick this package</span>
              <Switch aria-label="Active: drivers can pick this package" checked={isActive} onCheckedChange={setIsActive} />
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" className="min-h-11" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            onClick={save}
            disabled={create.isPending || update.isPending || name.trim().length < 2}
          >
            {existing ? 'Save changes' : 'Create package'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
