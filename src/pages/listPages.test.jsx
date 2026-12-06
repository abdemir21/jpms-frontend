import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Journals from "./Journals";
import MyManuscripts from "./MyManuscripts";
import ReviewInvitations from "./ReviewInvitations";
import AdminUsers from "./AdminUsers";
import AdminJournals from "./AdminJournals";

// Every list request fails as if the backend were unreachable.
vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  const fail = () => vi.fn().mockRejectedValue(Object.assign(new Error("Cannot reach the backend"), { code: "network_error" }));
  return {
    ...real,
    journalsApi: { ...real.journalsApi, list: fail() },
    manuscriptsApi: { ...real.manuscriptsApi, mine: fail() },
    reviewsApi: { ...real.reviewsApi, myInvitations: fail() },
    adminUsersApi: { ...real.adminUsersApi, list: fail() },
    adminJournalsApi: { ...real.adminJournalsApi, list: fail() },
  };
});

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: 1, full_name: "Admin" }, journals: [], refreshSession: vi.fn() }),
}));

describe("list pages when a request fails ([FE] 12)", () => {
  it.each([
    ["Journals", Journals],
    ["My submissions", MyManuscripts],
    ["Review invitations", ReviewInvitations],
    ["Admin users", AdminUsers],
    ["Admin journals", AdminJournals],
  ])("%s shows the error instead of crashing", async (_name, Page) => {
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the backend");
  });
});
