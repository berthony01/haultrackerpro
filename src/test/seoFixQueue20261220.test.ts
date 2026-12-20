import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OG_IMAGE_ALT, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH, ogImageBytes } from "../../vite/ogImagePlugin";

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

describe("SEO fix queue Dec 20 2026", () => {
  it("og image is a real 1200x630 PNG under 300 KB", () => {
    const bytes = ogImageBytes();
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    expect(OG_IMAGE_WIDTH).toBe(1200);
    expect(OG_IMAGE_HEIGHT).toBe(630);
    expect(bytes.length).toBeLessThan(300 * 1024);
    expect(OG_IMAGE_ALT).toContain("HaulTrackerPro");
  });

  it("og/twitter refs and dimensions agree in index, SEOHead, prerender", () => {
    for (const f of ["index.html", "src/components/SEOHead.tsx", "vite/seoPrerenderPlugin.ts"]) {
      const s = read(f);
      expect(s, f).toContain("og-image.png");
      expect(s, f).toContain("1200");
      expect(s, f).toContain("630");
      expect(s, f).toContain("image/png");
      expect(s, f).toContain("og:image:alt");
      expect(s, f).toContain("twitter:image:alt");
    }
  });

  it("robots allows AI search/user bots with private disallows repeated per group", () => {
    const robots = read("public/robots.txt");
    const priv = ["/dashboard", "/auth", "/admin", "/reset-password", "/install", "/parking", "/updates", "/driver", "/agency", "/a/", "/starter-kit/thanks"];
    for (const bot of ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot"]) {
      const group = robots.split(`User-agent: ${bot}`)[1]?.split("User-agent:")[0] ?? "";
      expect(group, bot).toContain("Allow: /");
      for (const p of priv) expect(group, `${bot} ${p}`).toContain(`Disallow: ${p}`);
    }
    expect(robots).toContain("Sitemap: https://haultrackerpro.com/sitemap.xml");
    // Training-bot policy stays with Cloudflare managed content; not changed here.
    expect(robots).not.toMatch(/User-agent: (GPTBot|ClaudeBot|Google-Extended|CCBot)\nAllow/);
  });

  it("llms.txt uses absolute links matching sitemap inventory, no stale AI copy", () => {
    const llms = read("public/llms.txt");
    expect(llms).not.toContain("](/");
    const llmsUrls = [...llms.matchAll(/\]\((https:\/\/haultrackerpro\.com[^)]*)\)/g)].map((m) => m[1]).sort();
    const sitemap = read("public/sitemap.xml");
    const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
    expect(sitemapUrls).toHaveLength(51);
    expect(llmsUrls).toEqual(sitemapUrls);
    for (const term of ["Money Alerts", "No AI", "Dispatch", "Safety", "Telegram", "settlement", "support@haultrackerpro.com", "$19.99"])
      expect(llms).toContain(term);
    expect(llms).not.toMatch(/Smart Alerts|AI-powered|AI-assisted|AI parses/);
  });

  it("sitemap keeps 51 trailing-slash URLs; lastmod only where refreshed", () => {
    const sitemap = read("public/sitemap.xml");
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(urls).toHaveLength(51);
    for (const u of urls) expect(u.endsWith("/")).toBe(true);
    const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    expect(lastmods.length).toBeGreaterThan(0);
    expect(lastmods.length).toBeLessThan(51);
    for (const d of lastmods) expect(d).toBe("2026-12-20");
  });

  it("no stale Smart Alerts / AI marketing claims in indexed surfaces", () => {
    const files = [
      "index.html", "public/llms.txt", "vite/seoPublicRoutes.ts",
      "src/pages/Features.tsx", "src/pages/Pricing.tsx", "src/pages/FAQ.tsx",
      "src/pages/HowToUseHaulTrackerPro.tsx", "src/pages/TruckingContractReview.tsx",
      "src/pages/LeasePurchaseContractRedFlags.tsx", "src/lib/featureList.ts",
    ];
    for (const f of files) {
      const s = read(f);
      expect(s, f).not.toMatch(/Smart Alerts|AI parses|AI-assisted|AI-powered|AI contract review|AI follow-up/);
    }
    expect(read("vite/seoPublicRoutes.ts")).toContain("Money Alerts: automatic money warnings from your numbers, no AI");
  });
});
