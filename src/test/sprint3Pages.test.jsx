// Sprint 3 integration: editor invitations ([FE] 34/35) and technical checks ([FE] 37).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import EditorInvitations from "../pages/EditorInvitations";
import ManuscriptDetail from "../pages/ManuscriptDetail";
import TechnicalChecksPanel from "../components/TechnicalChecksPanel";
import WorkflowDelays, { sweepSummary } from "../components/WorkflowDelays";
import { notificationTarget } from "../components/notifications";
import { automationApi, decisionsApi, editorInvitationsApi, journalsApi, manuscriptsApi, reviewsApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    editorInvitationsApi: { mine: vi.fn(), forManuscript: vi.fn(), create: vi.fn(), respond: vi.fn(), cancel: vi.fn() },
    manuscriptsApi: { ...real.manuscriptsApi, get: vi.fn(), versions: vi.fn(), statusHistory: vi.fn(), technicalChecks: vi.fn(), recommendedEditors: vi.fn() },
    journalsApi: { ...real.journalsApi, get: vi.fn(), members: vi.fn(), workflowDelays: vi.fn() },
    automationApi: { runSweep: vi.fn() },
    reviewsApi: { ...real.reviewsApi, reviewsFor: vi.fn(), invitationsFor: vi.fn() },
    decisionsApi: { ...real.decisionsApi, list: vi.fn() },
  };
});

const auth = {};
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

const forbidden = () => Object.assign(new Error("Forbidden"), { status: 403 });
const invitation = (extra = {}) => ({
  id: 5,
  manuscript_id: 2,
  journal_id: 1,
  journal_title: "Journal of Computing Systems",
  manuscript_title: "Deterministic Replay for Multi-Tenant Serverless Workflows",
  abstract: "We present a replay system.",
  keywords: ["serverless", "replay"],
  manuscript_status: "submitted",
  technical_check_status: "passed",
  plagiarism_status: "clean",
  editor_id: 6,
  editor_name: "Dr. Maya Lin",
  editor_email: "editor.ml@journal-platform.org",
  status: "pending",
  invited_by_id: null,
  is_automated: true,
  due_at: "2099-12-10T10:00:00",
  responded_at: null,
  decline_reason: null,
  created_at: "2026-12-08T10:00:00",
  updated_at: "2026-12-08T10:00:00",
  ...extra,
});
const page = (items) => ({ items, total: items.length, page: 1, page_size: 10 });
const journal = { id: 1, title: "JCS", workflow_config: { anonymity_mode: "double_anonymous", require_desk_review: true, min_reviewers: 2, require_plagiarism_check: false, require_technical_check_pass: true } };
const manuscript = (extra = {}) => ({
  id: 2,
  journal_id: 1,
  title: "Deterministic Replay for Multi-Tenant Serverless Workflows",
  abstract: "We present a replay system.",
  keywords: [],
  status: "submitted",
  submitter_id: null,
  co_authors: [],
  current_version_number: 1,
  current_review_round: 0,
  assigned_editor_id: null,
  created_at: "2026-12-01T00:00:00",
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(auth, { user: { id: 6, email: "editor.ml@journal-platform.org" }, isAdmin: false, isChiefOf: () => false, isEditorOf: () => true });
  journalsApi.get.mockResolvedValue(journal);
  manuscriptsApi.statusHistory.mockRejectedValue(forbidden());
  reviewsApi.reviewsFor.mockRejectedValue(forbidden());
  reviewsApi.invitationsFor.mockResolvedValue([]);
  decisionsApi.list.mockResolvedValue([]);
  manuscriptsApi.technicalChecks.mockResolvedValue([]);
  editorInvitationsApi.forManuscript.mockResolvedValue([]);
  editorInvitationsApi.mine.mockResolvedValue(page([]));
});

