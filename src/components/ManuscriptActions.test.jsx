import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ManuscriptActions from "./ManuscriptActions";
import { journalsApi } from "../api/endpoints";

// Keep the real fetchAll helper; only the members request is replaced.
vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  // Recommendations are unavailable by default, so these tests cover the member-list fallback.
  const none = () => vi.fn().mockRejectedValue(Object.assign(new Error("Forbidden"), { status: 403 }));
  return {
    ...real,
    journalsApi: { ...real.journalsApi, members: vi.fn() },
    manuscriptsApi: { ...real.manuscriptsApi, recommendedReviewers: none(), recommendedEditors: none() },
  };
});

const member = (id, user_id, role, full_name, is_active = true) => ({
  id,
  journal_id: 1,
  user_id,
  role,
  assigned_by_id: 1,
  created_at: "2026-01-01T00:00:00",
  user: { id: user_id, email: `u${user_id}@uni.edu`, full_name, affiliation: null, is_active },
});

const MEMBERS = [
  member(1, 10, "reviewer", "Active Reviewer"),
  member(2, 11, "reviewer", "Inactive Reviewer", false),
  member(3, 12, "reviewer", "Declined Before"),
  member(4, 13, "reviewer", "Pending Already"),
  member(5, 14, "reviewer", "Expired Before"),
  member(6, 15, "reviewer", "Cancelled Before"),
  member(7, 9, "reviewer", "The Author"),
  member(8, 20, "handling_editor", "Active Editor"),
  member(9, 21, "handling_editor", "Inactive Editor", false),
  member(10, 9, "handling_editor", "The Author As Editor"),
];

const journal = { workflow_config: { require_desk_review: true, min_reviewers: 2 } };
const manuscript = (status, extra = {}) => ({
  id: 1,
  journal_id: 1,
  status,
  submitter_id: 9,
  co_authors: [{ id: 1, user_id: 9, full_name: "The Author" }],
  current_version_number: 1,
  current_review_round: 1,
  assigned_editor_id: 20,
  ...extra,
});

function renderActions({ status = "under_review", viewer, invitations = [] }) {
  return render(
    <MemoryRouter>
      <ManuscriptActions manuscript={manuscript(status)} journal={journal} viewer={viewer} invitations={invitations} reviews={[]} onChange={() => {}} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  journalsApi.members.mockImplementation(async (_journalId, params = {}) => {
    const items = params.role ? MEMBERS.filter((m) => m.role === params.role) : MEMBERS;
    return { items, total: items.length, page: 1, page_size: 100 };
  });
});

describe("Withdraw button ([FE] 12)", () => {
  const author = { isOwner: true, isEditor: false, isChief: false };
  const allowed = ["draft", "submitted", "desk_review", "under_review", "revision_requested", "accepted"];
  const blocked = ["production", "published", "rejected", "withdrawn"];

  it.each(allowed)("is offered to the author in %s", (status) => {
    renderActions({ status, viewer: author });
    expect(screen.getByRole("button", { name: "Withdraw" })).toBeInTheDocument();
  });

  it.each(blocked)("is not offered in %s (backend does not allow it)", (status) => {
    renderActions({ status, viewer: author });
    expect(screen.queryByRole("button", { name: "Withdraw" })).not.toBeInTheDocument();
  });
});

describe("Invite reviewer dialog ([FE] 12, [FE] 14, conflict of interest)", () => {
  const editor = { isOwner: false, isEditor: true, isChief: false };
  const invitations = [
    { id: 1, reviewer_id: 12, review_round: 1, status: "declined" },
    { id: 2, reviewer_id: 13, review_round: 1, status: "pending" },
    { id: 3, reviewer_id: 14, review_round: 1, status: "expired" },
    { id: 4, reviewer_id: 15, review_round: 1, status: "cancelled" },
  ];

  async function openInvite() {
    renderActions({ viewer: editor, invitations });
    fireEvent.click(screen.getByRole("button", { name: "Invite reviewer" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/Active Reviewer/);
    return dialog;
  }
  const option = (dialog, name) => within(dialog).queryByRole("option", { name: new RegExp(name) });

  it("lets a Handling Editor pick from the reviewer list (no user ID field)", async () => {
    const dialog = await openInvite();
    expect(journalsApi.members).toHaveBeenCalledWith(1, expect.objectContaining({ role: "reviewer" }));
    expect(within(dialog).queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(option(dialog, "Active Reviewer")).toBeEnabled();
  });

  it("hides deactivated reviewers", async () => {
    const dialog = await openInvite();
    expect(option(dialog, "Inactive Reviewer")).toBeNull();
  });

  it("allows re-inviting after declined, expired or cancelled invitations", async () => {
    const dialog = await openInvite();
    expect(option(dialog, "Declined Before")).toBeEnabled();
    expect(option(dialog, "Expired Before")).toBeEnabled();
    expect(option(dialog, "Cancelled Before")).toBeEnabled();
  });

  it("keeps a reviewer with a pending invitation blocked", async () => {
    const dialog = await openInvite();
    expect(option(dialog, "Pending Already")).toBeDisabled();
    expect(option(dialog, "Pending Already")).toHaveTextContent("already invited");
  });

  it("marks the manuscript's own author as a conflict of interest", async () => {
    const dialog = await openInvite();
    expect(option(dialog, "The Author")).toBeDisabled();
    expect(option(dialog, "The Author")).toHaveTextContent("conflict of interest");
  });

  it("falls back to a user ID field if the member list is forbidden", async () => {
    journalsApi.members.mockRejectedValue(Object.assign(new Error("Forbidden"), { status: 403 }));
    renderActions({ viewer: editor, invitations });
    fireEvent.click(screen.getByRole("button", { name: "Invite reviewer" }));
    expect(await screen.findByRole("spinbutton")).toBeInTheDocument();
  });
});

describe("Assign editor dialog", () => {
  it("hides deactivated editors and disables the author", async () => {
    renderActions({ viewer: { isOwner: false, isEditor: true, isChief: true } });
    fireEvent.click(screen.getByRole("button", { name: "Reassign editor" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/Active Editor/);
    expect(within(dialog).queryByRole("option", { name: /Inactive Editor/ })).toBeNull();
    expect(within(dialog).getByRole("option", { name: /The Author As Editor/ })).toBeDisabled();
    expect(within(dialog).getByRole("option", { name: /Active Editor/ })).toBeEnabled();
  });
});
