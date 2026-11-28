import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ROLE_LABELS } from "./ui";

export default function Layout() {
  const { user, logout, isAdmin, editorJournals, chiefJournals, roleIn } = useAuth();
  const navigate = useNavigate();

  const link = (to, label) => (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
      {label}
    </NavLink>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">J</div>
          <div>
            <div className="brand-title">JPMS</div>
            <div className="brand-sub">Journal Publishing</div>
          </div>
        </div>

        <nav>
          <div className="nav-section">General</div>
          {link("/", "Dashboard")}
          {link("/journals", "Journals")}

          <div className="nav-section">Author</div>
          {link("/manuscripts", "My submissions")}
          {link("/manuscripts/new", "New submission")}

          <div className="nav-section">Reviewer</div>
          {link("/reviews", "Review invitations")}

          {editorJournals.length > 0 && (
            <>
              <div className="nav-section">Editorial</div>
              {editorJournals.map((j) => (
                <NavLink key={j.id} to={`/editorial/${j.id}`} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
                  <span className="nav-ellipsis">{j.title}</span>
                  <span className="nav-tag">{roleIn(j.id) === "chief_editor" ? "Chief" : "Editor"}</span>
                </NavLink>
              ))}
            </>
          )}

          {chiefJournals.length > 0 && (
            <>
              <div className="nav-section">Journal settings</div>
              {chiefJournals.map((j) => (
                <NavLink key={j.id} to={`/journal-admin/${j.id}`} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
                  <span className="nav-ellipsis">{j.title}</span>
                </NavLink>
              ))}
            </>
          )}

          {isAdmin && (
            <>
              <div className="nav-section">System admin</div>
              {link("/admin/users", "Users")}
              {link("/admin/journals", "Manage journals")}
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <NavLink to="/profile" className="user-chip">
            <div className="avatar">{user.full_name.replace(/^(Dr\.|Prof\.)\s*/, "").charAt(0)}</div>
            <div className="user-chip-text">
              <div className="user-name">{user.full_name}</div>
              <div className="user-role">
                {isAdmin ? "System Admin" : editorJournals.length ? ROLE_LABELS[roleIn(editorJournals[0].id)] : "Author / Reviewer"}
              </div>
            </div>
          </NavLink>
          <button
            className="btn btn-ghost btn-block"
            onClick={() => {
              logout();
              navigate("/login");
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