describe("editor invitations inbox ([FE] 34)", () => {
  const renderInbox = () =>
    render(
      <MemoryRouter initialEntries={["/editor-invitations"]}>
        <Routes>
          <Route path="/editor-invitations" element={<EditorInvitations />} />
          <Route path="/manuscripts/:manuscriptId" element={<div>manuscript page</div>} />
        </Routes>
      </MemoryRouter>
    );

  it("lists pending invitations with the read-only preview", async () => {
    editorInvitationsApi.mine.mockResolvedValue(page([invitation()]));
    renderInbox();
    expect(await screen.findByText("Deterministic Replay for Multi-Tenant Serverless Workflows")).toBeInTheDocument();
    expect(editorInvitationsApi.mine).toHaveBeenCalledWith({ status: "pending", page: 1, page_size: 10 });
    expect(screen.getByText(/Sent automatically/)).toBeInTheDocument();
    expect(screen.getByText("serverless")).toBeInTheDocument();
    expect(screen.getByText("Passed")).toBeInTheDocument(); // technical check
    expect(screen.getByText("Clean")).toBeInTheDocument(); // plagiarism
  });

  it("accepts and opens the manuscript", async () => {
    editorInvitationsApi.mine.mockResolvedValue(page([invitation()]));
    editorInvitationsApi.respond.mockResolvedValue(invitation({ status: "accepted" }));
    renderInbox();
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    expect(await screen.findByText("manuscript page")).toBeInTheDocument();
    expect(editorInvitationsApi.respond).toHaveBeenCalledWith(5, { action: "accept" });
  });

  it("declines with an optional reason", async () => {
    editorInvitationsApi.mine.mockResolvedValue(page([invitation()]));
    editorInvitationsApi.respond.mockResolvedValue(invitation({ status: "declined" }));
    renderInbox();
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "No capacity" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Decline invitation" }));
    await vi.waitFor(() => expect(editorInvitationsApi.respond).toHaveBeenCalledWith(5, { action: "decline", decline_reason: "No capacity" }));
  });

  it("routes editor invitation notifications to the inbox", async () => {
    expect(await notificationTarget({ entity_type: "editor_invitation", entity_id: 5 }, 6)).toBe("/editor-invitations");
  });
});

describe("manuscript page for an invited editor ([FE] 34)", () => {
  it("shows a read-only preview with Accept / Decline and no PDF", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript());
    manuscriptsApi.versions.mockRejectedValue(forbidden());
    editorInvitationsApi.mine.mockResolvedValue(page([invitation()]));
    render(
      <MemoryRouter initialEntries={["/manuscripts/2"]}>
        <Routes>
          <Route path="/manuscripts/:manuscriptId" element={<ManuscriptDetail />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText(/invited to handle this manuscript as Handling Editor/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Files/ }));
    expect(screen.getByText(/PDF becomes available after you accept/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Technical check" }));
    expect(await screen.findByText(/No technical check has run yet/)).toBeInTheDocument();
  });
});

describe("accepting from the manuscript page banner ([FE] 34)", () => {
  it("shows the confirmation message on the same page after accepting", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript());
    manuscriptsApi.versions.mockRejectedValue(forbidden());
    editorInvitationsApi.mine.mockResolvedValueOnce(page([invitation()])).mockResolvedValue(page([]));
    editorInvitationsApi.respond.mockImplementation(async () => {
      manuscriptsApi.get.mockResolvedValue(manuscript({ assigned_editor_id: 6, status: "desk_review" }));
      manuscriptsApi.versions.mockResolvedValue([]);
      return invitation({ status: "accepted" });
    });
    render(
      <MemoryRouter initialEntries={["/manuscripts/2"]}>
        <Routes>
          <Route path="/manuscripts/:manuscriptId" element={<ManuscriptDetail />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    expect(await screen.findByText("You are now the Handling Editor of this manuscript.")).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText(/invited to handle this manuscript/)).not.toBeInTheDocument());
  });
});

describe("editor invitations on the manuscript page ([FE] 35)", () => {
  beforeEach(() => {
    Object.assign(auth, { user: { id: 3, email: "chief@journal.org" }, isChiefOf: () => true });
    manuscriptsApi.get.mockResolvedValue(manuscript({ submitter_id: 9 }));
    manuscriptsApi.versions.mockResolvedValue([]);
  });
  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={["/manuscripts/2"]}>
        <Routes>
          <Route path="/manuscripts/:manuscriptId" element={<ManuscriptDetail />} />
        </Routes>
      </MemoryRouter>
    );

  it("lets the Chief Editor see and cancel pending editor invitations", async () => {
    editorInvitationsApi.forManuscript.mockResolvedValue([invitation(), invitation({ id: 4, status: "expired", editor_name: "Dr. David Chen" })]);
    editorInvitationsApi.cancel.mockResolvedValue({});
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Editor invitations (2)" }));
    expect(screen.getByText("Dr. David Chen")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(editorInvitationsApi.cancel).toHaveBeenCalledWith(5));
  });

  it("sends a manual editor invitation and blocks editors who already have one pending", async () => {
    editorInvitationsApi.forManuscript.mockResolvedValue([invitation()]);
    editorInvitationsApi.create.mockResolvedValue({});
    manuscriptsApi.recommendedEditors.mockRejectedValue(forbidden());
    const m = (user_id, full_name) => ({ id: user_id, journal_id: 1, user_id, role: "handling_editor", user: { id: user_id, email: `u${user_id}@j.org`, full_name, affiliation: null, is_active: true } });
    journalsApi.members.mockResolvedValue({ items: [m(6, "Dr. Maya Lin"), m(4, "Dr. David Chen")], total: 2, page: 1, page_size: 100 });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Invite editor" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/David Chen/);
    expect(within(dialog).getByRole("option", { name: /Maya Lin/ })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Editor"), { target: { value: "4" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));
    await vi.waitFor(() => expect(editorInvitationsApi.create).toHaveBeenCalledWith(2, { editor_id: 4, due_at: null }));
  });
});

