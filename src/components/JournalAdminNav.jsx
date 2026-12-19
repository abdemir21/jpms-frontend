import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

/** Sub-navigation shared by the Chief Editor's journal pages (settings, issues, analytics, APC). */
export default function JournalAdminNav({ journal }) {
  const auth = useAuth();
  // Pages are reached by Chief Editors (all tabs) and Handling Editors (issues, reviewer statistics).
  const chief = auth?.isChiefOf ? auth.isChiefOf(journal.id) : true;
  const base = `/journal-admin/${journal.id}`;
  const cls = ({ isActive }) => (isActive ? "active" : "");
  return (
    <nav className="tabs" aria-label="Journal management">
      {chief && <NavLink to={base} end className={cls}>Settings & team</NavLink>}
      <NavLink to={`${base}/issues`} className={cls}>Volumes & issues</NavLink>
      {chief && <NavLink to={`${base}/analytics`} className={cls}>Analytics</NavLink>}
      <NavLink to={`${base}/reviewers`} className={cls}>Reviewer statistics</NavLink>
      {chief && journal.apc_enabled && <NavLink to={`${base}/apc`} className={cls}>APC invoices</NavLink>}
    </nav>
  );
}
