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
    // D3: managed training block is apex-only; comment must say so.
    expect(robots).toContain("on the apex host (haultrackerpro.com) only");
    // Training-bot policy stays with Cloudflare managed content; not changed here.
    expect(robots).not.toMatch(/User-agent: (GPTBot|ClaudeBot|Google-Extended|CCBot)\nAllow/);
  });

  it("llms.txt uses absolute links matching sitemap inventory, no stale AI copy", () => {
    const llms = read("public/llms.txt");
    expect(llms).not.toContain("](/");
    const llmsUrls = [...llms.matchAll(/\]\((https:\/\/haultrackerpro\.com[^)]*)\)/g)].map((m) => m[1]).sort();
    const sitemap = read("public/sitemap.xml");
    const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
    expect(sitemapUrls).toHaveLength(52);
    expect(llmsUrls).toEqual(sitemapUrls);
    for (const term of ["Money Alerts", "No AI", "Dispatch", "Safety", "Telegram", "settlement", "support@haultrackerpro.com", "$19.99"])
      expect(llms).toContain(term);
    expect(llms).not.toMatch(/Smart Alerts|AI-powered|AI-assisted|AI parses/);
  });

  it("sitemap XML structure: 52 url entries, 12 lastmod each inside its url", () => {
    // D1/D2 (strict audit Dec 20): parse the XML structure with a tag stack
    // instead of counting tags by regex. A regex count shipped 2 orphan
    // <lastmod> elements as direct children of <urlset>, which is
    // schema-invalid. Every lastmod's parent must be a <url>.
    // Scope, stated truthfully: lastmod marks the 11 key landing pages
    // selected and rechecked in this queue (sitewide OG/meta refresh plus
    // per-page checks). It is not a claim that only these 11 pages had any
    // copy change, and unchanged pages carry no date rather than a fake one.
    const sitemap = read("public/sitemap.xml");
    type Node = { tag: string; text: string; children: Node[] };
    const rootNode: Node = { tag: "#root", text: "", children: [] };
    const stack: Node[] = [rootNode];
    for (const m of sitemap.matchAll(/<(\/?)([A-Za-z_][\w.-]*)[^>]*>|([^<]+)/g)) {
      if (m[3] !== undefined) {
        stack[stack.length - 1].text += m[3];
      } else if (m[1] === "/") {
        const closed = stack.pop();
        expect(closed?.tag, `closing </${m[2]}>`).toBe(m[2]);
      } else {
        const node: Node = { tag: m[2], text: "", children: [] };
        stack[stack.length - 1].children.push(node);
        stack.push(node);
      }
    }
    expect(stack).toHaveLength(1); // only #root left: well-formed nesting
    const urlset = rootNode.children.find((n) => n.tag === "urlset");
    expect(urlset).toBeDefined();
    // No orphan elements: urlset may contain only <url> children.
    expect(urlset!.children.every((n) => n.tag === "url")).toBe(true);
    expect(urlset!.children).toHaveLength(52);

    const expectedLastmodLocs = [
      "https://haultrackerpro.com/",
      "https://haultrackerpro.com/features/",
      "https://haultrackerpro.com/pricing/",
      "https://haultrackerpro.com/recruiters/",
      "https://haultrackerpro.com/faq/",
      "https://haultrackerpro.com/how-to-use-haultrackerpro/",
      "https://haultrackerpro.com/trucking-contract-review/",
      "https://haultrackerpro.com/lease-purchase-contract-red-flags/",
      "https://haultrackerpro.com/resources/",
      "https://haultrackerpro.com/assistants-agencies/",
      "https://haultrackerpro.com/recruiter/updates/",
      // Public Find Work joined the sitemap Dec 21, 2026 (Bert).
      "https://haultrackerpro.com/find-work/",
    ].sort();
    const locs: string[] = [];
    const lastmodLocs: string[] = [];
    let lastmodTotal = 0;
    for (const url of urlset!.children) {
      const locNodes = url.children.filter((n) => n.tag === "loc");
      expect(locNodes).toHaveLength(1);
      const loc = locNodes[0].text.trim();
      expect(loc.endsWith("/"), loc).toBe(true);
      locs.push(loc);
      const lastmods = url.children.filter((n) => n.tag === "lastmod");
      expect(lastmods.length, loc).toBeLessThanOrEqual(1);
      for (const lm of lastmods) {
        lastmodTotal += 1;
        expect(lm.text.trim(), loc).toBe(
          loc.endsWith("/find-work/") ? "2026-12-21" : "2026-12-20",
        );
        lastmodLocs.push(loc);
      }
    }
    expect(new Set(locs).size).toBe(52);
    expect(lastmodTotal).toBe(12);
    expect(lastmodLocs.sort()).toEqual(expectedLastmodLocs);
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
