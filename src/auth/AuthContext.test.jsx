import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "./AuthContext";
import { journalsApi, usersApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    usersApi: { ...real.usersApi, me: vi.fn(), journalRoles: vi.fn() },
    journalsApi: { ...real.journalsApi, list: vi.fn(), getWorkflow: vi.fn(), manuscripts: vi.fn() },
  };
});

const JOURNALS = [
  { id: 1, title: "Journal of Computing Systems" },
  { id: 2, title: "Open Biomedical Data Journal" },
  { id: 3, title: "Third Journal" },
];

function Probe() {
  const { user, loading, roleIn, editorJournals, chiefJournals } = useAuth();
  if (loading) return <p>loading</p>;
  if (!user) return <p>logged out</p>;
  return (
    <ul>
      {JOURNALS.map((j) => (
        <li key={j.id}>{`journal ${j.id}: ${roleIn(j.id) || "none"}`}</li>
      ))}
      <li>{`editor of: ${editorJournals.map((j) => j.id).join(",")}`}</li>
      <li>{`chief of: ${chiefJournals.map((j) => j.id).join(",")}`}</li>
    </ul>
  );
}

function login(me, roles) {
  localStorage.setItem("jpms.access_token", "test-token");
  usersApi.me.mockResolvedValue(me);
  usersApi.journalRoles.mockResolvedValue(roles);
  journalsApi.list.mockResolvedValue({ items: JOURNALS, total: JOURNALS.length, page: 1, page_size: 100 });
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
}

beforeEach(() => {
  journalsApi.getWorkflow.mockResolvedValue({});
  journalsApi.manuscripts.mockResolvedValue({ items: [], total: 0 });
});

describe("journal roles from GET /users/me/journal-roles ([FE] 16)", () => {
  it("uses the roles endpoint and keeps the highest editorial role per journal", async () => {
    login({ id: 5, is_system_admin: false }, [
      { journal_id: 1, journal_slug: "jcs", journal_title: "JCS", role: "reviewer" },
      { journal_id: 1, journal_slug: "jcs", journal_title: "JCS", role: "handling_editor" },
      { journal_id: 2, journal_slug: "obdj", journal_title: "OBDJ", role: "handling_editor" },
      { journal_id: 2, journal_slug: "obdj", journal_title: "OBDJ", role: "chief_editor" },
      { journal_id: 3, journal_slug: "third", journal_title: "Third", role: "author" },
    ]);
    expect(await screen.findByText("journal 1: handling_editor")).toBeInTheDocument();
    expect(screen.getByText("journal 2: chief_editor")).toBeInTheDocument();
    expect(screen.getByText("journal 3: none")).toBeInTheDocument();
    expect(screen.getByText("editor of: 1,2")).toBeInTheDocument();
    expect(screen.getByText("chief of: 2")).toBeInTheDocument();
  });

  it("no longer probes journal endpoints (no 403 errors in the console)", async () => {
    login({ id: 5, is_system_admin: false }, [{ journal_id: 1, journal_slug: "jcs", journal_title: "JCS", role: "chief_editor" }]);
    await screen.findByText("journal 1: chief_editor");
    expect(usersApi.journalRoles).toHaveBeenCalledTimes(1);
    expect(journalsApi.getWorkflow).not.toHaveBeenCalled();
    expect(journalsApi.manuscripts).not.toHaveBeenCalled();
  });

  it("treats System Admins as Chief Editor of every journal via is_system_admin", async () => {
    login({ id: 1, is_system_admin: true }, []);
    expect(await screen.findByText("journal 1: chief_editor")).toBeInTheDocument();
    expect(screen.getByText("journal 3: chief_editor")).toBeInTheDocument();
    expect(screen.getByText("chief of: 1,2,3")).toBeInTheDocument();
  });

  it("gives an author or reviewer no editorial roles", async () => {
    login({ id: 9, is_system_admin: false }, [{ journal_id: 1, journal_slug: "jcs", journal_title: "JCS", role: "author" }]);
    expect(await screen.findByText(/^editor of:\s*$/)).toBeInTheDocument();
    expect(screen.getByText("journal 1: none")).toBeInTheDocument();
  });
});
