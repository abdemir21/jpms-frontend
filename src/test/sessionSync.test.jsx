import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { SessionNotice } from "../components/SessionNotice";
import { REFRESH_KEY } from "../api/client";
import { usersApi, journalsApi } from "../api/endpoints";

// SCRUM-119: "Remember me" tokens are shared by all tabs through localStorage. When another tab
// logs out or logs in as someone else, this tab must follow at once and say so.

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    usersApi: { ...real.usersApi, me: vi.fn(), journalRoles: vi.fn() },
    journalsApi: { ...real.journalsApi, list: vi.fn() },
  };
});

const chief = { id: 2, email: "chief.cs@journal-platform.org", is_system_admin: false };
const editor = { id: 4, email: "editor.cs@journal-platform.org", is_system_admin: false };

function Who() {
  const { user } = useAuth();
  return <p>user: {user ? user.email : "none"}</p>;
}
const renderApp = () =>
  render(
    <AuthProvider>
      <SessionNotice />
      <Who />
    </AuthProvider>
  );

// What the browser does in the other tabs after one tab writes to localStorage.
const otherTab = (key) => act(async () => window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage })));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  journalsApi.list.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100 });
  usersApi.journalRoles.mockResolvedValue([]);
  localStorage.setItem("jpms.access_token", "a1");
  localStorage.setItem(REFRESH_KEY, "r1");
  usersApi.me.mockResolvedValue(chief);
});

describe("session shared between tabs", () => {
  it("logs out here when another tab logs out", async () => {
    renderApp();
    await screen.findByText(`user: ${chief.email}`);
    localStorage.clear();
    await otherTab(REFRESH_KEY);
    expect(screen.getByText("user: none")).toBeInTheDocument();
    expect(screen.getByText("You were logged out in another tab.")).toBeInTheDocument();
  });

  it("switches to the new account and warns when another tab logs in as someone else", async () => {
    renderApp();
    await screen.findByText(`user: ${chief.email}`);
    localStorage.setItem("jpms.access_token", "a2");
    localStorage.setItem(REFRESH_KEY, "r2");
    usersApi.me.mockResolvedValue(editor);
    await otherTab(REFRESH_KEY);
    await screen.findByText(`user: ${editor.email}`);
    expect(screen.getByText(/The account was changed in another tab\. You are now logged in as editor\.cs@/)).toBeInTheDocument();
  });

  it("stays quiet when another tab only refreshes the token of the same user", async () => {
    renderApp();
    await screen.findByText(`user: ${chief.email}`);
    localStorage.setItem(REFRESH_KEY, "r1-rotated");
    await otherTab(REFRESH_KEY);
    await waitFor(() => expect(usersApi.me).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText(`user: ${chief.email}`)).toBeInTheDocument();
  });

  it("ignores changes to other keys", async () => {
    renderApp();
    await screen.findByText(`user: ${chief.email}`);
    await otherTab("some.other.key");
    expect(usersApi.me).toHaveBeenCalledTimes(1);
  });
});
