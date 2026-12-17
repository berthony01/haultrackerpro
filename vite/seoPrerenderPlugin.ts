// Build-time static SEO metadata prerender (Phase 1).
// Writes route-specific metadata into the INITIAL html for the 58 public
// routes in ./seoPublicRoutes, before any JavaScript runs. Not a framework
// migration: SPA boot script and /assets URLs are left as Vite produced
// them, so React mounts normally and SEOHead keeps managing tags.
// dev/preview: transformIndexHtml per route. Build: dist/index.html plus
// dist/<route>/index.html for every other manifest route.
// Private prefixes get robots noindex,nofollow. Node stdlib only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { SEO_BASE_URL, SEO_PUBLIC_ROUTES, type SeoPublicRoute } from "./seoPublicRoutes";

export const SEO_SITE_NAME = "HaulTrackerPro";
export const SEO_OG_IMAGE = `${SEO_BASE_URL}/og-image.png`;

// Mirrors the private Disallow prefixes in public/robots.txt.
export const SEO_PRIVATE_PREFIXES = [
  "/dashboard", "/auth", "/admin", "/reset-password", "/install",
  "/parking", "/updates", "/driver", "/agency", "/a/",
  "/starter-kit/thanks",
] as const;

export function normalizeSeoPath(raw: string): string {
  let p = (raw || "/").split("?")[0].split("#")[0];
  try { p = decodeURIComponent(p); } catch { /* keep raw */ }
  if (!p.startsWith("/")) p = `/${p}`;
  if (p === "/index.html") return "/";
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

export function findSeoRoute(raw: string): SeoPublicRoute | undefined {
  const p = normalizeSeoPath(raw);
  return SEO_PUBLIC_ROUTES.find((r) => r.path === p);
}

export function isPrivateSeoPath(raw: string): boolean {
  const p = normalizeSeoPath(raw);
  return SEO_PRIVATE_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? p.startsWith(prefix) : p === prefix || p.startsWith(`${prefix}/`));
}

export function seoRouteOutputFile(routePath: string): string {
  const p = normalizeSeoPath(routePath);
  return p === "/" ? "index.html" : path.posix.join(p.slice(1), "index.html");
}

const esc = (s: string): string => s
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

function setMeta(html: string, attr: string, key: string, content: string): string {
  const tag = `<meta ${attr}="${key}" content="${esc(content)}" data-rh="true" />`;
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*>`, "i");
  return re.test(html) ? html.replace(re, tag) : html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function noscriptFor(route: SeoPublicRoute): string {
  return `<noscript><main><h1>${esc(route.title)}</h1><p>${esc(route.description)}</p>` +
    `<nav><a href="/">HaulTrackerPro home</a> <a href="/features">Features</a> ` +
    `<a href="/pricing">Pricing</a> <a href="/resources">Resources</a></nav></main></noscript>`;
}

export function applySeoRoute(html: string, route: SeoPublicRoute): string {
  const canonical = route.path === "/" ? `${SEO_BASE_URL}/` : `${SEO_BASE_URL}${route.path}`;
  let out = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title data-rh="true">${esc(route.title)}</title>`);
  out = setMeta(out, "name", "description", route.description);
  out = setMeta(out, "name", "robots", "index,follow");
  out = setMeta(out, "property", "og:title", route.title);
  out = setMeta(out, "property", "og:description", route.description);
  out = setMeta(out, "property", "og:url", canonical);
  out = setMeta(out, "property", "og:type", "website");
  out = setMeta(out, "property", "og:site_name", SEO_SITE_NAME);
  out = setMeta(out, "property", "og:image", SEO_OG_IMAGE);
  out = setMeta(out, "name", "twitter:card", "summary_large_image");
  out = setMeta(out, "name", "twitter:title", route.title);
  out = setMeta(out, "name", "twitter:description", route.description);
  out = setMeta(out, "name", "twitter:image", SEO_OG_IMAGE);
  const link = `<link rel="canonical" href="${esc(canonical)}" data-rh="true" />`;
  out = /<link[^>]*rel="canonical"[^>]*>/i.test(out)
    ? out.replace(/<link[^>]*rel="canonical"[^>]*>/i, link)
    : out.replace(/<\/head>/i, `    ${link}\n  </head>`);
  out = /<noscript>[\s\S]*?<\/noscript>/i.test(out)
    ? out.replace(/<noscript>[\s\S]*?<\/noscript>/i, noscriptFor(route))
    : out.replace(/<body[^>]*>/i, (m) => `${m}\n    ${noscriptFor(route)}`);
  return out;
}

export function transformSeoHtml(html: string, rawPath: string): string {
  const route = findSeoRoute(rawPath);
  if (route) return applySeoRoute(html, route);
  if (isPrivateSeoPath(rawPath)) return setMeta(html, "name", "robots", "noindex,nofollow");
  return html;
}

export function seoPrerenderPlugin(): Plugin {
  let outDir = "dist";
  let root = process.cwd();
  return {
    name: "htp-seo-prerender",
    configResolved(config) {
      root = config.root;
      outDir = path.isAbsolute(config.build.outDir)
        ? config.build.outDir : path.resolve(root, config.build.outDir);
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        return transformSeoHtml(html, ctx.originalUrl || ctx.path || "/");
      },
    },
    closeBundle() {
      const indexFile = path.join(outDir, "index.html");
      let built: string;
      try { built = readFileSync(indexFile, "utf8"); } catch { return; }
      const home = SEO_PUBLIC_ROUTES.find((r) => r.path === "/");
      if (home) writeFileSync(indexFile, applySeoRoute(built, home));
      for (const route of SEO_PUBLIC_ROUTES) {
        if (route.path === "/") continue;
        const target = path.join(outDir, seoRouteOutputFile(route.path));
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, applySeoRoute(built, route));
      }
    },
  };
}
