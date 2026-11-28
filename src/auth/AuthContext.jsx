import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { setAuthLostHandler, tokenStore } from "../api/client";
import { authApi, fetchAll, journalsApi, usersApi } from "../api/endpoints";

const AuthContext = createContext(null);

/**
 * Week 1 has no "my journal roles" endpoint, so editorial roles are detected by
 * probing RBAC-protected endpoints per journal:
 *   GET /journals/{id}/workflow-config -> 200 only for chief_editor (or admin)
 *   GET /journals/{id}/manuscripts     -> 200 for chief_editor / handling_editor
 * Reviewer/author capabilities need no probe: /review-invitations and
 * /manuscripts are always scoped to the current user.
 */
async function detectJournalRoles(user) {
  const journals = await fetchAll(journalsApi.list);
  const roles = {};
  if (user.is_system_admin) {
    journals.forEach((j) => (roles[j.id] = "chief_editor"));
    return { journals, roles };
  }
  await Promise.all(
    journals.map(async (j) => {
      try {
        await journalsApi.getWorkflow(j.id);
        roles[j.id] = "chief_editor";
        return;
      } catch {
        /* not chief */
      }
      try {
        await journalsApi.manuscripts(j.id, { page_size: 1 });
        roles[j.id] = "handling_editor";
      } catch {
        /* not an editor here */
      }
    })
  );
  return { journals, roles };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [journals, setJournals] = useState([]);
  const [journalRoles, setJournalRoles] = useState({});
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setJournalRoles({});
  }, []);

  const loadSession = useCallback(async () => {
    if (!tokenStore.access) {
      setLoading(false);
      return;
    }
    try {
      const me = await usersApi.me();
      const { journals: js, roles } = await detectJournalRoles(me);
      setUser(me);
      setJournals(js);
      setJournalRoles(roles);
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
