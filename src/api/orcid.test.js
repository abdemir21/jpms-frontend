import { beforeEach, describe, expect, it, vi } from "vitest";
import { orcidApi } from "./endpoints";

describe("ORCID lookup URL", () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ orcid: "0000-0002-1825-0097" }), { status: 200 }));
  });
  it.each([
    ["https://orcid.org/0000-0002-1825-0097", "/orcid/0000-0002-1825-0097"],
    [" 0000000218250097 ", "/orcid/0000000218250097"],
    ["0000-0002-1825-009x", "/orcid/0000-0002-1825-009x"],
    ["not an orcid", "/orcid/not%20an%20orcid"],
  ])("sends only the iD for %s", async (input, path) => {
    await orcidApi.lookup(input);
    expect(global.fetch.mock.calls[0][0]).toMatch(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  });
});
