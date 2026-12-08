// [FE] 36: recommended reviewers / editors with COI warnings (answers QA's manual-invite question).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ManuscriptActions from "./ManuscriptActions";
import { journalsApi, manuscriptsApi, reviewsApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    journalsApi: { ...real.journalsApi, members: vi.fn() },
    manuscriptsApi: { ...real.manuscriptsApi, recommendedReviewers: vi.fn(), recommendedEditors: vi.fn(), assignEditor: vi.fn() },
    reviewsApi: { ...real.reviewsApi, invite: vi.fn() },
  };
});
const auth = { user: { id: 2, email: "chief@journal.org" } };
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

// Shaped like the real response for the seed manuscript "Deterministic Replay…" (8 Dec).
const rec = (user_id, full_name, affiliation, final_score, flags = [], extra = {}) => ({
  user_id,
  full_name,
  email: `u${user_id}@uni.edu`,
  affiliation,
  expertise_keywords: [],
  is_available: true,
  is_eligible: flags.length === 0,
  active_load: 0,
  max_active_load: 5,
  annual_load: 2,
  annual_quota: 24,
  quota_remaining: 22,
  topic_similarity_score: final_score,
  workload_score: 1,
  final_score,
  matched_keywords: ["serverless"],
  avg_response_days: 1.5,
  completion_rate: 1,
  coi_flags: flags,
  disqualification_reasons: flags.map((f) => `coi:${f}`),
  explanation: "",
  ...extra,
});
const RECS = [
  rec(7, "Liam O'Connor", "University of Alpha", 0.4402),
  rec(8, "Priya Patel", "Beta Institute", 0.2536),
  rec(11, "Nadia Kowalski", "Zeta Computing Institute", 0.607, ["prior_coauthorship"]),
  rec(10, "Owen Miller", "Delta State University", 0.5403, ["shared_affiliation"]),
  rec(9, "The Author", "Delta State University", 0.9, ["self_author_or_coauthor"]),
];
const member = (user_id, full_name, role = "reviewer") => ({ id: user_id, journal_id: 1, user_id, role, user: { id: user_id, email: `u${user_id}@uni.edu`, full_name, affiliation: null, is_active: true } });
const MEMBERS = [member(7, "Liam O'Connor"), member(8, "Priya Patel"), member(11, "Nadia Kowalski"), member(10, "Owen Miller"), member(9, "The Author"), member(12, "New Reviewer")];

const manuscript = { id: 2, journal_id: 1, status: "under_review", submitter_id: 9, co_authors: [], current_version_number: 1, current_review_round: 1, assigned_editor_id: 20 };

function openInvite() {
  render(
    <MemoryRouter>
      <ManuscriptActions manuscript={manuscript} journal={{ workflow_config: { min_reviewers: 2 } }} viewer={{ isEditor: true, isChief: true }} invitations={[]} reviews={[]} onChange={() => {}} />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole("button", { name: "Invite reviewer" }));
  return screen.findByRole("dialog");
}
const optionFor = (dialog, name) => within(dialog).getByRole("option", { name: new RegExp(name) });

beforeEach(() => {
  vi.clearAllMocks();
  manuscriptsApi.recommendedReviewers.mockResolvedValue(RECS);
  journalsApi.members.mockResolvedValue({ items: MEMBERS, total: MEMBERS.length, page: 1, page_size: 100 });
  reviewsApi.invite.mockResolvedValue({});
});

