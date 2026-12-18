import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { redirectsFileFor, prerenderBodyFor, findSeoRoute } from "../../vite/seoPrerenderPlugin";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

describe("mobile audit fix Dec 18", () => {
  it("dark prerender, app shell fallback, no home text on app routes", () => {
    const body = prerenderBodyFor(findSeoRoute("/")!);
    expect(body).toContain("background:#070B14");
    expect(body).toContain("color:#E5E7EB");
    expect(redirectsFileFor()).toContain("/dashboard /app.html 200");
    expect(read("index.html")).toContain("viewport-fit=cover");
    expect(read("index.html")).toContain("htp-app-route");
    expect(read("public/manifest.webmanifest")).toContain('"background_color": "#070B14"');
  });

  it("PDF/OCR are lazy, never manual-chunk preloaded", () => {
    const vite = read("vite.config.ts");
    expect(vite).not.toContain("return 'vendor-pdf'");
    expect(vite).not.toContain("return 'vendor-ocr'");
    expect(read("src/components/ReportsView.tsx")).toContain("await import('@/lib/reportPdf')");
    expect(read("src/components/LoadForm.tsx")).toContain("lazy(() => import('@/components/ScanLoadModal')");
    expect(read("src/index.css")).not.toContain("@import url('https://fonts.googleapis.com");
  });

  it("44px primitives, 16px mobile inputs, calculator labels, Google chooser", () => {
    expect(read("src/components/ui/input.tsx")).toContain("min-h-[44px]");
    expect(read("src/components/ui/textarea.tsx")).toContain("text-base");
    expect(read("src/index.css")).toContain("font-size: 16px !important");
    expect(read("src/index.css")).toContain("@media (pointer: coarse)");
    const calc = read("src/components/calculators/SharedCalculators.tsx");
    expect(calc).toContain("htmlFor={id}");
    expect(calc).toContain('aria-live="polite"');
    expect(read("src/lib/googleOAuth.ts")).toContain("prompt: 'select_account'");
  });
});
