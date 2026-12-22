import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { editorInvitationsApi, reviewsApi } from "../api/endpoints";
import { EDITOR_INVITATIONS_CHANGED } from "../pages/EditorInvitations";
import { ROLE_LABELS } from "./ui";
import Icon, { Wave } from "./icons";
import { NotificationBell } from "./notifications";
import { VerifyEmailBanner } from "../pages/AccountPages";
import { SessionNotice } from "./SessionNotice";

export function initials(name = "") {
  const clean = name.replace(/^(Dr\.|Prof\.)\s*/i, "").trim();
  const parts = clean.split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Header badge: the user's highest role across all journals (Admin > Chief > Handling > Reviewer > Author). */
export function useRoleLabel() {
  const { isAdmin, chiefJournals, editorJournals, isReviewer } = useAuth();
  if (isAdmin) return "Admin";
  if (chiefJournals.length) return ROLE_LABELS.chief_editor;
  if (editorJournals.length) return ROLE_LABELS.handling_editor;
  if (isReviewer) return ROLE_LABELS.reviewer;
  return ROLE_LABELS.author;
}

function NavItem({ to, icon, children, tag, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
      <Icon name={icon} />
      <span className="nav-ellipsis">{children}</span>
      {tag && <span className="nav-tag">{tag}</span>}
    </NavLink>
  );
}

export default function Layout({ children }) {
  const { user, logout, isAdmin, editorJournals, chiefJournals, roleIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const roleLabel = useRoleLabel();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState(0);
  const [editorPending, setEditorPending] = useState(0);
  const menuRef = useRef(null);

  useEffect(() => {
    setSideOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    reviewsApi
      .myInvitations({ status: "pending", page_size: 1 })
      .then((r) => setPending(r.total))
      .catch(() => setPending(0));
  }, [location.pathname]);

  // Pending editor invitations for anyone with an editorial role ([FE] 34).
  const hasEditorRole = editorJournals.length > 0 && !isAdmin;
  useEffect(() => {
    if (!hasEditorRole) return setEditorPending(0);
    const load = () =>
      editorInvitationsApi
        .mine({ status: "pending", page_size: 1 })
        .then((r) => setEditorPending(r.total))
        .catch(() => setEditorPending(0));
    load();
    window.addEventListener(EDITOR_INVITATIONS_CHANGED, load);
    return () => window.removeEventListener(EDITOR_INVITATIONS_CHANGED, load);
  }, [location.pathname, hasEditorRole]);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const signOut = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className={`app-shell ${sideOpen ? "side-open" : ""}`}>
      <aside className="sidebar">
        <Link to="/" className="brand">
          <span className="brand-icon"><Icon name="book" size={26} strokeWidth={1.6} /></span>
          <span className="brand-title">Journal Publishing System</span>
        </Link>

        <nav className="side-nav">
          <NavItem to="/dashboard" icon="home">Dashboard</NavItem>
          <NavItem to="/manuscripts" icon="file" end>My Submissions</NavItem>
          <NavItem to="/journals" icon="layers">Journals</NavItem>
          <NavItem to="/articles" icon="book">Published articles</NavItem>
          <NavItem to="/reviews" icon="users" tag={pending > 0 ? pending : null}>Reviews</NavItem>

          {editorJournals.length > 0 && (
            <>
              <div className="nav-section">Submissions</div>
              {!isAdmin && <NavItem to="/editor-invitations" icon="mail" tag={editorPending > 0 ? editorPending : null}>Editor invitations</NavItem>}
              {editorJournals.map((j) => (
                <NavItem key={j.id} to={`/editorial/${j.id}`} icon="inbox" tag={roleIn(j.id) === "chief_editor" ? "Chief" : null}>
                  {j.title}
                </NavItem>
              ))}
            </>
          )}

          {chiefJournals.length > 0 && (
            <>
              <div className="nav-section">Settings</div>
              {chiefJournals.map((j) => (
                <NavItem key={j.id} to={`/journal-admin/${j.id}`} icon="settings">{j.title}</NavItem>
              ))}
            </>
          )}

          {isAdmin && (
            <>
              <div className="nav-section">Administration</div>
              <NavItem to="/admin/users" icon="users">Users</NavItem>
              <NavItem to="/admin/journals" icon="book">Manage Journals</NavItem>
              <NavItem to="/admin/email-logs" icon="mail">Email Log</NavItem>
            </>
          )}

          <div className="nav-divider" />
          <NavItem to="/notifications" icon="bell">Notifications</NavItem>
          <NavItem to="/profile" icon="user">Profile</NavItem>
          <button className="nav-link" onClick={signOut}>
            <Icon name="logout" />
            <span>Logout</span>
          </button>
        </nav>
        <Wave className="sidebar-wave" />
      </aside>
      <div className="side-scrim" onClick={() => setSideOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setSideOpen(true)} aria-label="Open menu">
            <Icon name="menu" size={20} />
          </button>
          <form
            className="top-search"
            onSubmit={(e) => {
              e.preventDefault();
              navigate(`/journals${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ""}`);
            }}
          >
            <Icon name="search" size={16} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search journals…" aria-label="Search journals" />
          </form>
          <div className="topbar-right">
            <NotificationBell userId={user.id} />
            <div className="user-menu" ref={menuRef}>
              <button className="user-trigger" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen}>
                <span className="avatar">{initials(user.full_name)}</span>
                <span className="user-trigger-role">{roleLabel}</span>
                <Icon name="chevronDown" size={16} />
              </button>
              {menuOpen && (
                <div className="dropdown">
                  <div className="dropdown-head">
                    <div className="user-name">{user.full_name}</div>
                    <div className="muted small">{user.email}</div>
                  </div>
                  <Link to="/profile" className="dropdown-item"><Icon name="user" size={16} /> Profile</Link>
                  <button className="dropdown-item" onClick={signOut}><Icon name="logout" size={16} /> Logout</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content">
          <SessionNotice />
          <VerifyEmailBanner />
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
