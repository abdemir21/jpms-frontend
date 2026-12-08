import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import JournalAdmin from "./JournalAdmin";
import { journalsApi, usersApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    journalsApi: { ...real.journalsApi, get: vi.fn(), getWorkflow: vi.fn(), members: vi.fn(), emailTemplates: vi.fn() },
    usersApi: { ...real.usersApi, search: vi.fn() },
  };
});

const USERS = Array.from({ length: 10 }, (_, i) => ({ id: 100 + i, full_name: `Researcher ${i + 1}`, email: `r${i + 1}@uni.edu`, affiliation: "Uni" }));

beforeEach(() => {
  journalsApi.get.mockResolvedValue({ id: 1, title: "JCS" });
  journalsApi.getWorkflow.mockResolvedValue({ anonymity_mode: "double_anonymous", min_reviewers: 2, require_desk_review: true, require_plagiarism_check: false, desk_review_sla_days: 7, review_sla_days: 21, decision_sla_days: 7, revision_sla_days: 30, updated_at: "2026-12-01T00:00:00" });
  journalsApi.members.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20 });
  journalsApi.emailTemplates.mockResolvedValue([
    { event_type: "plagiarism_flagged", subject_template: "s", body_template: "b", is_active: true, customized: false, available_placeholders: [] },
    { event_type: "reviews_quorum_reached", subject_template: "s", body_template: "b", is_active: true, customized: false, available_placeholders: [] },
  ]);
  usersApi.search.mockImplementation(async ({ page, page_size }) => ({
    items: USERS.slice((page - 1) * page_size, page * page_size),
    total: USERS.length,
    page,
    page_size,
  }));
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/journal-admin/1"]}>
      <Routes>
        <Route path="/journal-admin/:journalId" element={<JournalAdmin />} />
      </Routes>
    </MemoryRouter>
  );

describe("user search when adding journal members ([FE] 15)", () => {
  it("shows results page by page with 'Show more'", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText("Search users"), { target: { value: "Researcher" } });
    expect(await screen.findByText("Researcher 8")).toBeInTheDocument();
    expect(screen.queryByText("Researcher 9")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show more (8 of 10)" }));
    expect(await screen.findByText("Researcher 10")).toBeInTheDocument();
    expect(usersApi.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: "Researcher", page: 2 }));
    expect(screen.queryByRole("button", { name: /Show more/ })).not.toBeInTheDocument();
  });

  it("asks for at least 2 characters before searching", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText("Search users"), { target: { value: "R" } });
    expect(screen.getByText("Type at least 2 characters.")).toBeInTheDocument();
    expect(usersApi.search).not.toHaveBeenCalled();
  });
});

describe("email template names", () => {
  it("names the Sprint 3 automation templates", async () => {
    renderPage();
    expect(await screen.findByText("Plagiarism flagged")).toBeInTheDocument();
    expect(screen.getByText("Required reviews completed")).toBeInTheDocument();
  });
});
