import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ManuscriptDetail from "./ManuscriptDetail";
import { decisionsApi, editorInvitationsApi, journalsApi, manuscriptsApi, reviewsApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    manuscriptsApi: { ...real.manuscriptsApi, get: vi.fn(), versions: vi.fn(), statusHistory: vi.fn() },
    journalsApi: { ...real.journalsApi, get: vi.fn() },
    reviewsApi: { ...real.reviewsApi, reviewsFor: vi.fn(), invitationsFor: vi.fn() },
    decisionsApi: { ...real.decisionsApi, list: vi.fn() },
    editorInvitationsApi: { ...real.editorInvitationsApi, forManuscript: vi.fn(), mine: vi.fn() },
  };
});

// Signed-in Chief Editor of journal 1 (user 2), unless a test changes it.
const auth = { user: { id: 2 }, isAdmin: false, isChiefOf: (id) => id === 1 };
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

const manuscript = (extra) => ({
  id: 3,
  journal_id: 1,
  title: "A manuscript",
  abstract: "Abstract",
  keywords: [],
  status: "under_review",
  submitter_id: 9,
  co_authors: [{ id: 1, user_id: 9, full_name: "Author", is_corresponding: true }],
  current_version_number: 1,
  current_review_round: 1,
  assigned_editor_id: 4,
  created_at: "2026-01-01T00:00:00",
  ...extra,
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/manuscripts/3"]}>
      <Routes>
        <Route path="/manuscripts/:manuscriptId" element={<ManuscriptDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  auth.isAdmin = false;
  journalsApi.get.mockResolvedValue({ id: 1, title: "JCS", workflow_config: { anonymity_mode: "double_anonymous", require_desk_review: true, min_reviewers: 2, require_plagiarism_check: false } });
  manuscriptsApi.versions.mockResolvedValue([]);
  manuscriptsApi.statusHistory.mockResolvedValue([]);
  reviewsApi.reviewsFor.mockResolvedValue([]);
  reviewsApi.invitationsFor.mockResolvedValue([]);
  decisionsApi.list.mockResolvedValue([]);
  editorInvitationsApi.forManuscript.mockResolvedValue([]);
  editorInvitationsApi.mine.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100 });
});

describe("editorial conflict of interest on the manuscript page", () => {
  it("gives a non-conflicted Chief Editor the editorial tabs", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript());
    renderPage();
    expect(await screen.findByRole("button", { name: "Plagiarism" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Invitations/ })).toBeInTheDocument();
    expect(screen.queryByText(/conflict of interest/)).not.toBeInTheDocument();
  });

  it("hides editorial actions from a Chief Editor who is the submitter", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript({ submitter_id: 2, co_authors: [{ id: 1, user_id: 2, full_name: "Chief" }] }));
    renderPage();
    expect(await screen.findByText(/conflict of interest/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plagiarism" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Invitations/ })).not.toBeInTheDocument();
    expect(reviewsApi.invitationsFor).not.toHaveBeenCalled();
  });

  it("also applies to a linked co-author", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript({ co_authors: [{ id: 1, user_id: 9 }, { id: 2, user_id: 2 }] }));
    renderPage();
    expect(await screen.findByText(/conflict of interest/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plagiarism" })).not.toBeInTheDocument();
  });

  it("does not restrict System Admins", async () => {
    auth.isAdmin = true;
    manuscriptsApi.get.mockResolvedValue(manuscript({ submitter_id: 2 }));
    renderPage();
    expect(await screen.findByRole("button", { name: "Plagiarism" })).toBeInTheDocument();
  });
});

describe("assigned editor in the Details card", () => {
  it("shows the editor's name, not the ID (SCRUM-85)", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript({ assigned_editor_name: "Dr. Handling Editor" }));
    renderPage();
    expect(await screen.findByText("Dr. Handling Editor")).toBeInTheDocument();
    expect(screen.queryByText(/Assigned editor ID/)).not.toBeInTheDocument();
  });

  it("shows Unassigned when there is no editor", async () => {
    manuscriptsApi.get.mockResolvedValue(manuscript({ assigned_editor_id: null, assigned_editor_name: null }));
    renderPage();
    expect(await screen.findByText("Unassigned")).toBeInTheDocument();
  });
});