describe("invite reviewer with recommendations ([FE] 36)", () => {
  it("asks for conflicted candidates too and ranks eligible reviewers first", async () => {
    const dialog = await openInvite();
    await within(dialog).findByText(/Liam O'Connor/);
    expect(manuscriptsApi.recommendedReviewers).toHaveBeenCalledWith(2, { include_conflicted: true });
    const groups = within(dialog).getAllByRole("group").map((g) => g.getAttribute("label"));
    expect(groups[0]).toMatch(/Recommended/);
    const recommended = within(within(dialog).getAllByRole("group")[0]).getAllByRole("option").map((o) => o.textContent);
    expect(recommended[0]).toMatch(/Liam O'Connor.*44% match/);
    expect(recommended[1]).toMatch(/Priya Patel/);
  });

  it("shows the shared-affiliation and prior co-authorship warnings next to Owen and Nadia", async () => {
    const dialog = await openInvite();
    await within(dialog).findByText(/Owen Miller/);
    expect(optionFor(dialog, "Owen Miller")).toHaveTextContent("shared affiliation with an author");
    expect(optionFor(dialog, "Owen Miller")).toBeEnabled(); // manual invite stays a human override
    expect(optionFor(dialog, "Nadia Kowalski")).toHaveTextContent("prior co-authorship with an author");
  });

  it("requires a confirmation before inviting a flagged reviewer", async () => {
    const dialog = await openInvite();
    await within(dialog).findByText(/Owen Miller/);
    fireEvent.change(within(dialog).getByLabelText("Reviewer"), { target: { value: "10" } });
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/Potential conflict of interest/);
    const send = within(dialog).getByRole("button", { name: "Send invitation" });
    expect(send).toBeDisabled();
    fireEvent.click(within(dialog).getByLabelText(/I have checked this/));
    expect(send).toBeEnabled();
    fireEvent.click(send);
    await vi.waitFor(() => expect(reviewsApi.invite).toHaveBeenCalledWith(2, { reviewer_id: 10, due_at: null }));
  });

  it("does not ask for confirmation for a clean recommendation", async () => {
    const dialog = await openInvite();
    await within(dialog).findByText(/Liam O'Connor/);
    fireEvent.change(within(dialog).getByLabelText("Reviewer"), { target: { value: "7" } });
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Match 44% · keywords: serverless/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Send invitation" })).toBeEnabled();
  });

  it("blocks authors and keeps journal reviewers that were not ranked", async () => {
    const dialog = await openInvite();
    await within(dialog).findByText(/New Reviewer/);
    expect(optionFor(dialog, "The Author")).toBeDisabled();
    expect(optionFor(dialog, "New Reviewer")).toBeEnabled();
  });

  it("falls back to the member list when recommendations are not allowed (403)", async () => {
    manuscriptsApi.recommendedReviewers.mockRejectedValue(Object.assign(new Error("Forbidden"), { status: 403 }));
    const dialog = await openInvite();
    await within(dialog).findByText(/Owen Miller/);
    expect(within(dialog).queryAllByRole("group")).toHaveLength(0);
    expect(optionFor(dialog, "Liam O'Connor")).toBeEnabled();
  });
});

describe("assign editor with recommendations ([FE] 36)", () => {
  it("ranks recommended editors and keeps other editors selectable", async () => {
    manuscriptsApi.recommendedEditors.mockResolvedValue([rec(4, "David Chen", null, 0.35), rec(5, "Maya Lin", null, 0.3, [], { is_available: false, is_eligible: false, disqualification_reasons: ["unavailable"] })]);
    journalsApi.members.mockResolvedValue({
      items: [member(4, "David Chen", "handling_editor"), member(5, "Maya Lin", "handling_editor"), member(2, "Chief Self", "chief_editor")],
      total: 3,
      page: 1,
      page_size: 100,
    });
    render(
      <MemoryRouter>
        <ManuscriptActions manuscript={{ ...manuscript, status: "submitted", assigned_editor_id: null }} journal={{ workflow_config: { require_desk_review: true } }} viewer={{ isEditor: true, isChief: true }} invitations={[]} reviews={[]} onChange={() => {}} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Assign editor" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/David Chen/);
    expect(manuscriptsApi.recommendedEditors).toHaveBeenCalledWith(2, { include_conflicted: true });
    expect(optionFor(dialog, "David Chen")).toHaveTextContent("35% match");
    expect(optionFor(dialog, "Maya Lin")).toHaveTextContent("marked as unavailable");
    expect(optionFor(dialog, "Chief Self")).toBeEnabled();
  });
});
