import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import SafeMarkdown from '@/components/resources/SafeMarkdown';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { MARKETING } from '@/lib/marketingTokens';

interface PublishedArticle {
  id: string;
  slug: string;
  title: string;
  seo_title: string;
  meta_description: string;
  excerpt: string | null;
  content: string;
  topic_cluster: string;
  author_name: string | null;
  published_at: string | null;
  updated_at: string;
}

export default function ResourceArticleDynamic() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [article, setArticle] = useState<PublishedArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) { setNotFound(true); setLoading(false); return; }
    let cancelled = false;
    (async () => {
      // Phase 26: public RPC excludes ai_generation_prompt and internal fields.
      const { data, error } = await (supabase as any).rpc(
        'get_public_resource_article',
        { _slug: slug },
      );
      if (cancelled) return;
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) { setNotFound(true); }
      else setArticle(row as PublishedArticle);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) {
    return <div className="flex min-h-dvh items-center justify-center text-white/70" style={{ background: MARKETING.bg }}>Loading…</div>;
  }

  if (notFound || !article) {
    return (
      <div className="min-h-dvh text-white" style={{ background: MARKETING.bg }}>
        <SEOHead title="Resource not found | HaulTrackerPro" description="This trucking resource is not available." path={`/resources/${slug ?? ''}`} noindex />
        <main className="px-4 py-12 max-w-2xl mx-auto text-center space-y-4">
          <h1 className="text-2xl font-black font-heading">Resource not found</h1>
          <p className="text-white/70">This article may have been moved or is not yet published.</p>
          <Button onClick={() => navigate('/resources')}>Back to Resources</Button>
        </main>
      </div>
    );
  }

  const path = `/resources/${article.slug}`;
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.seo_title || article.title,
    description: article.meta_description,
    datePublished: article.published_at,
    dateModified: article.updated_at,
    author: { '@type': article.author_name ? 'Person' : 'Organization', name: article.author_name || 'HaulTrackerPro' },
    publisher: { '@type': 'Organization', name: 'HaulTrackerPro' },
  };

  return (
    <div className="min-h-dvh text-white" style={{ background: MARKETING.bg }}>
      <SEOHead
        title={article.seo_title || article.title}
        description={article.meta_description}
        path={path}
        jsonLd={[
          articleSchema,
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Resources', path: '/resources' },
            { name: article.title, path },
          ]),
        ]}
      />
      <MarketingHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        {article.excerpt && <p className="text-lg text-white/70 leading-relaxed">{article.excerpt}</p>}
        <article className="max-w-none">
          <SafeMarkdown content={article.content} />
        </article>
        <div className="border-t border-white/10 pt-4 text-xs text-white/70">
          Educational content only. HaulTrackerPro is not a CPA, attorney, or financial advisor. Consult a qualified professional for tax, legal, or financial decisions.
        </div>
        <div className="text-center">
          <Link to="/resources" className="text-sm text-orange-400 hover:underline">← Back to all resources</Link>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
