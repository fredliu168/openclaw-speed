import { describe, expect, it } from "vitest";
import { buildControlUiCspHeader } from "./control-ui-csp.js";

describe("buildControlUiCspHeader", () => {
  it("blocks inline scripts while allowing inline styles", () => {
    const csp = buildControlUiCspHeader();
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com");
  });

  it("allows Google Fonts for style and font loading", () => {
    const csp = buildControlUiCspHeader();
    expect(csp).toContain("https://fonts.googleapis.com");
    expect(csp).toContain("font-src 'self' https://fonts.gstatic.com");
  });

  it("allows framing from tauri, localhost and 127.0.0.1 in desktop mode", () => {
    process.env.OPENCLAW_DESKTOP_APP = "1";
    try {
      const csp = buildControlUiCspHeader();
      expect(csp).toContain("frame-ancestors");
      expect(csp).toContain("tauri://localhost");
      expect(csp).toContain("http://localhost:*");
      expect(csp).toContain("http://127.0.0.1:*");
      expect(csp).not.toContain("frame-ancestors 'none'");
    } finally {
      delete process.env.OPENCLAW_DESKTOP_APP;
    }
  });
});
