import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadFile } from "./client";

// [FE] 20: the backend sends Content-Disposition and (since 09b) exposes it via CORS,
// so the browser can read the original file name.
function mockDownload(headers) {
  globalThis.fetch = vi.fn().mockResolvedValue(new Response(new Blob(["%PDF-1.4"]), { status: 200, headers }));
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
  const clicked = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    clicked.push(this.download);
  });
  return clicked;
}

afterEach(() => vi.restoreAllMocks());

describe("PDF download file name ([FE] 20)", () => {
  it("uses the original file name from Content-Disposition", async () => {
    const clicked = mockDownload({ "Content-Disposition": 'attachment; filename="htap_indexing_v1.pdf"' });
    await downloadFile("/manuscripts/4/versions/1/download", "fallback.pdf");
    expect(clicked).toEqual(["htap_indexing_v1.pdf"]);
  });

  it("keeps the neutral name the backend gives reviewers in double-anonymous journals", async () => {
    const clicked = mockDownload({ "Content-Disposition": 'attachment; filename="manuscript_4_v1.pdf"' });
    await downloadFile("/manuscripts/4/versions/1/download", "fallback.pdf");
    expect(clicked).toEqual(["manuscript_4_v1.pdf"]);
  });

  it("falls back to the version's file name when the header is not readable", async () => {
    const clicked = mockDownload({});
    await downloadFile("/manuscripts/4/versions/1/download", "htap_indexing_v1.pdf");
    expect(clicked).toEqual(["htap_indexing_v1.pdf"]);
  });
});
