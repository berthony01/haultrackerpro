import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Suspense, useEffect, useRef } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { trackPageView } from '@/lib/analytics';
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { useAdmin } from "@/hooks/useAdmin";
import { useRoleIntentReconciler } from "@/hooks/useRoleIntentReconciler";
import { ActingContextProvider } from "@/hooks/useActingContext";
import { WorkConversationDraftProvider } from "@/components/home/WorkConversationDraftProvider";
import { AiAssistantProvider } from "@/hooks/useAiAssistant";
import { ActingAsBanner } from "@/components/assistants/ActingAsBanner";
import { PendingDelegationBanner } from "@/components/agency/PendingDelegationBanner";
import { OwnerQaModeBanner } from "@/components/admin/OwnerQaModeBanner";
import { HaulTrackerAssistantLauncher } from "@/components/assistant/HaulTrackerAssistantLauncher";
import { isMiniAppLocation } from '@/lib/telegramMiniApp';

import { ErrorBoundary } from "./components/ErrorBoundary";
import { BrandedLoading } from "./components/layout/BrandedLoading";

// Critical path — eagerly loaded
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";

// Rescue for tabs already bounced to /app by the old Cloudflare Pages
// _redirects rewrite (Dec 18 2026): /app?page=recruiter-access carries
// the dashboard page param, so send it back to the real dashboard URL
// instead of Page Not Found.
function AppShellRescue() {
  const location = useLocation();
  return <Navigate to={`/dashboard${location.search}`} replace />;
}

