// Fixes for the backend team's frontend notes of 8 Dec ([FE] 28–33).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ManuscriptActions from "../components/ManuscriptActions";
import { useRoleLabel } from "../components/Layout";
import { isManuscriptAuthor, reviewerConflict } from "../components/coi";
import EditorialQueue from "../pages/EditorialQueue";
import ReviewInvitations from "../pages/ReviewInvitations";
import { decisionsApi, journalsApi, manuscriptsApi, plagiarismApi, reviewsApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    journalsApi: { ...real.journalsApi, members: vi.fn(), get: vi.fn(), manuscripts: vi.fn(), workflowDelays: vi.fn().mockResolvedValue({ journal_id: 1, total_warnings: 0, total_overdue: 0, items: [] }) },
    plagiarismApi: { ...real.plagiarismApi, listForManuscript: vi.fn() },
    decisionsApi: { ...real.decisionsApi, issue: vi.fn() },
    reviewsApi: { ...real.reviewsApi, myInvitations: vi.fn() },
    manuscriptsApi: { ...real.manuscriptsApi, recommendedReviewers: vi.fn(), recommendedEditors: vi.fn() },
  };
});

const auth = {};
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

const resetAuth = () =>
  Object.assign(auth, {
    user: { id: 2, email: "chief@journal.org" },
    isAdmin: false,
    isReviewer: false,
    chiefJournals: [],
    editorJournals: [],
    roleIn: () => null,
    isChiefOf: () => true,
  });

beforeEach(() => {
  vi.clearAllMocks();
  resetAuth();
  const forbidden = Object.assign(new Error("Forbidden"), { status: 403 });
  manuscriptsApi.recommendedReviewers.mockRejectedValue(forbidden);
  manuscriptsApi.recommendedEditors.mockRejectedValue(forbidden);
});

const manuscript = (extra = {}) => ({
  id: 1,
  journal_id: 1,
  status: "under_review",
  submitter_id: 9,
  co_authors: [{ id: 1, user_id: null, email: "Co.Author@Uni.edu ", full_name: "Unlinked Co-author" }],
  current_version_number: 2,
  current_review_round: 1,
  assigned_editor_id: 20,
  ...extra,
});

describe("role badge in the header ([FE] 28)", () => {
  const label = () => renderHook(() => useRoleLabel()).result.current;

  it("shows Reviewer for a user who only reviews", () => {
    auth.isReviewer = true;
    expect(label()).toBe("Reviewer");
  });

  it("shows the highest role when the user edits several journals", () => {
    auth.editorJournals = [{ id: 1 }, { id: 2 }];
    auth.chiefJournals = [{ id: 2 }]; // handling editor in journal 1, chief in journal 2
    auth.isReviewer = true;
    expect(label()).toBe("Chief Editor");
  });

  it("shows Handling Editor and Author where they apply", () => {
    auth.editorJournals = [{ id: 1 }];
    expect(label()).toBe("Handling Editor");
    auth.editorJournals = [];
    expect(label()).toBe("Author");
  });
});

