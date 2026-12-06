import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PlagiarismPanel from "./PlagiarismPanel";
import { plagiarismApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, plagiarismApi: { ...real.plagiarismApi, listForManuscript: vi.fn(), run: vi.fn() } };
});

const m = { id: 3, current_version_number: 2 };
const journal = (required) => ({ workflow_config: { require_plagiarism_check: required } });
const report = (extra) => ({
  id: 1,
  manuscript_id: 3,
  manuscript_version_id: 10,
  version_number: 2,
  similarity_score: 34.5,
  status: "high_similarity",
  potential_double_submission: true,
  checked_by_id: 4,
  created_at: "2026-12-06T10:00:00",
  matched_sources: [
    { source_scope: "same_journal", matched_manuscript_id: 5, matched_version_number: 1, journal_id: 1, title: "Similar paper", similarity_score: 34.5, matched_excerpts: ["a matching sentence"] },
    { source_scope: "cross_journal_unpublished", matched_manuscript_id: null, matched_version_number: null, journal_id: null, title: "Confidential submission", similarity_score: 31, matched_excerpts: [] },
  ],
  ...extra,
});

const renderPanel = (required = true) =>
  render(
    <MemoryRouter>
      <PlagiarismPanel manuscript={m} journal={journal(required)} />
    </MemoryRouter>
  );

describe("plagiarism tab ([FE] 18)", () => {
  it("shows score, status, double-submission warning and matched sources", async () => {
    plagiarismApi.listForManuscript.mockResolvedValue([report()]);
    renderPanel();
    const scores = await screen.findAllByText("34.5%");
    expect(scores[0]).toHaveClass("similarity-value"); // overall score; the same value also appears on the source row
    expect(screen.getByText("High similarity")).toBeInTheDocument();
    expect(screen.getByText(/Possible double submission/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Similar paper" })).toHaveAttribute("href", "/manuscripts/5");
  });

  it("keeps cross-journal matches confidential (no link to the other manuscript)", async () => {
    plagiarismApi.listForManuscript.mockResolvedValue([report()]);
    renderPanel();
    await screen.findAllByText("34.5%");
    expect(screen.getByText("Confidential submission")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Confidential submission" })).not.toBeInTheDocument();
  });

  it("warns when the journal requires a check and the current version has none", async () => {
    plagiarismApi.listForManuscript.mockResolvedValue([]);
    renderPanel(true);
    expect(await screen.findByText(/No report for v2 yet/)).toBeInTheDocument();
  });

  it("runs a check on the current version and reloads the reports", async () => {
    plagiarismApi.listForManuscript.mockResolvedValueOnce([]).mockResolvedValueOnce([report({ status: "clean", similarity_score: 2, potential_double_submission: false, matched_sources: [] })]);
    plagiarismApi.run.mockResolvedValue({});
    renderPanel(false);
    fireEvent.click(await screen.findByRole("button", { name: "Run check on v2" }));
    expect(await screen.findByText("2.0%")).toBeInTheDocument();
    expect(plagiarismApi.run).toHaveBeenCalledWith(3, 2);
  });
});