// Everything else — lazy loaded
const Conversations = lazyWithRetry(() => import("./pages/Conversations"), "Conversations");
const TelegramMiniApp = lazyWithRetry(() => import('./pages/TelegramMiniApp'), 'TelegramMiniApp');
const TelegramGoogleReturn = lazyWithRetry(() => import('./pages/TelegramGoogleReturn'), 'TelegramGoogleReturn');
const AiAssistant = lazyWithRetry(() => import("./pages/AiAssistant"), "AiAssistant");
const Index = lazyWithRetry(() => import("./pages/Index"), "Index");
const Terms = lazyWithRetry(() => import("./pages/Terms"), 'Terms');
const Privacy = lazyWithRetry(() => import("./pages/Privacy"), 'Privacy');
const FAQ = lazyWithRetry(() => import("./pages/FAQ"), 'FAQ');
const Features = lazyWithRetry(() => import("./pages/Features"), 'Features');
const Pricing = lazyWithRetry(() => import("./pages/Pricing"), 'Pricing');
const Recruiters = lazyWithRetry(() => import("./pages/Recruiters"), 'Recruiters');
const Admin = lazyWithRetry(() => import("./pages/Admin"), 'Admin');
const ResetPassword = lazyWithRetry(() => import("./pages/ResetPassword"), 'ResetPassword');
const Install = lazyWithRetry(() => import("./pages/Install"), 'Install');
const OAuthConsent = lazyWithRetry(() => import("./pages/OAuthConsent"), 'OAuthConsent');
const NotFound = lazyWithRetry(() => import("./pages/NotFound"), 'NotFound');
const HowToUseHaulTrackerPro = lazyWithRetry(() => import("./pages/HowToUseHaulTrackerPro"), 'HowToUseHaulTrackerPro');
const Parking = lazyWithRetry(() => import("./pages/Parking"), 'Parking');
const FindWork = lazyWithRetry(() => import("./pages/FindWork"), 'FindWork');
const StarterKit = lazyWithRetry(() => import("./pages/StarterKit"), 'StarterKit');
const StarterKitThanks = lazyWithRetry(() => import("./pages/StarterKitThanks"), 'StarterKitThanks');
const Updates = lazyWithRetry(() => import("./pages/Updates"), 'Updates');
const RecruiterFAQ = lazyWithRetry(() => import("./pages/recruiter/RecruiterFAQ"), 'RecruiterFAQ');
const RecruiterFeatures = lazyWithRetry(() => import("./pages/recruiter/RecruiterFeatures"), 'RecruiterFeatures');
const RecruiterGuide = lazyWithRetry(() => import("./pages/recruiter/RecruiterGuide"), 'RecruiterGuide');
const RecruiterUpdates = lazyWithRetry(() => import("./pages/recruiter/RecruiterUpdates"), 'RecruiterUpdates');
const RecruiterEntryRoute = lazyWithRetry(() => import("./components/opportunities/recruiter/RecruiterEntryRoute"), 'RecruiterEntryRoute');
const RecruiterInviteAccept = lazyWithRetry(() => import("./pages/RecruiterInviteAccept"), 'RecruiterInviteAccept');
const About = lazyWithRetry(() => import("./pages/About"), 'About');
const Contact = lazyWithRetry(() => import("./pages/Contact"), 'Contact');
const Status = lazyWithRetry(() => import("./pages/Status"), 'Status');
const CompareVsSpreadsheets = lazyWithRetry(() => import("./pages/comparisons/HaulTrackerProVsSpreadsheets"), 'CompareVsSpreadsheets');
const CompareVsQuickBooks = lazyWithRetry(() => import("./pages/comparisons/HaulTrackerProVsQuickBooks"), 'CompareVsQuickBooks');
const BestProfitTracker = lazyWithRetry(() => import("./pages/comparisons/BestTruckDriverProfitTracker"), 'BestProfitTracker');
const ResourceArticlesAdmin = lazyWithRetry(() => import("./pages/admin/ResourceArticlesAdmin"), 'ResourceArticlesAdmin');
const ContentCalendarAdmin = lazyWithRetry(() => import("./pages/admin/ContentCalendarAdmin"), 'ContentCalendarAdmin');
const OwnerQaCenter = lazyWithRetry(() => import("./pages/OwnerQaCenter"), 'OwnerQaCenter');
const ResourceArticleDynamic = lazyWithRetry(() => import("./pages/resources/ResourceArticleDynamic"), 'ResourceArticleDynamic');
const AssistantDashboard = lazyWithRetry(() => import("./pages/AssistantDashboard"), 'AssistantDashboard');
const AssistantInviteAccept = lazyWithRetry(() => import("./pages/AssistantInviteAccept"), 'AssistantInviteAccept');
const AssistantLimitedSettings = lazyWithRetry(() => import("./pages/AssistantLimitedSettings"), 'AssistantLimitedSettings');
const AgencyDashboard = lazyWithRetry(() => import("./pages/AgencyDashboard"), 'AgencyDashboard');
const AgencyInviteAccept = lazyWithRetry(() => import("./pages/AgencyInviteAccept"), 'AgencyInviteAccept');
const AgencyRequestPublic = lazyWithRetry(() => import("./pages/AgencyRequestPublic"), 'AgencyRequestPublic');
const DriverDelegationApprovals = lazyWithRetry(() => import("./pages/DriverDelegationApprovals"), 'DriverDelegationApprovals');
const DriverAssistantControl = lazyWithRetry(() => import("./pages/DriverAssistantControl"), 'DriverAssistantControl');
const DispatchDashboard = lazyWithRetry(() => import("./pages/DispatchDashboard"), 'DispatchDashboard');
const DispatcherProofPublic = lazyWithRetry(() => import("./pages/DispatcherProofPublic"), 'DispatcherProofPublic');
const RecruiterProofPublic = lazyWithRetry(() => import("./pages/RecruiterProofPublic"), 'RecruiterProofPublic');
const DriverReportCardPublic = lazyWithRetry(() => import("./pages/DriverReportCardPublic"), 'DriverReportCardPublic');
const SafetyDashboard = lazyWithRetry(() => import("./pages/SafetyDashboard"), 'SafetyDashboard');
const PublicJob = lazyWithRetry(() => import("./pages/PublicJob"), 'PublicJob');
const DriverCompanyConnections = lazyWithRetry(() => import("./pages/DriverCompanyConnections"), 'DriverCompanyConnections');
const DriverWorkItems = lazyWithRetry(() => import("./pages/DriverWorkItems"), 'DriverWorkItems');
const AgencySlugRedirect = lazyWithRetry(() => import("./pages/AgencySlugRedirect"), 'AgencySlugRedirect');
const AssistantsAgencies = lazyWithRetry(() => import("./pages/AssistantsAgencies"), 'AssistantsAgencies');
const CapabilityLauncher = lazyWithRetry(() => import("./pages/CapabilityLauncher"), 'CapabilityLauncher');
const ProfessionalProfile = lazyWithRetry(() => import("./pages/ProfessionalProfile"), 'ProfessionalProfile');
const Docs = lazyWithRetry(() => import("./pages/Docs"), 'Docs');
const DocsArticle = lazyWithRetry(() => import("./pages/DocsArticle"), 'DocsArticle');
const LegalCenter = lazyWithRetry(() => import("./pages/LegalCenter"), 'LegalCenter');

