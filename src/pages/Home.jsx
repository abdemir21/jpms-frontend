import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { journalsApi } from "../api/endpoints";
import { Empty, Loading, useAsync } from "../components/ui";
import Icon, { BookIllustration } from "../components/icons";

const FEATURES = [
  ["upload", "Submit", "Easily upload your article.", "f-purple"],
  ["users", "Review", "Get your work peer-reviewed.", "f-blue"],
  ["checkCircle", "Publish", "Have your article published.", "f-green"],
  ["book", "Read", "Access published articles freely.", "f-peach"],
];

export default function Home() {
  const { user } = useAuth();
  const { data, loading, error } = useAsync(() => journalsApi.list({ page_size: 5 }), []);
  // Logged-in visitors go straight to their panel; others are asked to log in first.
  const start = user ? "/dashboard" : "/login";
  const submitTo = user ? "/manuscripts/new" : "/login";

  return (
    <div className="public" id="top">
      <header className="public-nav">
        <Link to="/" className="public-brand">
          <Icon name="book" size={24} strokeWidth={1.6} /> Journal Publishing System
        </Link>
        <nav className="public-links">
          <a href="#top" className="active">Home</a>
          <a href="#journals">Journals</a>
          <a href="#about">About</a>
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

      <main className="public-main">
        <section className="hero">
          <div className="hero-text">
            <h1>
              Publish, Review, and Share
              <br />
              <span className="accent">Academic Research</span>
            </h1>
            <p>A simple and reliable platform for submitting, reviewing and publishing academic articles.</p>
            <div className="row wrap">
              <Link to={submitTo} className="btn btn-primary btn-lg">
                <Icon name="fileCheck" /> Submit an Article
              </Link>
              <a href="#journals" className="btn btn-outline btn-lg">
                <Icon name="book" /> Browse Journals
              </a>
            </div>
          </div>
          <BookIllustration className="hero-illus" />
        </section>

        <section className="features" id="about">
          {FEATURES.map(([icon, title, text, tone]) => (
            <div key={title} className={`feature ${tone}`}>
              <Icon name={icon} size={26} />
              <div>
                <div className="feature-title">{title}</div>
                <div className="feature-text">{text}</div>
              </div>
            </div>
          ))}
        </section>

        <section className="card" id="journals">
          <header className="card-header">
            <h3>Our Journals</h3>
            <Link to={user ? "/journals" : start} className="view-all">View All <Icon name="arrowRight" size={14} /></Link>
          </header>
          <div className="card-body">
            {loading ? (
              <Loading />
            ) : error || !data.items.length ? (
              <Empty>No journals available yet.</Empty>
            ) : (
              <ul className="article-list">
                {data.items.map((j) => (
                  <li key={j.id}>
                    <span className="article-icon"><Icon name="file" /></span>
                    <div className="grow">
                      <div className="article-title">{j.title}</div>
                      <div className="muted small">
                        {[j.publisher_name, j.issn && `ISSN ${j.issn}`].filter(Boolean).join(" · ") || j.slug}
                      </div>
                    </div>
                    <Link to={`/journals/${j.id}`} className="btn btn-outline btn-small">View</Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>

      <footer className="public-footer">
        <span className="public-brand light">
          <Icon name="book" size={20} strokeWidth={1.6} /> Journal Publishing System
        </span>
        <nav>
          <a href="#top">Home</a>
          <span>|</span>
          <a href="#journals">Journals</a>
          <span>|</span>
          <a href="#about">About</a>
        </nav>
        <span>© {new Date().getFullYear()} Journal Publishing System</span>
      </footer>
    </div>
  );
}
