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


// Final audit fix: canonical public pages must carry a real prerendered
// body in the initial HTML, not only a loading splash plus noscript.
// React replaces #root on mount, so this is the crawler / no-JS / first
// paint content. Copy is honest and matches each page's own promise.
const PRERENDER_BULLETS: Record<string, string[]> = {
  "/": ["Calculator first: check if a load pays before you take it.", "Free Trucker Starter Kit second.", "Save the load in an account and protect the settlement with Pro."],
  "/features": ["Loads, expenses, fuel and real rate per mile on all miles.", "Private parking spots only you can see, free on every plan.", "Recruiter, dispatcher, safety, assistant and agency workspaces with server plan gates."],
  "/pricing": ["Driver Free is real value. Driver Pro is money protection.", "Private parking spots only you can see, free on every plan.", "Export your own data free on every plan."],
  "/starter-kit": ["Free CDL study companion and test day checklist.", "Owner-operator paperwork list.", "First 30 days success guide. No card required."],
  "/trucking-load-profit-calculator": ["Enter load pay, loaded miles and deadhead miles.", "Fuel and operating costs charge all miles, loaded plus deadhead.", "See real rate per mile, total cost and estimated profit before you accept."],
  "/how-to-use-haultrackerpro": ["Log a load with pay and miles.", "Add expenses and link them to loads.", "See net profit, real RPM and settlement differences."],
  "/resources": ["Free guides on load profit, real RPM and expenses.", "Contract clarity and referral tracking guides.", "Recruiter tools explained in plain words."],
  "/recruiters": ["Complete, active recruiter workspaces post 1 active standard opportunity free.", "Pay, home time and equipment on the card first. No bait ranges.", "Applicant pipeline, response time and hire to dispatch onboarding."],
  "/trucking-contract-review": ["Rule-based contract checks with risk flags in plain English.", "Review before you approve or sign.", "Informational only, not legal advice."],
  "/about": ["Built for owner-operators, lease drivers and 1099 truck drivers.", "Clearer load profit, fuel, expense, RPM, report and contract tracking.", "Your data is yours. Export it free on every plan."],
  "/assistants-agencies": ["Driver-approved assistant and agency access, granted scopes only.", "Presets: Paperwork, Bookkeeper, Full Office. Revoke any time.", "Work queue first: missing receipts, unmatched settlements, expiring docs."],
};
export function prerenderBodyFor(route: SeoPublicRoute): string {
  const bullets = PRERENDER_BULLETS[route.path] ?? [
    "Plain words, money first, one primary action per screen.",
    "Your data is yours. Export it free on every plan.",
  ];
  const h1 = route.title.split("|")[0].split("—")[0].trim();
  return `<main data-prerender="true" style="max-width:780px;margin:0 auto;padding:48px 20px;font-family:-apple-system,Segoe UI,Roboto,sans-serif">` +
    `<p><strong>HaulTrackerPro</strong></p><h1>${esc(h1)}</h1><p>${esc(route.description)}</p>` +
    `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` +
    `<nav><a href="/trucking-load-profit-calculator">Load profit calculator</a> ` +
    `<a href="/starter-kit">Free Starter Kit</a> <a href="/features">Features</a> ` +
    `<a href="/pricing">Pricing</a> <a href="/resources">Resources</a> ` +
    `<a href="/auth">Sign in</a></nav></main>`;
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
  // Replace the loading splash inside #root with the prerendered body.
  // Handles both the source splash and a previously prerendered body
  // (closeBundle re-applies routes to the home output).
  if (/<div id="root">[\s\S]*?<\/div>\s*<noscript><main>/i.test(out)) {
    out = out.replace(/<div id="root">[\s\S]*?<\/div>\s*<noscript><main>/i,
      `<div id="root">${prerenderBodyFor(route)}</div>
    <noscript><main>`);
  } else {
    out = out.replace(/<body[^>]*>/i, (m) => `${m}
    <div id="root">${prerenderBodyFor(route)}</div>`);
  }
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
