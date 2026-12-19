import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { journalsApi, volumesApi } from "../api/endpoints";
import JournalIssues from "../pages/JournalIssues";
import JournalAnalytics from "../pages/JournalAnalytics";

// [FE] 46 production list, [FE] 47 issue contents and warnings, [FE] 52 journal selector.

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    journalsApi: { ...real.journalsApi, get: vi.fn(), manuscripts: vi.fn(), analytics: vi.fn() },
    volumesApi: { ...real.volumesApi, list: vi.fn(), issues: vi.fn(), updateIssue: vi.fn() },
  };
});

const JOURNALS = [{ id: 1, title: "JCS" }, { id: 2, title: "Open Bio" }];
const auth = { isAdmin: false, isChiefOf: () => true, chiefJournals: JOURNALS, editorJournals: JOURNALS };
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

const ms = (id, status, issue_id = null, page_range = null) => ({ id, title: `Paper ${id}`, status, issue_id, page_range });

beforeEach(() => {
  journalsApi.get.mockImplementation(async (id) => ({ ...JOURNALS[Number(id) - 1], apc_enabled: false }));
  volumesApi.list.mockResolvedValue([{ id: 1, journal_id: 1, number: 1, year: 2026, title: null }]);
  volumesApi.issues.mockResolvedValue([
    { id: 7, volume_id: 1, number: 1, title: "Spring", status: "draft" },
    { id: 8, volume_id: 1, number: 2, title: "Empty", status: "draft" },
  ]);
  journalsApi.manuscripts.mockImplementation(async (_journalId, { status }) => {
    const all = { accepted: [ms(1, "accepted")], production: [ms(2, "production", 7, "15-30")], published: [ms(3, "published", 7, "1-14")] }[status];
    return { items: all, total: all.length, page: 1, page_size: 100 };
  });
  volumesApi.updateIssue.mockResolvedValue({});
});

const renderAt = (path, element, route) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path={route} element={element} /></Routes>
    </MemoryRouter>
  );

describe("Volumes & issues page", () => {
  it("lists manuscripts waiting for production and the articles of each issue in page order", async () => {
    renderAt("/journal-admin/1/issues", <JournalIssues />, "/journal-admin/:journalId/issues");
    expect(await screen.findByText("Production (2)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start production" })).toHaveAttribute("href", "/manuscripts/1");
    expect(screen.getByText("Not chosen")).toBeInTheDocument();
    const links = await screen.findAllByRole("link", { name: /Paper [23]/ });
    expect(links.map((l) => l.textContent)).toEqual(["Paper 3", "Paper 2"]); // pp. 1-14 before 15-30
    expect(screen.getByText("No articles yet")).toBeInTheDocument();
  });

  it("warns before publishing an empty issue", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderAt("/journal-admin/1/issues", <JournalIssues />, "/journal-admin/:journalId/issues");
    await screen.findByText("Production (2)");
    await screen.findAllByRole("link", { name: /Paper 3/ });
    fireEvent.click(screen.getAllByRole("button", { name: "Publish issue" })[1]);
    expect(confirm.mock.calls[0][0]).toMatch(/no articles yet/);
    fireEvent.click(screen.getAllByRole("button", { name: "Publish issue" })[0]);
    expect(confirm.mock.calls[1][0]).toMatch(/1 article\(s\) in this issue are not published yet/);
    expect(volumesApi.updateIssue).not.toHaveBeenCalled();
  });
});

describe("analytics journal selector", () => {
  it("switches to another journal", async () => {
    journalsApi.analytics.mockResolvedValue({
      total_submissions: 0, submissions_by_status: {}, decided_count: 0, accepted_count: 0, rejected_count: 0,
      acceptance_rate: null, rejection_rate: null, avg_days_to_first_decision: null, avg_days_to_publication: null,
      total_views: 0, total_downloads: 0, top_articles: [],
    });
    renderAt("/journal-admin/1/analytics", <JournalAnalytics />, "/journal-admin/:journalId/analytics");
    const select = await screen.findByRole("combobox", { name: "Journal" });
    fireEvent.change(select, { target: { value: "2" } });
    await waitFor(() => expect(journalsApi.analytics).toHaveBeenLastCalledWith(2, { top_limit: 5 }));
  });
});
