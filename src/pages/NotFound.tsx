import SEOHead from '@/components/SEOHead';
import { useNavigate } from 'react-router-dom';

const NotFound = () => {
  const navigate = useNavigate();


  return (
    <div className="dark flex min-h-dvh items-center justify-center bg-background px-4">
      <SEOHead title="Page Not Found | HaulTrackerPro" description="Page not found." path="/404" noindex />
      <div className="text-center max-w-md">
        <p className="text-xs uppercase tracking-widest text-primary font-semibold mb-3">Error 404</p>
        <h1 className="mb-4 text-5xl font-black tracking-tight text-foreground">Page not found</h1>
        <p className="mb-6 text-base text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary/90 transition-colors"
          >
            Go Back
          </button>
          <a
            href="/dashboard"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            Dashboard
          </a>
          <a
            href="/conversations?workspace=recruiter"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            Recruiter Conversations
          </a>
          <a
            href="/find-work"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            Find Work
          </a>
          <a
            href="/auth?mode=login"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            Sign In
          </a>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
