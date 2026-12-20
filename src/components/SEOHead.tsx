import { forwardRef } from 'react';
import { Helmet } from 'react-helmet-async';

const BASE_URL = 'https://haultrackerpro.com';
const DEFAULT_IMAGE = `${BASE_URL}/og-image.png`;

interface SEOHeadProps {
  title: string;
  description: string;
  path: string;
  image?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

const SEOHead = forwardRef<HTMLDivElement, SEOHeadProps>(function SEOHead(
  { title, description, path, image = DEFAULT_IMAGE, noindex = false, jsonLd },
  _ref,
) {
  // Canonical public URLs use the trailing-slash route file the host
  // serves; the non-slash form fetched the SPA shell on production.
  const canonicalPath = path === '/' ? '/' : `${path.replace(/\/+$/, '')}/`;
  const canonicalUrl = `${BASE_URL}${canonicalPath}`;

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonicalUrl} />

      <meta name="robots" content={noindex ? "noindex, nofollow" : "index, follow"} />

      {/* Open Graph */}
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={image} />
        {image === DEFAULT_IMAGE && (
          <>
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta property="og:image:alt" content="HaulTrackerPro truck logo with the words Trucking Work, Recruiting and Business Tools" />
          </>
        )}
      <meta property="og:type" content="website" />
        <meta property="og:site_name" content="HaulTrackerPro" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />
        {image === DEFAULT_IMAGE && (
          <meta name="twitter:image:alt" content="HaulTrackerPro truck logo with the words Trucking Work, Recruiting and Business Tools" />
        )}

      {jsonLd && (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).map((obj, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(obj)}
        </script>
      ))}
    </Helmet>
  );
});

export default SEOHead;