// SEO content pages
const TruckDriverTaxDeductions = lazyWithRetry(() => import("./pages/TruckDriverTaxDeductions"), 'TruckDriverTaxDeductions');
const OwnerOperatorExpenseTracker = lazyWithRetry(() => import("./pages/OwnerOperatorExpenseTracker"), 'OwnerOperatorExpenseTracker');
const TruckerBookkeepingGuide = lazyWithRetry(() => import("./pages/TruckerBookkeepingGuide"), 'TruckerBookkeepingGuide');
const TruckDriverExpenses = lazyWithRetry(() => import("./pages/TruckDriverExpenses"), 'TruckDriverExpenses');
const TruckDriverPerDiem = lazyWithRetry(() => import("./pages/TruckDriverPerDiem"), 'TruckDriverPerDiem');
const OwnerOperatorSalary = lazyWithRetry(() => import("./pages/OwnerOperatorSalary"), 'OwnerOperatorSalary');
const TruckingCostPerMile = lazyWithRetry(() => import("./pages/TruckingCostPerMile"), 'TruckingCostPerMile');
const TruckingExpensesList = lazyWithRetry(() => import("./pages/TruckingExpensesList"), 'TruckingExpensesList');
const TruckingFinanceGuides = lazyWithRetry(() => import("./pages/TruckingFinanceGuides"), 'TruckingFinanceGuides');
const FuelCostPerMileTrucking = lazyWithRetry(() => import("./pages/FuelCostPerMileTrucking"), 'FuelCostPerMileTrucking');
const TruckingMaintenanceCostPerMile = lazyWithRetry(() => import("./pages/TruckingMaintenanceCostPerMile"), 'TruckingMaintenanceCostPerMile');
const TruckDriverFuelExpenses = lazyWithRetry(() => import("./pages/TruckDriverFuelExpenses"), 'TruckDriverFuelExpenses');
const TruckingExpenseCategories = lazyWithRetry(() => import("./pages/TruckingExpenseCategories"), 'TruckingExpenseCategories');
const OwnerOperatorTaxWriteOffs = lazyWithRetry(() => import("./pages/OwnerOperatorTaxWriteOffs"), 'OwnerOperatorTaxWriteOffs');
const TruckerFuelCostCalculator = lazyWithRetry(() => import("./pages/TruckerFuelCostCalculator"), 'TruckerFuelCostCalculator');
const OwnerOperatorOperatingCosts = lazyWithRetry(() => import("./pages/OwnerOperatorOperatingCosts"), 'OwnerOperatorOperatingCosts');
const TruckingCostPerMileCalculator = lazyWithRetry(() => import("./pages/TruckingCostPerMileCalculator"), 'TruckingCostPerMileCalculator');
const TruckingLoadProfitCalculator = lazyWithRetry(() => import("./pages/TruckingLoadProfitCalculator"), 'TruckingLoadProfitCalculator');

