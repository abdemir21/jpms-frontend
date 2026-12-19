import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useState } from "react";
import { ScoreInput } from "../components/ui";
import { JournalArchive } from "../pages/PublicReader";
import { journalsApi, publicApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    journalsApi: { ...real.journalsApi, get: vi.fn() },
    publicApi: { ...real.publicApi, volumes: vi.fn() },
  };
});

function Harness() {
  const [v, setV] = useState(0);
  return <ScoreInput label="Clarity" value={v} onChange={setV} />;
}

describe("ScoreInput", () => {
  it("names each score for screen readers and marks the chosen one", () => {
    render(<Harness />);
    expect(screen.getByRole("group", { name: "Clarity" })).toBeInTheDocument();
    const four = screen.getByRole("button", { name: "Clarity: 4 of 5" });
    expect(four).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(four);
    expect(four).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Clarity: 3 of 5" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("journal archive", () => {
  it("links the journal's metadata feed for indexing services", async () => {
    journalsApi.get.mockResolvedValue({ id: 2, slug: "open-bio-data", title: "Open Biomedical Data Journal" });
    publicApi.volumes.mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={["/journals/2/archive"]}>
        <Routes><Route path="/journals/:journalId/archive" element={<JournalArchive />} /></Routes>
      </MemoryRouter>
    );
    const link = await screen.findByRole("link", { name: /metadata feed/ });
    expect(link.getAttribute("href")).toMatch(/\/indexing\/articles\?journal_slug=open-bio-data$/);
  });
});
