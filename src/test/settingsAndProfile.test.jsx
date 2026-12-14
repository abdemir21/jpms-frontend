// [FE] 40–42: plain PDF errors, journal automation settings, technical check override, availability, quotas and ORCID.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import JournalAdmin from "../pages/JournalAdmin";
import Profile from "../pages/Profile";
import AdminUsers from "../pages/AdminUsers";
import ManuscriptActions from "../components/ManuscriptActions";
import { ErrorAlert } from "../components/ui";
import { adminUsersApi, journalsApi, manuscriptsApi, orcidApi, usersApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    journalsApi: { ...real.journalsApi, get: vi.fn(), getWorkflow: vi.fn(), updateWorkflow: vi.fn(), members: vi.fn(), emailTemplates: vi.fn() },
    usersApi: { ...real.usersApi, updateMe: vi.fn() },
    orcidApi: { lookup: vi.fn() },
    adminUsersApi: { ...real.adminUsersApi, list: vi.fn(), update: vi.fn() },
    manuscriptsApi: { ...real.manuscriptsApi, advanceToReview: vi.fn() },
  };
});

const auth = {};
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

const apiError = (status, code, message = "Server message") => Object.assign(new Error(message), { status, code, details: null });
const me = { id: 7, email: "ed@j.org", full_name: "Ed Itor", affiliation: "", bio: "", orcid: "", expertise_keywords: [], created_at: "2026-11-01T00:00:00", is_available: true, max_active_reviews: 3, annual_review_quota: 12, max_active_edits: 10, annual_edit_quota: 40 };

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(auth)) delete auth[k];
});

describe("plain PDF error messages ([FE] 40)", () => {
  it("explains a scanned PDF without the technical code", () => {
    render(<ErrorAlert error={apiError(422, "unextractable_pdf_text")} />);
    expect(screen.getByText("No text could be read from this PDF.")).toBeInTheDocument();
    expect(screen.queryByText(/unextractable_pdf_text/)).not.toBeInTheDocument();
  });
  it("keeps the server message and code for other errors", () => {
    render(<ErrorAlert error={apiError(409, "duplicate_editor_invitation", "Already invited.")} />);
    expect(screen.getByText("Already invited.")).toBeInTheDocument();
    expect(screen.getByText(/duplicate_editor_invitation/)).toBeInTheDocument();
  });
});

describe("journal automation settings ([FE] 41)", () => {
  it("saves the automation switches and deadlines", async () => {
    const config = { id: 1, journal_id: 1, anonymity_mode: "double_anonymous", min_reviewers: 2, require_desk_review: true, require_plagiarism_check: false, require_technical_check_pass: false, auto_assign_editor: true, auto_invite_reviewers: true, auto_run_plagiarism_on_submit: true, desk_review_sla_days: 7, review_sla_days: 21, decision_sla_days: 14, revision_sla_days: 30, editor_invitation_sla_days: 7, reviewer_invitation_response_days: 7, updated_at: "2026-12-01T00:00:00" };
    journalsApi.get.mockResolvedValue({ id: 1, title: "JCS" });
    journalsApi.getWorkflow.mockResolvedValue(config);
    journalsApi.updateWorkflow.mockImplementation(async (_id, body) => ({ ...config, ...body }));
    journalsApi.members.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20 });
    journalsApi.emailTemplates.mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={["/journal-admin/1"]}>
        <Routes><Route path="/journal-admin/:journalId" element={<JournalAdmin />} /></Routes>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByLabelText(/Invite a Handling Editor automatically/));
    fireEvent.click(screen.getByLabelText(/Require a passed technical check/));
    fireEvent.change(screen.getByLabelText(/Editor invitation deadline/), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save policy" }));
    await vi.waitFor(() => expect(journalsApi.updateWorkflow).toHaveBeenCalled());
    const body = journalsApi.updateWorkflow.mock.calls[0][1];
    expect(body).toMatchObject({ auto_assign_editor: false, require_technical_check_pass: true, editor_invitation_sla_days: 5, auto_invite_reviewers: true });
    expect(body).not.toHaveProperty("id");
    expect(await screen.findByText("Workflow policy saved.")).toBeInTheDocument();
  });
});

