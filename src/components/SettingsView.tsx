import { useState, useEffect, useRef } from 'react';
import { useUserSettings } from '@/hooks/useUserSettings';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { Button } from '@/components/ui/button';
import { PlatformReferralPanel } from '@/components/LockedBatchCPanels';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Settings, DollarSign, Calendar, Sparkles, Crown, Lock, ArrowLeft, Shield, Trash2, Download, MessageSquare, Bug, HelpCircle, Mail, FileText, ExternalLink, CheckCircle, Building2, Percent, CreditCard, AlertTriangle, BookOpen, BellOff, User, Bell, Database, LifeBuoy, Calculator, FileSpreadsheet, Users } from 'lucide-react';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { AssistantsPanel } from '@/components/assistants/AssistantsPanel';
import { DriverAssistantActivityLog } from '@/components/assistants/DriverAssistantActivityLog';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { DeleteAccountModal } from '@/components/DeleteAccountModal';
import { SendFeedbackModal } from '@/components/SendFeedbackModal';
import { TaxPlannerSettings } from '@/components/TaxPlannerSettings';
import { CostProfileSettings } from '@/components/CostProfileSettings';
import { NotificationPreferencesPanel } from '@/components/notifications/NotificationPreferencesPanel';
import { QuarterlyReminderSettings } from '@/components/QuarterlyReminderSettings';
import { CSVImport } from '@/components/CSVImport';
import { TelegramConnectionSection } from '@/components/TelegramConnectionSection';
import { SettingsSectionsNav, SupportDoor } from '@/components/LockedBatchB2Panels';

import { supabase } from '@/integrations/supabase/client';
import { EXPORT_TABLES, EXPORT_SCOPE_NOTE, exportRowId, fetchAllRows, fetchAllByIds } from '@/lib/fullDataExport';
import { useAdmin } from '@/hooks/useAdmin';
import { useDriverProGrant } from '@/hooks/useDriverProGrant';
import { DriverProGrantCard } from '@/components/billing/DriverProGrantCard';
import { grantDisplayState } from '@/lib/driverProGrant';
import { PAY_MODEL_VALUES, PAY_MODEL_LABELS, PAY_MODEL_DESCRIPTIONS, PayModel } from '@/lib/payModels';
import { settingsSectionForHash } from '@/lib/dashboardControls';

interface SettingsViewProps {
  onBack: () => void;
}

const proFeatures = [
  { label: 'Money Alerts', desc: 'Advanced Money Alerts: profit drops, RPM dips, high expense ratio warnings. Automatic money warnings from your numbers. No AI.' },
  { label: 'Money Health', desc: 'RPM, deadhead, expenses, and profit trend from your own records' },
  { label: 'Weekly Closeout', desc: 'Finalize weekly summaries with pay variance and deadhead tracking' },
  { label: 'Advanced Exports', desc: 'PDF exports and profit reports with expense breakdowns' },
  { label: 'Unlimited Paste Load Parser', desc: 'Unlimited auto-fill from pasted load details (free: 5/week)' },
  { label: 'Scan Rate Confirmations', desc: 'Scan rate con screenshots on your device (never uploaded) to auto-fill load details for your review' },
];

function AdminDashboardLink() {
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  if (!isAdmin) return null;
  return (
    <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => navigate('/admin')}>
      <Shield className="h-4 w-4 text-primary" /> Admin Dashboard
    </Button>
  );
}

