import { Mail, HelpCircle, Scale, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import SEOHead from '@/components/SEOHead';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export default function Contact() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen" style={{ background: 'hsl(220, 20%, 8%)' }}>
      <SEOHead
        title="Contact HaulTrackerPro | Support and Questions"
        description="Contact HaulTrackerPro support, browse the Help Center, or read the Legal Center policies."
        path="/contact"
      />
      <MarketingHeader />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-20 space-y-10">
        <section className="space-y-4">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Contact <span style={{ color: 'hsl(25, 95%, 53%)' }}>HaulTrackerPro</span>
          </h1>
          <p className="text-base max-w-2xl leading-relaxed" style={{ color: 'hsl(220, 10%, 60%)' }}>
            Questions about your account, billing, recruiter postings, or assistant access? There is one support door: email support@haultrackerpro.com. Include the email on your account and what you tapped, so support can find the record. No response-time promise is made on this page.
          </p>
        </section>
        <section className="grid sm:grid-cols-3 gap-4">
          <div className="p-6 rounded-2xl border space-y-3" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
            <Mail className="h-6 w-6" style={{ color: 'hsl(25, 95%, 53%)' }} />
            <h2 className="text-base font-bold" style={{ color: 'hsl(0, 0%, 100%)' }}>Email support (one door)</h2>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(220, 10%, 55%)' }}>
              <a href="mailto:support@haultrackerpro.com" className="font-semibold hover:underline" style={{ color: 'hsl(25, 95%, 60%)' }}>
                support@haultrackerpro.com
              </a>
            </p>
          </div>
          <div className="p-6 rounded-2xl border space-y-3" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
            <HelpCircle className="h-6 w-6" style={{ color: 'hsl(25, 95%, 53%)' }} />
            <h2 className="text-base font-bold" style={{ color: 'hsl(0, 0%, 100%)' }}>Help Center</h2>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(220, 10%, 55%)' }}>Guides for drivers, recruiters, assistants, and agencies.</p>
            <Button onClick={() => navigate('/docs')} variant="outline" className="rounded-xl font-bold gap-2" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              Open Help Center <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="p-6 rounded-2xl border space-y-3" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
            <Scale className="h-6 w-6" style={{ color: 'hsl(25, 95%, 53%)' }} />
            <h2 className="text-base font-bold" style={{ color: 'hsl(0, 0%, 100%)' }}>Legal Center</h2>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(220, 10%, 55%)' }}>Terms of Service, Privacy Policy, and policy status.</p>
            <Button onClick={() => navigate('/legal')} variant="outline" className="rounded-xl font-bold gap-2" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              Open Legal Center <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </section>
        <p className="text-sm" style={{ color: 'hsl(220, 10%, 50%)' }}>
          Signed in already? In-app help and settings are available from your dashboard.{" "}
          <a href="/status" className="font-semibold hover:underline" style={{ color: 'hsl(25, 95%, 60%)' }}>Check the status page</a>{" "}
          for live browser checks. It is not an uptime monitor.
        </p>
      </main>
      <MarketingFooter />
    </div>
  );
}