// Contract Protection SEO pillar pages
const TruckingContractReview = lazyWithRetry(() => import("./pages/TruckingContractReview"), 'TruckingContractReview');
const OwnerOperatorContractReview = lazyWithRetry(() => import("./pages/OwnerOperatorContractReview"), 'OwnerOperatorContractReview');
const LeasePurchaseContractRedFlags = lazyWithRetry(() => import("./pages/LeasePurchaseContractRedFlags"), 'LeasePurchaseContractRedFlags');
const TruckingEscrowAgreementReview = lazyWithRetry(() => import("./pages/TruckingEscrowAgreementReview"), 'TruckingEscrowAgreementReview');
const TenNinetyNineTruckDriverContractProtection = lazyWithRetry(() => import("./pages/TenNinetyNineTruckDriverContractProtection"), 'TenNinetyNineTruckDriverContractProtection');

// Resource hub + guides
const ResourcesHub = lazyWithRetry(() => import("./pages/resources/ResourcesHub"), 'ResourcesHub');
const ResProfitTracking = lazyWithRetry(() => import("./pages/resources/ProfitTrackingGuide"), 'ResProfitTracking');
const ResLoadProfit = lazyWithRetry(() => import("./pages/resources/LoadProfitCalculatorGuide"), 'ResLoadProfit');
const ResRealRpm = lazyWithRetry(() => import("./pages/resources/RealRpmGuide"), 'ResRealRpm');
const Res1099Expenses = lazyWithRetry(() => import("./pages/resources/ExpenseTrackingGuide1099"), 'Res1099Expenses');
const ResContractClarity = lazyWithRetry(() => import("./pages/resources/ContractClarityGuide"), 'ResContractClarity');
const ResParking = lazyWithRetry(() => import("./pages/resources/ParkingTrackerGuide"), 'ResParking');
const ResDriverReferral = lazyWithRetry(() => import("./pages/resources/DriverReferralGuide"), 'ResDriverReferral');
const ResRecruiterTools = lazyWithRetry(() => import("./pages/resources/RecruiterToolsGuide"), 'ResRecruiterTools');

// Gate D item 20: one documented default policy. Money screens should not
// refetch on every focus or flash stale then fresh numbers on mobile data.
// Hooks that need fresher data override staleTime per query.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, gcTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
});

function PageFallback() {
  return <BrandedLoading />;
}

import { resolvePostAuthDestination, buildAuthUrl } from '@/lib/authNavigation';

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageFallback />;
  if (user) return <Navigate to={resolvePostAuthDestination(location.search)} replace />;
  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageFallback />;
  if (!user) {
    const nextPath = `${location.pathname}${location.search}`;
    return <Navigate to={buildAuthUrl(nextPath)} replace />;
  }
  return <>{children}</>;
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageFallback />;
  if (user) return <Navigate to={resolvePostAuthDestination(location.search)} replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { isAdmin, isLoading } = useAdmin();
  if (loading || isLoading) return <PageFallback />;
  if (!user || !isAdmin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function PageViewTracker() {
  const location = useLocation();
  useEffect(() => {
    if (isMiniAppLocation(location.pathname, location.search)) return;
    trackPageView(location.pathname + location.search);
  }, [location]);
  return null;
}

function GlobalAssistantLauncher() {
  const location = useLocation();
  return isMiniAppLocation(location.pathname, location.search) ? null : <HaulTrackerAssistantLauncher />;
}

function AuthCacheGuard() {
  const { user, loading } = useAuth();
  const previousUserId = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (loading) return;
    const nextUserId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== nextUserId) queryClient.clear();
    previousUserId.current = nextUserId;
  }, [loading, user?.id]);
  return null;
}