export function SettingsView({ onBack }: SettingsViewProps) {
  const { settings, isLoading, updateSettings } = useUserSettings();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [ratePerMile, setRatePerMile] = useState('');
  const [otherFees, setOtherFees] = useState('');
  const [weekStart, setWeekStart] = useState('');
  const [currency, setCurrency] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [payType, setPayType] = useState('cpm');
  const [payPercentage, setPayPercentage] = useState('');
  const [companyStartDate, setCompanyStartDate] = useState<Date | undefined>(undefined);
  const [defaultDhPayStatus, setDefaultDhPayStatus] = useState<'unpaid' | 'same' | 'custom'>('unpaid');
  const [defaultDhPayRate, setDefaultDhPayRate] = useState('');
  const [defaultPayModel, setDefaultPayModel] = useState<string>('loaded_miles_only');
  const [lifecycleEmailsOptIn, setLifecycleEmailsOptIn] = useState(true);
  const [savingEmailPref, setSavingEmailPref] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState('');
  const [exporting, setExporting] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [openSections, setOpenSections] = useState<string[]>([]);

  // Settings anchors must open their section, not land on a closed
  // accordion. Runs on mount (deep link hash) and on hash change
  // (section nav taps and upgrade or notification links).
  useEffect(() => {
    const applyHash = () => {
      const section = settingsSectionForHash(window.location.hash);
      if (!section) return;
      setOpenSections((current) => (current.includes(section) ? current : [...current, section]));
      requestAnimationFrame(() => {
        document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const subscription = useSubscription();
  const isPro = subscription.isPro;
  const { grant: driverProGrant } = useDriverProGrant();
  const grantDisplay = grantDisplayState(driverProGrant, subscription);
  const grantActive = grantDisplay === 'active';
  const grantClaimable = grantDisplay === 'claim';

  // Sync from loaded settings once. Runs in an effect (NOT during render)
  // to avoid React's "setState during render" warning. Guarded by
  // `initialized` so the user's in-progress edits are never overwritten on
  // a settings refetch.
  useEffect(() => {
    if (!settings || initialized) return;
    setRatePerMile(settings.default_rate_per_mile?.toString() ?? '');
    setOtherFees(settings.default_other_fees?.toString() ?? '');
    setWeekStart(settings.week_start_day ?? 'sunday');
    setCurrency(settings.currency ?? 'USD');
    setCompanyName(settings.company_name ?? '');
    setPayType(settings.pay_type ?? 'cpm');
    setPayPercentage(settings.pay_percentage?.toString() ?? '');
    setCompanyStartDate(settings.company_start_date ? parseISO(settings.company_start_date) : undefined);
    setDefaultDhPayStatus(((settings as any).default_dh_pay_status ?? 'unpaid') as 'unpaid' | 'same' | 'custom');
    setDefaultDhPayRate((settings as any).default_dh_pay_rate?.toString() ?? '');
    setDefaultPayModel(((settings as any).default_pay_model as string) ?? 'loaded_miles_only');
    setLifecycleEmailsOptIn((settings as any).lifecycle_emails_opt_in ?? true);
    setInitialized(true);
  }, [settings, initialized]);

  const handleSave = () => {
    if (payType === 'percentage' && payPercentage) {
      const pct = Number(payPercentage);
      if (pct < 0 || pct > 100) {
        toast.error('Pay percentage must be between 0 and 100');
        return;
      }
    }
    updateSettings.mutate({
      default_rate_per_mile: ratePerMile ? Number(ratePerMile) : null,
      default_other_fees: otherFees ? Number(otherFees) : null,
      week_start_day: weekStart,
      currency,
      company_name: companyName.trim() || null,
      pay_type: payType,
      pay_percentage: payType === 'percentage' && payPercentage ? Number(payPercentage) : null,
      company_start_date: companyStartDate ? format(companyStartDate, 'yyyy-MM-dd') : null,
      default_dh_pay_status: defaultDhPayStatus,
      default_dh_pay_rate: defaultDhPayStatus === 'custom' && defaultDhPayRate ? Number(defaultDhPayRate) : null,
      default_pay_model: defaultPayModel,
    }, {
      onSuccess: () => toast.success('Settings saved!'),
      onError: (e) => toast.error(e.message),
    });
  };

  const handleExportData = async () => {
    if (!user) return;
    setExporting(true);
    try {
      // Final audit fix: paginated full export, no silent truncation,
      // settlements / document records / private parking spots / saved
      // opportunities / applications / referrals included. Any table
      // error fails the export instead of downloading a partial file.
      const [profile, settings, notificationPrefs] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
        (supabase as any).from('notification_preferences').select('*').eq('user_id', user.id).maybeSingle(),
      ]);
      for (const [name, r] of Object.entries({ profile, settings, notificationPrefs })) {
        if ((r as any).error) throw new Error(`Export incomplete, failed to load: ${name}`);
      }
      const tables: Record<string, unknown[]> = {};
      for (const spec of EXPORT_TABLES) {
        try {
          tables[spec.key] = await fetchAllRows(async (from, to) => {
            const { data, error } = await (supabase as any)
              .from(spec.table).select('*').eq(spec.ownerColumn, user.id)
              .order(spec.orderColumn, { ascending: true }).range(from, to);
            return { data, error };
          }, undefined, exportRowId(spec.orderColumn));
        } catch (e: any) {
          throw new Error(`Export incomplete, failed to load: ${spec.key} (${e.message})`);
        }
      }
      const settlementIds = (tables.driver_settlements as any[]).map((s) => s.id).filter(Boolean);
      tables.driver_settlement_items = await fetchAllByIds(settlementIds, async (chunk, from, to) => {
        const { data, error } = await (supabase as any)
          .from('driver_settlement_items').select('*').in('settlement_id', chunk)
          .order('id', { ascending: true }).range(from, to);
        return { data, error };
      }, undefined, exportRowId('id'));
      const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
      const exportData = {
        exported_at: new Date().toISOString(),
        export_version: 3,
        user_id: user.id,
        email: user.email,
        _scope: EXPORT_SCOPE_NOTE,
        _counts: counts,
        account: {
          profile: profile.data ?? null,
          user_settings: settings.data ?? null,
          notification_preferences: notificationPrefs.data ?? null,
        },
        tables,
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `haultrackerpro_full_export_${dateStr}.json`;
      window.localStorage.setItem('htp_last_export_at', new Date().toISOString());
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Data exported successfully!');
    } catch (err: any) {
      toast.error(err.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-in" data-testid="driver-settings">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="rounded-xl h-11 w-11 shrink-0" onClick={onBack} aria-label="Go back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-black font-heading">Settings</h1>
          <p className="text-sm text-muted-foreground">What do you need to change? Smart defaults are already on, so open only that group.</p>
        </div>
      </div>

      <div className="premium-card p-4" data-testid="settings-smart-defaults">
        <p className="text-sm font-black flex items-center gap-2"><CheckCircle className="h-4 w-4 shrink-0 text-success" /> You are set up</p>
        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">New loads use your pay defaults and your money stays private unless you grant access. Change a group below only when your pay, company, or preferences change.</p>
      </div>
      <SettingsSectionsNav />
      <Accordion type="multiple" value={openSections} onValueChange={setOpenSections} className="space-y-2" data-testid="settings-groups">

      <div id="settings-profile" />
      <AccordionItem value="account" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><User className="h-4 w-4 text-primary" /> Profile</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Your sign-in email</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">

      {/* Account info */}
      <div className="premium-card p-4 space-y-3">
          <p className="text-label">Profile</p>
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-muted-foreground/50" />
            <p className="text-sm font-medium truncate">{user?.email}</p>
          </div>
          <p className="text-[10px] text-muted-foreground/50 flex items-center gap-1">
            <Shield className="h-3 w-3" /> Encrypted in transit
          </p>
          <p className="text-xs text-muted-foreground">Your plan and billing live in Plan &amp; billing below.</p>
      </div>


        </AccordionContent>
      </AccordionItem>

      <div id="settings-pay" />
      <AccordionItem value="defaults" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><DollarSign className="h-4 w-4 text-primary" /> Pay defaults</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Optional. Used to pre-fill new loads</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">

      {/* Defaults */}
      <div className="premium-card p-4 space-y-4">
          <p className="text-label">Pay defaults for new loads</p>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Default Rate/Mile</Label>
              <div className="relative">
                <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input type="number" step="0.01" placeholder="0.00" value={ratePerMile} onChange={e => setRatePerMile(e.target.value)} className="h-11 pl-8 text-sm rounded-xl" />
              </div>
              <p className="text-[10px] text-muted-foreground leading-snug">
                This is your default <span className="font-semibold text-foreground">contract rate</span>. Effective RPM may be lower when deadhead miles are included — your contract rate doesn't change.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Default Other Fees</Label>
              <div className="relative">
                <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input type="number" step="0.01" placeholder="0.00" value={otherFees} onChange={e => setOtherFees(e.target.value)} className="h-11 pl-8 text-sm rounded-xl" />
              </div>
            </div>
          </div>

          {/* Deadhead Pay default — applied to new loads automatically */}
          <div className="space-y-2 rounded-xl border border-border/60 p-3 bg-muted/30">
            <Label className="text-xs font-semibold">Do you get paid for Deadhead miles?</Label>
            <Select value={defaultDhPayStatus} onValueChange={(v) => setDefaultDhPayStatus(v as 'unpaid' | 'same' | 'custom')}>
              <SelectTrigger data-testid="settings-default-dh-pay-status" className="h-11 text-sm rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unpaid" data-testid="settings-dh-status-unpaid">No — deadhead is unpaid</SelectItem>
                <SelectItem value="same" data-testid="settings-dh-status-same">Yes — same rate as loaded miles</SelectItem>
                <SelectItem value="custom" data-testid="settings-dh-status-custom">Yes — custom rate per mile</SelectItem>
              </SelectContent>
            </Select>

            {defaultDhPayStatus === 'custom' && (
              <div className="relative">
                <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="e.g. 0.85"
                  value={defaultDhPayRate}
                  onChange={e => setDefaultDhPayRate(e.target.value)}
                  className="h-11 pl-8 text-sm rounded-xl"
                />
              </div>
            )}
            <p className="text-[10px] text-muted-foreground leading-snug">
              New loads use this by default. You can override per load. If deadhead is unpaid, HaulTrackerPro still includes those miles in <span className="font-semibold text-foreground">Effective RPM</span> so you can see the load's true value.
            </p>
          </div>

          {/* Default Pay Model — applied to new loads automatically */}
          <div className="space-y-2 rounded-xl border border-border/60 p-3 bg-muted/30">
            <Label className="text-xs font-semibold">Default Pay Model</Label>
            <Select value={defaultPayModel} onValueChange={setDefaultPayModel}>
              <SelectTrigger data-testid="settings-default-pay-model" className="h-11 text-sm rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAY_MODEL_VALUES.map(m => (
                  <SelectItem key={m} value={m} data-testid={`settings-pay-model-option-${m}`}>{PAY_MODEL_LABELS[m]}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <p className="text-[10px] text-muted-foreground">
              {PAY_MODEL_DESCRIPTIONS[defaultPayModel as PayModel] ?? ''} You can override per load.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Week Starts On</Label>
              <Select value={weekStart} onValueChange={setWeekStart}>
                <SelectTrigger data-testid="settings-week-start" className="h-11 text-sm rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sunday" data-testid="settings-week-start-sunday">Sunday</SelectItem>
                  <SelectItem value="monday" data-testid="settings-week-start-monday">Monday</SelectItem>
                  <SelectItem value="saturday" data-testid="settings-week-start-saturday">Saturday</SelectItem>
                </SelectContent>
              </Select>

              <p className="text-[10px] text-muted-foreground leading-snug">Controls how weekly dashboard and report totals are grouped.</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="h-11 text-sm rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="USD">USD ($)</SelectItem>
                  <SelectItem value="CAD">CAD (C$)</SelectItem>
                  <SelectItem value="EUR">EUR (€)</SelectItem>
                  <SelectItem value="GBP">GBP (£)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">One Save button below saves pay and company together.</p>
        </div>

      {/* Company & Pay */}
      <div className="premium-card p-4 space-y-4">
          <p className="text-label flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5" /> Company and pay type
          </p>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Company Name</Label>
            <Input placeholder="Example: ABC Logistics" value={companyName} onChange={e => setCompanyName(e.target.value)} className="h-11 text-sm rounded-xl" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Pay Type</Label>
              <Select value={payType} onValueChange={setPayType}>
                <SelectTrigger className="h-11 text-sm rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cpm">Rate per Mile (CPM)</SelectItem>
                  <SelectItem value="percentage">Percentage (%)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {payType === 'percentage' && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Driver Pay Percentage (%)</Label>
                <div className="relative">
                  <Percent className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input type="number" step="1" min="0" max="100" placeholder="e.g. 30" value={payPercentage} onChange={e => setPayPercentage(e.target.value)} className="h-11 pl-8 text-sm rounded-xl" />
                </div>
                <p className="text-[10px] text-muted-foreground">Example: 30 for 30%</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Company Start Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full h-11 justify-start text-left font-normal rounded-xl text-sm", !companyStartDate && "text-muted-foreground")}>
                  <Calendar className="mr-2 h-4 w-4" />
                  {companyStartDate ? format(companyStartDate, 'PPP') : 'Optional'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent mode="single" selected={companyStartDate} onSelect={setCompanyStartDate} initialFocus className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
          </div>

          <Button className="w-full h-11 rounded-xl font-bold active:scale-[0.98] transition-transform" onClick={handleSave} disabled={updateSettings.isPending || isLoading}>
            {updateSettings.isPending ? 'Saving...' : 'Save pay defaults'}
          </Button>
        </div>

      {/* Cost Profile - drives Pre-Load Profit Check */}
      <CostProfileSettings />

        </AccordionContent>
      </AccordionItem>

      <div id="settings-taxes" />
      <AccordionItem value="taxes" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><Calculator className="h-4 w-4 text-primary" /> Reports & taxes</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Optional tax set-aside and reminders</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">

      {/* Tax Set-Aside Planner */}
      <TaxPlannerSettings
        settings={settings}
        onSave={(updates) => {
          updateSettings.mutate(updates, {
            onSuccess: () => toast.success('Tax settings saved!'),
            onError: (e) => toast.error(e.message),
          });
        }}
        isPending={updateSettings.isPending}
        isPro={isPro ?? false}
      />

      {/* Quarterly Tax Reminders */}
      <QuarterlyReminderSettings
        settings={settings}
        onSave={(updates) => {
          updateSettings.mutate(updates as any, {
            onSuccess: () => toast.success('Reminder settings saved!'),
            onError: (e) => toast.error(e.message),
          });
        }}
        isPending={updateSettings.isPending}
        isPro={isPro ?? false}
      />

        </AccordionContent>
      </AccordionItem>

      <div id="settings-privacy" />
      <AccordionItem value="support" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><LifeBuoy className="h-4 w-4 text-primary" /> Help, privacy & legal</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Guide, support, terms and privacy</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">
        <div className="premium-card p-4 space-y-1"><p className="text-sm font-black">Your money stays private</p><p className="text-xs text-muted-foreground leading-relaxed">Pay, expenses and net are not shared with a company, dispatcher, assistant or Telegram group unless you grant that access. You can export or delete your data in Your data below.</p></div>
        <SupportDoor />

      {/* Support */}
      <div className="premium-card p-4 space-y-3">
          <p className="text-label">Feedback and guides</p>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => { setFeedbackCategory('suggestion'); setShowFeedbackModal(true); }}>
            <MessageSquare className="h-4 w-4 text-primary" /> Send Feedback
          </Button>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => { setFeedbackCategory('bug'); setShowFeedbackModal(true); }}>
            <Bug className="h-4 w-4 text-destructive" /> Report a Bug
          </Button>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => navigate('/faq')}>
            <HelpCircle className="h-4 w-4 text-warning" /> FAQ
          </Button>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => navigate('/how-to-use-haultrackerpro')}>
            <BookOpen className="h-4 w-4 text-primary" /> User Guide
          </Button>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => navigate('/docs')}>
            <LifeBuoy className="h-4 w-4 text-primary" /> Help Center
          </Button>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 justify-start" onClick={() => navigate('/updates')}>
            <Sparkles className="h-4 w-4 text-primary" /> What's New
          </Button>

          <AdminDashboardLink />
        </div>

      {/* Legal */}
      <div className="premium-card p-4 space-y-3">
          <p className="text-label">Legal</p>
          <Button variant="ghost" className="w-full h-11 rounded-xl font-semibold gap-2 justify-between text-sm" onClick={() => navigate('/terms')}>
            <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> Terms of Service</span>
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/50" />
          </Button>
          <Button variant="ghost" className="w-full h-11 rounded-xl font-semibold gap-2 justify-between text-sm" onClick={() => navigate('/privacy')}>
            <span className="flex items-center gap-2"><Shield className="h-4 w-4" /> Privacy Policy</span>
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/50" />
          </Button>
          <Button variant="ghost" className="w-full h-11 rounded-xl font-semibold gap-2 justify-between text-sm" onClick={() => navigate('/legal')}>
            <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> Legal Center</span>
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/50" />
          </Button>

          <p className="text-[10px] text-muted-foreground/50 pt-1">
            HaulTrackerPro provides tracking tools only. Always verify financial and tax information with qualified professionals.
          </p>
        </div>

        </AccordionContent>
      </AccordionItem>

      <div id="settings-connections" />
      <AccordionItem value="assistants" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><Users className="h-4 w-4 text-primary" /> Telegram & assistants</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Only people and tools you approve</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">
        <TelegramConnectionSection />



          <div className="premium-card p-4">
            <AssistantsPanel />
          </div>
          <div className="premium-card p-4 mt-3 space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Assistant activity log</h3>
              <p className="text-xs text-muted-foreground">
                Every action your assistants take on your account is recorded here.
              </p>
            </div>
            <DriverAssistantActivityLog />
          </div>
        </AccordionContent>
      </AccordionItem>

      <div id="settings-notifications" />
      <AccordionItem value="notifications" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><Bell className="h-4 w-4 text-primary" /> Notifications</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Choose what reaches you</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">

      {/* Email Preferences */}
      <div className="premium-card p-4 space-y-3">
          <p className="text-label flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5" /> Email Preferences
          </p>
          <div className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-muted/30 p-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <BellOff className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-sm font-semibold">Lifecycle reminder emails</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                Occasional helper emails in your first days if you haven't logged a load yet. Account-critical emails like password resets and receipts are always sent.
              </p>
            </div>
            <Switch
              checked={lifecycleEmailsOptIn}
              disabled={savingEmailPref || isLoading}
              onCheckedChange={(checked) => {
                const next = checked;
                setLifecycleEmailsOptIn(next);
                setSavingEmailPref(true);
                updateSettings.mutate(
                  { lifecycle_emails_opt_in: next } as any,
                  {
                    onSuccess: () => {
                      toast.success(next ? 'Lifecycle emails turned on' : 'Lifecycle emails turned off');
                      setSavingEmailPref(false);
                    },
                    onError: (e) => {
                      setLifecycleEmailsOptIn(!next);
                      toast.error(e.message || 'Failed to update preference');
                      setSavingEmailPref(false);
                    },
                  },
                );
              }}
            />
          </div>
          <p className="text-[10px] text-muted-foreground/60">
            You can change this anytime. Unsubscribe links in our emails will also flip this off.
          </p>
        </div>

      <NotificationPreferencesPanel />

        </AccordionContent>
      </AccordionItem>

<div id="settings-billing" />
      <AccordionItem value="billing" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><CreditCard className="h-4 w-4 text-primary" /> Plan & billing</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Free or Pro, invoices and referral</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">
      {grantClaimable && !isAdmin && <DriverProGrantCard />}
      {/* Billing */}
      <div className="premium-card p-4 space-y-3">
          <p className="text-label flex items-center gap-1.5">
            <CreditCard className="h-3.5 w-3.5" /> Plan & billing
          </p>
          {isAdmin ? (
            <p className="text-xs text-muted-foreground">Pro access granted via admin role. No billing required.</p>
          ) : grantActive && driverProGrant?.ends_at ? (
            <>
              <p className="text-xs text-muted-foreground">
                Your free Driver Pro month is active until{' '}
                {format(parseISO(driverProGrant.ends_at), 'PPP')}. No card is on
                file for this month, nothing renews, and nothing will be
                charged. After that date you return to the Free plan and your
                data stays, unless you choose to subscribe.
              </p>
              <Button
                variant="outline"
                className="w-full h-11 rounded-xl font-bold gap-2"
                onClick={() => navigate('/pricing')}
              >
                <Crown className="h-4 w-4" /> See Driver Pro pricing
              </Button>
            </>
          ) : isPro ? (
            <>
              <p className="text-xs text-muted-foreground">Manage your subscription, update payment method, or view invoices.</p>
              {subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd && (
                <div className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-warning shrink-0 mt-0.5" />
                  <p className="text-xs text-warning">
                    Your Pro access remains active until {format(parseISO(subscription.currentPeriodEnd), 'PPP')}.
                  </p>
                </div>
              )}
              {!subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd && (
                <p className="text-[10px] text-muted-foreground">
                  Renews: {format(parseISO(subscription.currentPeriodEnd), 'PPP')}
                </p>
              )}
              <Button
                variant="outline"
                className="w-full h-11 rounded-xl font-bold gap-2"
                disabled={portalLoading}
                onClick={async () => {
                  setPortalLoading(true);
                  try {
                    const { data, error } = await supabase.functions.invoke('customer-portal');
                    if (error) throw error;
                    if (data?.url) {
                      window.location.href = data.url;
                    } else {
                      throw new Error('No portal URL returned');
                    }
                  } catch (err: any) {
                    toast.error(err.message || 'Could not open billing portal');
                    setPortalLoading(false);
                  }
                }}
              >
                <CreditCard className="h-4 w-4" />
                {portalLoading ? 'Opening billing portal…' : 'Manage Subscription'}
              </Button>
            </>
          ) : !subscription.isLoading ? (
            <>
              <p className="text-xs text-muted-foreground">You're on the Free plan. Upgrade to unlock all Pro features.</p>
              <Button className="w-full h-11 rounded-xl font-bold gap-2" onClick={() => navigate('/pricing')}>
                <Crown className="h-4 w-4" /> Upgrade to Pro
              </Button>
            </>
          ) : null}
        </div>

      <PlatformReferralPanel />

      {/* Pro features list: free drivers only. Pro and admin already have
          it, so no upgrade card for them. The one free upgrade button sits in the Plan & billing card above. */}
      {!isPro && !isAdmin && !subscription.isLoading && !isAdminLoading && (
      <div className="premium-card overflow-hidden">
        <div className="bg-gradient-to-r from-primary/10 to-primary/5 px-4 py-3 border-b border-border/40">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-primary" />
            <p className="text-label text-primary">Pro Plan Features</p>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">
            Unlock smart insights for <span className="font-mono">$19.99</span>/month or <span className="font-mono">$179.88</span>/year.
          </p>
        </div>
        <div className="p-4 space-y-2">
          {proFeatures.map((f, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl bg-secondary/40 ring-1 ring-border/40 px-3 py-2.5">
              <div className="rounded-lg bg-primary/10 ring-1 ring-primary/20 p-1.5 shrink-0 mt-0.5">
                <Lock className="h-3.5 w-3.5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">{f.label}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

        </AccordionContent>
      </AccordionItem>

      <div id="settings-data" />
      <AccordionItem value="data" className="border-none">
        <AccordionTrigger className="relative min-h-[56px] px-4 pt-3 pb-6 rounded-xl bg-card hover:no-underline data-[state=open]:rounded-b-none border border-border/60">
          <span className="flex items-center gap-2 text-sm font-bold"><Database className="h-4 w-4 text-primary" /> Your data</span><span className="absolute left-10 bottom-1.5 text-[11px] font-normal text-muted-foreground">Import, export or delete</span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-3 space-y-3">

      {/* CSV Import */}
      <CSVImport isPro={isPro ?? false} />

      {/* Data Management */}
      <div className="premium-card p-4 space-y-3">
          <p className="text-label">Your data</p>
          <p className="text-xs text-muted-foreground">Your data is yours. Export it free on every plan, any time, with no lock-in. The file includes loads, expenses, settlements, saved parking spots, saved opportunities, applications, referrals and document records, read in full with no silent row cap. Keep the file as your backup.</p>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2" onClick={handleExportData} disabled={exporting}>
            <Download className="h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export All My Data'}
          </Button>
          <Button variant="outline" className="w-full h-11 rounded-xl font-bold gap-2 text-destructive border-destructive/30 hover:bg-destructive/5" onClick={() => setShowDeleteModal(true)}>
            <Trash2 className="h-4 w-4" />
            Delete Account
          </Button>
        </div>

        </AccordionContent>
      </AccordionItem>

      </Accordion>

      {/* Modals */}
      <DeleteAccountModal open={showDeleteModal} onOpenChange={setShowDeleteModal} />
      <SendFeedbackModal open={showFeedbackModal} onOpenChange={setShowFeedbackModal} initialCategory={feedbackCategory} source={{ role: 'driver' }} />
    </div>
  );
}
