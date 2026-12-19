import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Icon from "./icons";

// On the home page the section links scroll in place; elsewhere they go back to the home page first.
const sectionHref = (onHome, id) => (onHome ? `#${id}` : `/#${id}`);

export function PublicHeader({ onHome = false }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const onJournals = pathname.startsWith("/journals");
  const onArticles = pathname.startsWith("/articles");
  return (
    <header className="public-nav">
      <Link to="/" className="public-brand">
        <Icon name="book" size={24} strokeWidth={1.6} /> Journal Publishing System
      </Link>
      <nav className="public-links">
        <Link to="/" className={onHome ? "active" : ""}>Home</Link>
        <Link to="/journals" className={onJournals ? "active" : ""}>Journals</Link>
        <Link to="/articles" className={onArticles ? "active" : ""}>Articles</Link>
        <a href={sectionHref(onHome, "about")}>About</a>
      </nav>
      <div className="row">
        {user ? (
          <Link to="/dashboard" className="btn btn-primary">Go to Dashboard</Link>
        ) : (
          <>
            <Link to="/login" className="btn btn-outline">Login</Link>
            <Link to="/register" className="btn btn-primary">Register</Link>
          </>
        )}
      </div>
    </header>
  );
}

export function PublicFooter({ onHome = false }) {
  return (
    <footer className="public-footer">
      <span className="public-brand light">
        <Icon name="book" size={20} strokeWidth={1.6} /> Journal Publishing System
      </span>
      <nav>
        <Link to="/">Home</Link>
        <span>|</span>
        <Link to="/journals">Journals</Link>
        <span>|</span>
        <Link to="/articles">Articles</Link>
        <span>|</span>
        <a href={sectionHref(onHome, "about")}>About</a>
      </nav>
      <span>© {new Date().getFullYear()} Journal Publishing System</span>
    </footer>
  );
}

/** Page frame for visitors who are not logged in: public top menu + footer. */
export default function PublicShell({ children }) {
  return (
    <div className="public" id="top">
      <PublicHeader />
      <main className="public-main">{children}</main>
      <PublicFooter />
    </div>
  );
}