function RoleIntentReconcilerMount() {
  // Lives inside AuthProvider + QueryClientProvider so it can read auth state
  // and invalidate the user-role queries after upserting intended_role.
  useRoleIntentReconciler();
  return null;
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <ActingContextProvider>
            <WorkConversationDraftProvider>
            <AiAssistantProvider>
            <PageViewTracker />
            <AuthCacheGuard />
            <RoleIntentReconcilerMount />
            <OwnerQaModeBanner />
            <ActingAsBanner />
            <PendingDelegationBanner />

            <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:min-h-[44px] focus:rounded-xl focus:bg-primary focus:px-5 focus:py-3 focus:font-bold focus:text-primary-foreground">Skip to main content</a>
            <div id="main-content" tabIndex={-1}>
            <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<PublicRoute><Landing /></PublicRoute>} />
              <Route path="/conversations" element={<ProtectedRoute><Conversations /></ProtectedRoute>} />
              <Route path="/conversations/*" element={<ProtectedRoute><Conversations /></ProtectedRoute>} />
              <Route path="/conversation" element={<Navigate to="/conversations?workspace=recruiter" replace />} />
              <Route path="/dashboard" element={<ProtectedRoute><Index /></ProtectedRoute>} />
              <Route path="/app" element={<AppShellRescue />} />
              <Route path="/landing" element={<Navigate to="/" replace />} />
              {/* Legacy/preview aliases — keep deep links and stale preview URLs working */}
              <Route path="/index" element={<Navigate to="/" replace />} />
              <Route path="/index.html" element={<Navigate to="/" replace />} />
              <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />
              <Route path="/telegram" element={<TelegramMiniApp />} />
              <Route path="/telegram-google" element={<TelegramGoogleReturn />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/docs" element={<Docs />} />
              <Route path="/docs/:articleSlug" element={<DocsArticle />} />
              <Route path="/legal" element={<LegalCenter />} />
              <Route path="/faq" element={<FAQ />} />
              <Route path="/features" element={<Features />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/recruiters" element={<Recruiters />} />
              <Route path="/about" element={<About />} />
              <Route path="/assistants-agencies" element={<AssistantsAgencies />} />
              <Route path="/assistants" element={<Navigate to="/assistants-agencies" replace />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/status" element={<Status />} />
              <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/install" element={<Install />} />
              <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
              <Route path="/truck-driver-tax-deductions" element={<TruckDriverTaxDeductions />} />
              <Route path="/owner-operator-expense-tracker" element={<OwnerOperatorExpenseTracker />} />
              <Route path="/calculator" element={<Navigate to="/trucking-load-profit-calculator" replace />} />
              <Route path="/trucking-profit-calculator" element={<Navigate to="/trucking-load-profit-calculator" replace />} />
              <Route path="/trucker-bookkeeping-guide" element={<TruckerBookkeepingGuide />} />
              <Route path="/truck-driver-expenses" element={<TruckDriverExpenses />} />
              <Route path="/truck-driver-per-diem" element={<TruckDriverPerDiem />} />
              <Route path="/owner-operator-salary" element={<OwnerOperatorSalary />} />
              <Route path="/trucking-cost-per-mile" element={<TruckingCostPerMile />} />
              <Route path="/trucking-expenses-list" element={<TruckingExpensesList />} />
              <Route path="/owner-operator-expenses-list" element={<Navigate to="/trucking-expenses-list" replace />} />
              <Route path="/trucking-finance-guides" element={<TruckingFinanceGuides />} />
              <Route path="/fuel-cost-per-mile-trucking" element={<FuelCostPerMileTrucking />} />
              <Route path="/trucking-maintenance-cost-per-mile" element={<TruckingMaintenanceCostPerMile />} />
              <Route path="/truck-driver-fuel-expenses" element={<TruckDriverFuelExpenses />} />
              <Route path="/trucking-expense-categories" element={<TruckingExpenseCategories />} />
              <Route path="/owner-operator-tax-write-offs" element={<OwnerOperatorTaxWriteOffs />} />
              <Route path="/trucker-fuel-cost-calculator" element={<TruckerFuelCostCalculator />} />
              <Route path="/trucking-mileage-expense-guide" element={<Navigate to="/trucking-cost-per-mile" replace />} />
              <Route path="/trucker-cost-per-mile-breakdown" element={<Navigate to="/trucking-cost-per-mile" replace />} />
              <Route path="/owner-operator-operating-costs" element={<OwnerOperatorOperatingCosts />} />
              <Route path="/truck-driver-operating-expenses" element={<Navigate to="/owner-operator-operating-costs" replace />} />
              <Route path="/trucking-cost-per-mile-calculator" element={<TruckingCostPerMileCalculator />} />
              <Route path="/trucking-load-profit-calculator" element={<TruckingLoadProfitCalculator />} />
              <Route path="/tools/load-profit-calculator" element={<Navigate to="/trucking-load-profit-calculator" replace />} />
              <Route path="/tools/fuel-cost-per-mile" element={<Navigate to="/trucker-fuel-cost-calculator" replace />} />
              <Route path="/trucking-contract-review" element={<TruckingContractReview />} />
              <Route path="/owner-operator-contract-review" element={<OwnerOperatorContractReview />} />
              <Route path="/lease-purchase-contract-red-flags" element={<LeasePurchaseContractRedFlags />} />
              <Route path="/trucking-escrow-agreement-review" element={<TruckingEscrowAgreementReview />} />
              <Route path="/1099-truck-driver-contract-protection" element={<TenNinetyNineTruckDriverContractProtection />} />
              <Route path="/ai-contract-review-for-truckers" element={<Navigate to="/trucking-contract-review" replace />} />
              <Route path="/how-to-use-haultrackerpro" element={<HowToUseHaulTrackerPro />} />
              <Route path="/parking" element={<ProtectedRoute><Parking /></ProtectedRoute>} />
              {/* Public signed-out (Dec 21, 2026, Bert): browse active jobs and open job pages without an account; apply/message/tracked referral prompt a free account inside FindWork. */}
              <Route path="/find-work" element={<FindWork />} />
              <Route path="/jobs/:id" element={<PublicJob />} />
              <Route path="/starter-kit" element={<StarterKit />} />
              <Route path="/starter-kit/thanks" element={<StarterKitThanks />} />
              <Route path="/updates" element={<ProtectedRoute><Updates /></ProtectedRoute>} />
              <Route path="/recruiter/faq" element={<RecruiterFAQ />} />
              <Route path="/recruiter/features" element={<RecruiterFeatures />} />
              <Route path="/recruiter/guide" element={<RecruiterGuide />} />
              <Route path="/recruiter/updates" element={<RecruiterUpdates />} />
              <Route path="/resources" element={<ResourcesHub />} />
              <Route path="/resources/truck-driver-profit-tracking" element={<ResProfitTracking />} />
              <Route path="/resources/load-profit-calculator" element={<ResLoadProfit />} />
              <Route path="/resources/real-rpm-trucking" element={<ResRealRpm />} />
              <Route path="/resources/1099-truck-driver-expenses" element={<Res1099Expenses />} />
              <Route path="/resources/trucking-contract-clarity" element={<ResContractClarity />} />
              <Route path="/resources/truck-parking-tracker" element={<ResParking />} />
              <Route path="/resources/driver-referral-tracking" element={<ResDriverReferral />} />
              <Route path="/resources/trucking-recruiter-tools" element={<ResRecruiterTools />} />
              <Route path="/haultrackerpro-vs-spreadsheets" element={<CompareVsSpreadsheets />} />
              <Route path="/haultrackerpro-vs-quickbooks" element={<CompareVsQuickBooks />} />
              <Route path="/best-truck-driver-profit-tracker" element={<BestProfitTracker />} />
              <Route path="/admin/resource-articles" element={<AdminRoute><ResourceArticlesAdmin /></AdminRoute>} />
              <Route path="/admin/content-calendar" element={<AdminRoute><ContentCalendarAdmin /></AdminRoute>} />
              {/* TG-2E3-O12: owner-only QA control center. Page itself enforces super_admin. */}
              <Route path="/owner-qa" element={<AdminRoute><OwnerQaCenter /></AdminRoute>} />
              {/* Dynamic published-article fallback. Registered AFTER all static /resources/* routes
                  so existing static guides always win. Published articles only — drafts are blocked by RLS. */}
              <Route path="/resources/:slug" element={<ResourceArticleDynamic />} />
              <Route path="/start" element={<ProtectedRoute><CapabilityLauncher /></ProtectedRoute>} />
              {/* First-class recruiter hub URL. Forwards into the existing
                  recruiter access surface inside the dashboard shell so the
                  hub stays a single source of truth. */}
              <Route path="/recruiter" element={<ProtectedRoute><RecruiterEntryRoute /></ProtectedRoute>} />
              <Route path="/recruiter/manage" element={<ProtectedRoute><Navigate to="/dashboard?page=recruiter-access:manager" replace /></ProtectedRoute>} />
              <Route path="/recruiter/applications" element={<ProtectedRoute><Navigate to="/dashboard?page=recruiter-access:applications" replace /></ProtectedRoute>} />
              <Route path="/recruiter/reports" element={<ProtectedRoute><Navigate to="/dashboard?page=recruiter-access:reports" replace /></ProtectedRoute>} />
              <Route path="/recruiter/onboarding" element={<ProtectedRoute><Navigate to="/dashboard?page=recruiter-access:onboarding" replace /></ProtectedRoute>} />
              <Route path="/recruiter/invite/:token" element={<RecruiterInviteAccept />} />
              <Route path="/professional-profile" element={<ProtectedRoute><ProfessionalProfile /></ProtectedRoute>} />
              <Route path="/assistant" element={<ProtectedRoute><AssistantDashboard /></ProtectedRoute>} />
              <Route path="/ai-assistant" element={<ProtectedRoute><AiAssistant /></ProtectedRoute>} />
              <Route path="/assistant/invite/:token" element={<AssistantInviteAccept />} />
              <Route path="/assistant/settings" element={<ProtectedRoute><AssistantLimitedSettings /></ProtectedRoute>} />
              <Route path="/agency" element={<ProtectedRoute><AgencyDashboard /></ProtectedRoute>} />
              <Route path="/agency/invite/:token" element={<AgencyInviteAccept />} />
              <Route path="/agency/request/:agencyId" element={<AgencyRequestPublic />} />
              <Route path="/driver/agency-approvals" element={<ProtectedRoute><DriverDelegationApprovals /></ProtectedRoute>} />
              <Route path="/driver/assistant-control" element={<ProtectedRoute><DriverAssistantControl /></ProtectedRoute>} />
              <Route path="/dispatch" element={<ProtectedRoute><DispatchDashboard /></ProtectedRoute>} />
              <Route path="/proof/dispatcher/:slug" element={<DispatcherProofPublic />} />
              <Route path="/proof/dispatcher" element={<DispatcherProofPublic />} />
              <Route path="/proof/recruiter/:slug" element={<RecruiterProofPublic />} />
              <Route path="/proof/recruiter" element={<RecruiterProofPublic />} />
              <Route path="/proof/driver/:slug" element={<DriverReportCardPublic />} />
              <Route path="/proof/driver" element={<DriverReportCardPublic />} />
              <Route path="/safety" element={<ProtectedRoute><SafetyDashboard /></ProtectedRoute>} />
              <Route path="/driver/company-connections" element={<ProtectedRoute><DriverCompanyConnections /></ProtectedRoute>} />
              <Route path="/driver/work-items" element={<ProtectedRoute><DriverWorkItems /></ProtectedRoute>} />
              <Route path="/driver/work-items/:id" element={<ProtectedRoute><DriverWorkItems /></ProtectedRoute>} />
              <Route path="/a/:slug" element={<AgencySlugRedirect />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
            </div>
            <GlobalAssistantLauncher />
            </AiAssistantProvider>
            </WorkConversationDraftProvider>
            </ActingContextProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
