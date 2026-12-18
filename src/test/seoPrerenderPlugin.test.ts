import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  applySeoRoute,
  findSeoRoute,
  isPrivateSeoPath,
  normalizeSeoPath,
  seoRouteOutputFile,
  transformSeoHtml,
} from "../../vite/seoPrerenderPlugin";
import { SEO_PUBLIC_ROUTES } from "../../vite/seoPublicRoutes";

const INDEX_HTML = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
const count = (html: string, needle: RegExp) => (html.match(needle) ?? []).length;

describe("SEO prerender transform", () => {
  it("covers exactly the 51 sitemap routes with unique metadata", () => {
    const sitemap = readFileSync(resolve(process.cwd(), "public/sitemap.xml"), "utf8");
    const sitemapPaths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => normalizeSeoPath(new URL(m[1].trim()).pathname)).sort();
    const manifestPaths = SEO_PUBLIC_ROUTES.map((r) => r.path).sort();
    expect(manifestPaths).toHaveLength(51);
    expect(manifestPaths).toEqual(sitemapPaths);
    expect(new Set(SEO_PUBLIC_ROUTES.map((r) => r.title)).size).toBe(51);
    expect(new Set(SEO_PUBLIC_ROUTES.map((r) => r.description)).size).toBe(51);
  });

  it("writes route-specific head tags and noscript for a manifest route", () => {
    const route = findSeoRoute("/features");
    expect(route).toBeDefined();
    const html = applySeoRoute(INDEX_HTML, route!);
    expect(html).toContain(route!.title.replace(/&/g, "&amp;"));
    expect(html).toContain("https://haultrackerpro.com/features");
    expect(html).toContain("og:site_name");
    expect(count(html, /<title/g)).toBe(1);
    expect(count(html, /rel="canonical"/g)).toBe(1);
    expect(html).toContain(route!.description.replace(/&/g, "&amp;"));
  });

  it("sets the plain title tag even when it already carries attributes", () => {
    // Regression: closeBundle applies the home route first, producing
    // <title data-rh="true">, then applies each route to that output.
    // The title replace must match a title tag with attributes, or every
    // route keeps the generic title in initial HTML.
    const home = findSeoRoute("/")!;
    const route = findSeoRoute("/features")!;
    const html = applySeoRoute(applySeoRoute(INDEX_HTML, home), route);
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    expect(title).toBe(route.title.replace(/&/g, "&amp;"));
    expect(count(html, /<title/g)).toBe(1);
  });

  it("normalizes trailing slash and query", () => {
    expect(normalizeSeoPath("/pricing/?utm=x")).toBe("/pricing");
    expect(findSeoRoute("/pricing/")?.path).toBe("/pricing");
    expect(transformSeoHtml(INDEX_HTML, "/pricing/?a=1")).toContain("/pricing");
  });

  it("escapes metadata values", () => {
    const html = applySeoRoute(INDEX_HTML, {
      path: "/x", title: "A & <B>", description: "Q \"quoted\" & more",
    });
    expect(html).toContain("A &amp; &lt;B&gt;");
    expect(html).toContain("&quot;quoted&quot;");
    expect(html).not.toContain("<title data-rh=\"true\">A & <B>");
  });

  it("marks private prefixes noindex and leaves unknown routes untouched", () => {
    expect(isPrivateSeoPath("/dashboard")).toBe(true);
    expect(isPrivateSeoPath("/a/some-slug")).toBe(true);
    expect(isPrivateSeoPath("/features")).toBe(false);
    expect(transformSeoHtml(INDEX_HTML, "/dashboard")).toContain("noindex,nofollow");
    expect(transformSeoHtml(INDEX_HTML, "/no-such-route")).toBe(INDEX_HTML);
  });

  it("re-applying routes never nests root, prerender, or splash", () => {
    const home = findSeoRoute("/")!;
    const route = findSeoRoute("/pricing")!;
    const html = applySeoRoute(applySeoRoute(INDEX_HTML, home), route);
    expect(count(html, /<div id="root">/g)).toBe(1);
    expect(count(html, /<main data-prerender/g)).toBe(1);
    expect(html).not.toContain("htp-spin");
    expect(html).toContain("fonts.googleapis.com");
  });

  it("maps routes to output files", () => {
    expect(seoRouteOutputFile("/")).toBe("index.html");
    expect(seoRouteOutputFile("/features")).toBe("features/index.html");
    expect(seoRouteOutputFile("/resources/real-rpm-trucking"))
      .toBe("resources/real-rpm-trucking/index.html");
  });
});