describe("conflict-of-interest rules ([FE] 30)", () => {
  it("matches co-authors by email (case and spaces ignored), like the backend", () => {
    expect(isManuscriptAuthor(manuscript(), { id: 30, email: "co.author@uni.edu" })).toBe(true);
    expect(isManuscriptAuthor(manuscript(), { id: 31, email: "someone@else.edu" })).toBe(false);
    expect(isManuscriptAuthor(manuscript(), { id: 9, email: "x@y.z" })).toBe(true); // submitter
  });

  it("blocks self-invites and the assigned editor as reviewer", () => {
    expect(reviewerConflict(manuscript(), { id: 2, email: "chief@journal.org" }, 2)).toMatch(/yourself/);
    expect(reviewerConflict(manuscript(), { id: 20, email: "ed@journal.org" }, 2)).toMatch(/assigned editor/);
    expect(reviewerConflict(manuscript(), { id: 30, email: "co.author@uni.edu" }, 2)).toMatch(/author/);
    expect(reviewerConflict(manuscript(), { id: 40, email: "free@uni.edu" }, 2)).toBeNull();
  });

  it("disables those reviewers in the invite dialog", async () => {
    const member = (id, user) => ({ id, journal_id: 1, user_id: user.id, role: "reviewer", user: { full_name: user.name, affiliation: null, is_active: true, ...user } });
    const items = [
      member(1, { id: 40, email: "free@uni.edu", name: "Free Reviewer" }),
      member(2, { id: 30, email: "co.author@uni.edu", name: "Email Co-author" }),
      member(3, { id: 2, email: "chief@journal.org", name: "Myself" }),
      member(4, { id: 20, email: "ed@journal.org", name: "Assigned Editor" }),
    ];
    journalsApi.members.mockResolvedValue({ items, total: items.length, page: 1, page_size: 100 });
    render(
      <MemoryRouter>
        <ManuscriptActions manuscript={manuscript()} journal={{ workflow_config: { min_reviewers: 1 } }} viewer={{ isEditor: true, isChief: true }} invitations={[]} reviews={[]} onChange={() => {}} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Invite reviewer" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/Free Reviewer/);
    const option = (name) => within(dialog).getByRole("option", { name: new RegExp(name) });
    expect(option("Free Reviewer")).toBeEnabled();
    expect(option("Email Co-author")).toBeDisabled();
    expect(option("Myself")).toBeDisabled();
    expect(option("Assigned Editor")).toBeDisabled();
  });
});

describe("plagiarism gate in the decision dialog ([FE] 29)", () => {
  const journal = { workflow_config: { min_reviewers: 1, require_plagiarism_check: true } };
  const reviews = [{ id: 1, review_round: 1 }]; // review quorum met

  async function openDecision(isChief) {
    render(
      <MemoryRouter>
        <ManuscriptActions manuscript={manuscript()} journal={journal} viewer={{ isEditor: true, isChief }} invitations={[]} reviews={reviews} onChange={() => {}} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Make decision" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByLabelText("Accept"));
    return dialog;
  }

  it("asks the Chief Editor for an override reason when there is no report for the current version", async () => {
    plagiarismApi.listForManuscript.mockResolvedValue([]);
    const dialog = await openDecision(true);
    expect(await within(dialog).findByText(/no plagiarism report exists for the current version \(v2\)/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Quality gate override reason")).toBeRequired();
    expect(plagiarismApi.listForManuscript).toHaveBeenCalledWith(1, { version_number: 2 });
  });

  it("flags high similarity and blocks a Handling Editor from accepting", async () => {
    plagiarismApi.listForManuscript.mockResolvedValue([{ id: 5, version_number: 2, status: "high_similarity" }]);
    const dialog = await openDecision(false);
    expect(await within(dialog).findByText(/shows high similarity/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Quality gate override reason")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Record decision" })).toBeDisabled();
  });

  it("does not ask for an override when the latest report is clean", async () => {
    plagiarismApi.listForManuscript.mockResolvedValue([{ id: 6, version_number: 2, status: "clean" }]);
    const dialog = await openDecision(true);
    await vi.waitFor(() => expect(plagiarismApi.listForManuscript).toHaveBeenCalled());
    expect(within(dialog).queryByText(/Quality gate not met/)).not.toBeInTheDocument();
  });

  it("opens the override field if the backend still reports a gate (409 quality_gate_not_met)", async () => {
    plagiarismApi.listForManuscript.mockRejectedValue(Object.assign(new Error("Forbidden"), { status: 403 }));
    decisionsApi.issue.mockRejectedValue(
      Object.assign(new Error("Acceptance quality gates are not satisfied"), {
        status: 409,
        code: "quality_gate_not_met",
        details: { violations: [{ gate: "plagiarism_check", reason: "plagiarism_report_missing", version_number: 2 }] },
      })
    );
    const dialog = await openDecision(true);
    fireEvent.change(within(dialog).getByLabelText("Decision letter to author"), { target: { value: "Dear author" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Record decision" }));
    expect(await within(dialog).findByLabelText("Quality gate override reason")).toBeInTheDocument();
  });
});

describe("editorial queue ([FE] 33)", () => {
  beforeEach(() => {
    auth.roleIn = () => "chief_editor";
    journalsApi.get.mockResolvedValue({ id: 1, title: "JCS", workflow_config: {} });
    journalsApi.manuscripts.mockResolvedValue({
      items: [{ id: 3, title: "Paper", status: "under_review", assigned_editor_id: 4, assigned_editor_name: "Dr. Ed Itor", current_review_round: 1 }],
      total: 1,
      page: 1,
      page_size: 20,
    });
  });
  const renderQueue = () =>
    render(
      <MemoryRouter initialEntries={["/editorial/1"]}>
        <Routes>
          <Route path="/editorial/:journalId" element={<EditorialQueue />} />
        </Routes>
      </MemoryRouter>
    );

  it("shows the editor's name instead of #id", async () => {
    renderQueue();
    expect(await screen.findByText("Dr. Ed Itor")).toBeInTheDocument();
    expect(screen.queryByText("#4")).not.toBeInTheDocument();
  });

  it("asks the backend for unassigned manuscripts only (correct paging)", async () => {
    renderQueue();
    fireEvent.click(await screen.findByLabelText("Unassigned only"));
    await vi.waitFor(() => expect(journalsApi.manuscripts).toHaveBeenLastCalledWith("1", expect.objectContaining({ unassigned_only: true, page: 1 })));
  });
});

describe("review invitations on closed manuscripts ([FE] 33)", () => {
  it("does not offer Respond when the manuscript is no longer under review", async () => {
    reviewsApi.myInvitations.mockResolvedValue({
      items: [
        { id: 1, manuscript_title: "Open paper", review_round: 1, status: "pending", manuscript_status: "under_review", created_at: "2026-12-01T00:00:00" },
        { id: 2, manuscript_title: "Closed paper", review_round: 1, status: "pending", manuscript_status: "rejected", created_at: "2026-12-01T00:00:00" },
      ],
      total: 2,
      page: 1,
      page_size: 20,
    });
    render(
      <MemoryRouter>
        <ReviewInvitations />
      </MemoryRouter>
    );
    const closedRow = (await screen.findByText("Closed paper")).closest("tr");
    expect(within(closedRow).getByText("Manuscript no longer under review")).toBeInTheDocument();
    expect(within(closedRow).getByRole("link", { name: "Open" })).toBeInTheDocument();
    const openRow = screen.getByText("Open paper").closest("tr");
    expect(within(openRow).getByRole("link", { name: "Respond" })).toBeInTheDocument();
  });
});