describe("technical check tab ([FE] 37)", () => {
  it("shows each rule with pass / fail and the gate message", async () => {
    manuscriptsApi.technicalChecks.mockResolvedValue([
      {
        id: 1,
        manuscript_id: 2,
        manuscript_version_id: 3,
        version_number: 1,
        status: "failed",
        created_at: "2026-12-08T10:00:00",
        checks: [
          { rule: "minimum_word_count", passed: true, message: "1,234 words." },
          { rule: "double_anonymous_leak_check", passed: false, message: "Author name found on page 1." },
        ],
      },
    ]);
    render(<TechnicalChecksPanel manuscript={manuscript()} journal={journal} />);
    expect(await screen.findByText("Minimum word count")).toBeInTheDocument();
    expect(screen.getByText(/No author identity in the PDF/).closest("li")).toHaveClass("fail");
    expect(screen.getByText(/Author name found on page 1/)).toBeInTheDocument();
    expect(screen.getByText(/requires a passed technical check before peer review/)).toBeInTheDocument();
    expect(screen.getByText(/Current version: failed/)).toBeInTheDocument();
  });
});

describe("workflow delays and sweep ([FE] 38)", () => {
  // Shaped like the live response for the seed data (8 Dec).
  const delays = {
    journal_id: 1,
    total_warnings: 1,
    total_overdue: 0,
    items: [
      {
        manuscript_id: 3,
        manuscript_title: "Byzantine Fault-Tolerant Consensus Under Asymmetric Network Partitions",
        stage_or_status: "review_invitation_pending",
        assignee_name: "Dr. Priya Patel",
        days_elapsed: 6.16,
        sla_days: 7,
        days_overdue: 0,
        severity: "warning",
        target_type: "review_invitation",
        target_id: 2,
        suggested_actions: ["send_reminder", "reassign_reviewer"],
      },
    ],
  };
  const renderDelays = (isChief) =>
    render(
      <MemoryRouter>
        <WorkflowDelays journalId={1} isChief={isChief} />
      </MemoryRouter>
    );

  it("lists delayed items with readable stage, assignee and suggested actions", async () => {
    journalsApi.workflowDelays.mockResolvedValue(delays);
    renderDelays(false);
    expect(await screen.findByText("Review invitation not answered")).toBeInTheDocument();
    expect(screen.getByText("Dr. Priya Patel")).toBeInTheDocument();
    expect(screen.getByText("6.2 / 7 days")).toBeInTheDocument();
    expect(screen.getByText("Send a reminder · Reassign the reviewer")).toBeInTheDocument();
    expect(screen.getByText("1 warning")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run sweep now" })).not.toBeInTheDocument(); // Handling Editor
  });

  it("filters by severity", async () => {
    journalsApi.workflowDelays.mockResolvedValue(delays);
    renderDelays(false);
    await screen.findByText("Dr. Priya Patel");
    fireEvent.change(screen.getByLabelText("Delay severity"), { target: { value: "overdue" } });
    await vi.waitFor(() => expect(journalsApi.workflowDelays).toHaveBeenLastCalledWith(1, { severity: "overdue" }));
  });

  it("lets the Chief Editor run the sweep for the journal and shows what it did", async () => {
    journalsApi.workflowDelays.mockResolvedValue(delays);
    automationApi.runSweep.mockResolvedValue({ journal_id: 1, ran_at: "2026-12-08T22:00:00", reminders_sent: 1, editor_invitations_expired: 1, editor_reassignments_created: 1, review_invitations_expired: 0, reviewer_reassignments_created: 0, escalations_sent: 0 });
    renderDelays(true);
    fireEvent.click(await screen.findByRole("button", { name: "Run sweep now" }));
    expect(await screen.findByText("Sweep finished: 1 reminders sent, 1 editor invitations expired, 1 editors re-invited.")).toBeInTheDocument();
    expect(automationApi.runSweep).toHaveBeenCalledWith({ journal_id: 1 });
  });

  it("says when the sweep had nothing to do", () => {
    expect(sweepSummary({ reminders_sent: 0 })).toBe("Sweep finished: nothing needed attention.");
  });
});
