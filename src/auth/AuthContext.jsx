import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { setAuthLostHandler, tokenStore } from "../api/client";
import { authApi, fetchAll, journalsApi, usersApi } from "../api/endpoints";

const AuthContext = createContext(null);

// Higher number wins when a user holds several roles in the same journal.
const EDITORIAL_RANK = { chief_editor: 2, handling_editor: 1 };

/**
 * Roles come from GET /users/me/journal-roles (one row per journal role).
 * `roles` keeps the highest editorial role per journal (used for editor pages);
 * `reviewerJournalIds` lists journals where the user is a reviewer (used for the role badge).
 * System Admins get only their real memberships from that endpoint, so they are
 * still treated as Chief Editor of every journal via is_system_admin.
 */
async function loadJournalRoles(user) {
  const [journals, rows] = await Promise.all([fetchAll(journalsApi.list), user.is_system_admin ? [] : usersApi.journalRoles()]);
  const roles = {};
  const reviewerJournalIds = [];
  if (user.is_system_admin) {
    journals.forEach((j) => (roles[j.id] = "chief_editor"));
    return { journals, roles, reviewerJournalIds };
  }
  rows.forEach(({ journal_id, role }) => {
    if (role === "reviewer" && !reviewerJournalIds.includes(journal_id)) reviewerJournalIds.push(journal_id);
    if (!EDITORIAL_RANK[role]) return;
    if (!roles[journal_id] || EDITORIAL_RANK[role] > EDITORIAL_RANK[roles[journal_id]]) roles[journal_id] = role;
  });
  return { journals, roles, reviewerJournalIds };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [journals, setJournals] = useState([]);
  const [journalRoles, setJournalRoles] = useState({});
  const [reviewerJournalIds, setReviewerJournalIds] = useState([]);
  const [loading, setLoading] = useState(true);

  // Revokes the refresh token on the server (POST /auth/logout), best-effort: the local
  // session is cleared at once even if the backend cannot be reached.
  const logout = useCallback(() => {
    const refresh = tokenStore.refresh;
    if (refresh) authApi.logout(refresh).catch(() => {});
    tokenStore.clear();
    setUser(null);
    setJournalRoles({});
    setReviewerJournalIds([]);
  }, []);

  const loadSession = useCallback(async () => {
    if (!tokenStore.access) {
      setLoading(false);
      return;
    }
    try {
      const me = await usersApi.me();
      const { journals: js, roles, reviewerJournalIds: rj } = await loadJournalRoles(me);
      setUser(me);
      setJournals(js);
      setJournalRoles(roles);
      setReviewerJournalIds(rj);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    setAuthLostHandler(logout);
    loadSession();
  }, [loadSession, logout]);

  const login = async (email, password, remember = true) => {
    const tokens = await authApi.login({ email, password });
    tokenStore.set(tokens, remember);
    setLoading(true);
    await loadSession();
  };

  const isAdmin = !!user?.is_system_admin;
  const roleIn = (journalId) => (isAdmin ? "chief_editor" : journalRoles[journalId] || null);
  const isChiefOf = (journalId) => roleIn(journalId) === "chief_editor";
  const isEditorOf = (journalId) => !!roleIn(journalId);
  const editorJournals = journals.filter((j) => isEditorOf(j.id));
  const chiefJournals = journals.filter((j) => isChiefOf(j.id));
  const isReviewer = reviewerJournalIds.length > 0;

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        logout,
        refreshSession: loadSession,
        journals,
        isAdmin,
        roleIn,
        isChiefOf,
        isEditorOf,
        editorJournals,
        chiefJournals,
        isReviewer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