describe("sending to review when the technical check failed", () => {
  const manuscript = { id: 2, journal_id: 1, status: "desk_review", current_version_number: 1, current_review_round: 0, assigned_editor_id: 7, submitter_id: 9, co_authors: [] };
  const renderActions = (isChief) =>
    render(
      <MemoryRouter>
        <ManuscriptActions manuscript={manuscript} journal={{ workflow_config: { require_desk_review: true, min_reviewers: 2 } }} viewer={{ isEditor: true, isChief }} invitations={[]} reviews={[]} onChange={() => {}} />
      </MemoryRouter>
    );

  it("lets the Chief Editor override with a reason", async () => {
    manuscriptsApi.advanceToReview.mockRejectedValueOnce(apiError(409, "technical_check_failed")).mockResolvedValueOnce({});
    renderActions(true);
    fireEvent.click(screen.getByRole("button", { name: "Send to peer review" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send to review" }));
    const reason = await within(dialog).findByLabelText(/Reason for overriding/);
    expect(within(dialog).getByText(/technical check has not passed/)).toBeInTheDocument();
    fireEvent.change(reason, { target: { value: "Author name is in the acknowledgements only." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Override and send to review" }));
    await vi.waitFor(() => expect(manuscriptsApi.advanceToReview).toHaveBeenLastCalledWith(2, null, "Author name is in the acknowledgements only."));
  });

  it("tells a Handling Editor that only the Chief Editor can override", async () => {
    manuscriptsApi.advanceToReview.mockRejectedValueOnce(apiError(409, "technical_check_failed"));
    renderActions(false);
    fireEvent.click(screen.getByRole("button", { name: "Send to peer review" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send to review" }));
    expect(await within(dialog).findByText(/Only the Chief Editor can send this manuscript/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Send to review" })).toBeDisabled();
    expect(manuscriptsApi.advanceToReview).toHaveBeenCalledWith(2, null, null);
  });
});

describe("profile: availability, quotas and ORCID ([FE] 42)", () => {
  const renderProfile = (extra = {}) => {
    Object.assign(auth, { user: me, setUser: vi.fn(), editorJournals: [{ id: 1 }], isAdmin: false, ...extra });
    return render(<Profile />);
  };

  it("saves availability and the editor quotas", async () => {
    usersApi.updateMe.mockResolvedValue(me);
    renderProfile();
    fireEvent.click(screen.getByLabelText(/Available for new invitations/));
    fireEvent.change(screen.getByLabelText(/Manuscripts you handle per year/), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await vi.waitFor(() => expect(usersApi.updateMe).toHaveBeenCalled());
    expect(usersApi.updateMe.mock.calls[0][0]).toMatchObject({ is_available: false, annual_edit_quota: 25, max_active_edits: 10, annual_review_quota: 12, orcid: null });
  });

  it("does not show or send editing quotas to someone who is not an editor", async () => {
    usersApi.updateMe.mockResolvedValue(me);
    renderProfile({ editorJournals: [] });
    expect(screen.queryByLabelText(/Manuscripts you handle per year/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await vi.waitFor(() => expect(usersApi.updateMe).toHaveBeenCalled());
    expect(usersApi.updateMe.mock.calls[0][0]).not.toHaveProperty("annual_edit_quota");
  });

  it("checks an ORCID iD and shows a plain message when it is wrong", async () => {
    orcidApi.lookup.mockResolvedValueOnce({ orcid: "0000-0002-1825-0097", profile_url: "https://orcid.org/0000-0002-1825-0097", verified_online: false, affiliations: [], keywords: [] });
    orcidApi.lookup.mockRejectedValueOnce(apiError(422, "invalid_orcid"));
    renderProfile();
    const input = screen.getByPlaceholderText("0000-0000-0000-0000");
    fireEvent.change(input, { target: { value: "https://orcid.org/0000-0002-1825-0097" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("✓ Valid ORCID iD 0000-0002-1825-0097")).toBeInTheDocument();
    expect(input).toHaveValue("0000-0002-1825-0097");
    fireEvent.change(input, { target: { value: "0000-0002-1825-0098" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("This ORCID iD is not valid.")).toBeInTheDocument();
  });
});

describe("admin: user workload", () => {
  it("lets the System Admin change availability and quotas", async () => {
    Object.assign(auth, { user: { id: 1 } });
    adminUsersApi.list.mockResolvedValue({ items: [{ ...me, is_active: true, is_system_admin: false }], total: 1, page: 1, page_size: 20 });
    adminUsersApi.update.mockResolvedValue({});
    render(<AdminUsers />);
    fireEvent.click(await screen.findByRole("button", { name: "Workload" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByLabelText(/Available for new invitations/));
    fireEvent.change(within(dialog).getByLabelText(/Reviews per year/), { target: { value: "20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await vi.waitFor(() =>
      expect(adminUsersApi.update).toHaveBeenCalledWith(7, { is_available: false, max_active_reviews: 3, annual_review_quota: 20, max_active_edits: 10, annual_edit_quota: 40 })
    );
  });
});
