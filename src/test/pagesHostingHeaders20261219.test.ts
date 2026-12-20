import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  HTP_HSTS,
  HTP_IMMUTABLE_CACHE,
  HTP_NO_CACHE,
  HTP_NO_STORE,
  cacheControlFor,
  headersFileFor,
  isFileLikePath,
  notFoundHtmlFor,
  workerSourceFor,
} from "../../vite/htpPagesHostingPlugin";

const read = (rel: string) =>
  readFileSync(path.resolve(process.cwd(), rel), "utf8");

describe("Pages hosting headers/cache/HSTS (Dec 19 2026)", () => {
  it("missing file-like paths are file-like, navigation paths are not", () => {
    for (const p of [
      "/assets/index-00000000.js",
      "/assets/index-00000000.css",
      "/assets/stale-chunk-AbCd1234.js",
      "/no-such-file.png",
      "/favicon-missing.ico",
      "/og-image.png",
      "/downloads/missing.zip",
      "/version-missing.json",
    ]) {
      expect(isFileLikePath(p), p).toBe(true);
    }
    for (const p of [
      "/",
      "/pricing",
      "/pricing/",
      "/auth",
      "/dashboard/settings",
      "/no-such-route-xyz",
      "/recruiter/manage",
      "/a/some-agency",
      "/recruiter/invite/token.png",
      "/proof/driver/jane-doe",
    ]) {
      expect(isFileLikePath(p), p).toBe(false);
    }
  });

  it("cache policy: hashed assets immutable, shell/version/sw/manifest fresh", () => {
    expect(cacheControlFor("/assets/index-AbCd1234.js", 200)).toBe(HTP_IMMUTABLE_CACHE);
    expect(cacheControlFor("/assets/index-AbCd1234.css", 304)).toBe(HTP_IMMUTABLE_CACHE);
    expect(cacheControlFor("/version.json", 200)).toBe(HTP_NO_STORE);
    expect(cacheControlFor("/", 200)).toBe(HTP_NO_CACHE);
    expect(cacheControlFor("/pricing/", 200)).toBe(HTP_NO_CACHE);
    expect(cacheControlFor("/sw.js", 200)).toBe(HTP_NO_CACHE);
    expect(cacheControlFor("/manifest.webmanifest", 200)).toBe(HTP_NO_CACHE);
    // A 404 under /assets/ must never be cached as immutable.
    expect(cacheControlFor("/assets/missing.js", 404)).toBe(HTP_NO_CACHE);
  });

  it("_headers carries HSTS, immutable assets, detach-before-override", () => {
    const headers = headersFileFor();
    expect(headers).toContain(`Strict-Transport-Security: ${HTP_HSTS}`);
    expect(headers).toContain("X-Content-Type-Options: nosniff");
    const blanket = headers.indexOf("/*");
    const assets = headers.indexOf("/assets/*");
    expect(blanket).toBeGreaterThanOrEqual(0);
    expect(assets).toBeGreaterThan(blanket);
    // Detach must come after the blanket rule and before the override,
    // otherwise Pages joins both Cache-Control values with a comma.
    const detach = headers.indexOf("! Cache-Control", assets);
    const immutable = headers.indexOf(`Cache-Control: ${HTP_IMMUTABLE_CACHE}`);
    expect(detach).toBeGreaterThan(assets);
    expect(immutable).toBeGreaterThan(detach);
    expect(headers).toContain(`/version.json\n  ! Cache-Control\n  Cache-Control: ${HTP_NO_STORE}`);
    expect(headers).toContain(`/sw.js\n  ! Cache-Control\n  Cache-Control: ${HTP_NO_CACHE}`);
    expect(headers).toContain(
      `/manifest.webmanifest\n  ! Cache-Control\n  Cache-Control: ${HTP_NO_CACHE}`,
    );
  });

  it("framing stays open for Telegram and no blanket noindex", () => {
    for (const source of [headersFileFor(), workerSourceFor()]) {
      expect(source).not.toContain("X-Frame-Options");
      expect(source).not.toContain("frame-ancestors");
      expect(source).not.toContain("Content-Security-Policy");
      expect(source).not.toContain("X-Robots-Tag");
    }
  });

  it("worker: plain 404 for missing files, shell fallback for navigation", () => {
    const worker = workerSourceFor();
    expect(worker).toContain("env.ASSETS.fetch(request)");
    expect(worker).toContain('"/index.html"');
    expect(worker).toContain("text/plain; charset=utf-8");
    expect(worker).toContain("status: 404");
    expect(worker).toContain(HTP_HSTS);
    expect(worker).toContain(HTP_IMMUTABLE_CACHE);
    expect(worker).toContain('"js"');
    expect(worker).toContain('"/assets/"');
  });

  it("404.html is asset-free and noindexed, never the app shell", () => {
    const html = notFoundHtmlFor();
    expect(html).toContain('name="robots" content="noindex,nofollow"');
    expect(html).not.toContain("/assets/");
    expect(html).not.toContain('id="root"');
  });

  it("vite config wires the hosting plugin into every build", () => {
    const config = read("vite.config.ts");
    expect(config).toContain("htpPagesHostingPlugin");
    expect(config).toContain("./vite/htpPagesHostingPlugin");
  });

  it("runbook records dual deploy, proof matrix, and rollback", () => {
    const runbook = read("docs/pages-hosting-runbook.md");
    expect(runbook).toContain("_headers");
    expect(runbook).toContain("_worker.js");
    expect(runbook).toContain("version.json");
    expect(runbook).toContain("Rollback");
    expect(runbook).toContain("upload-only");
  });
});
