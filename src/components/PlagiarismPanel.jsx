import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { plagiarismApi } from "../api/endpoints";
import { Card, Empty, ErrorAlert, Loading, StatusBadge, formatDate, useAsync } from "./ui";

const SCOPE_LABELS = {
  same_journal: "Same journal",
  published_repository: "Published article",
  cross_journal_unpublished: "Another journal (unpublished)",
};

// Thresholds used by the backend (plagiarism_service): >= 15% flagged, >= 30% high similarity.
const LEGEND = "Clean below 15% · Flagged from 15% · High similarity from 30%";

/**
 * Plagiarism screening for editors with editorial access to the manuscript
 * (assigned Handling Editor, non-conflicted Chief Editor, or System Admin).
 */
export default function PlagiarismPanel({ manuscript: m, journal }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data: reports, loading, error: loadError, reload } = useAsync(() => plagiarismApi.listForManuscript(m.id), [m.id]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await plagiarismApi.run(m.id, m.current_version_number);
      await reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  // The backend only lets editorial users open another manuscript (403 otherwise), so a matched source
  // is a link only for System Admins and Chief Editors of the source's journal; others see the title only.
  const { isAdmin, isChiefOf } = useAuth() || {};
  const canOpen = (source) => !!source.matched_manuscript_id && (isAdmin || (source.journal_id != null && !!isChiefOf?.(source.journal_id)));

  const required = journal.workflow_config.require_plagiarism_check;
  const current = (reports || []).find((r) => r.version_number === m.current_version_number);

  return (
    <div className="stack">
      <Card
        title="Plagiarism screening"
        actions={
          m.current_version_number > 0 && (
            <button className="btn btn-primary btn-small" onClick={run} disabled={busy}>
              {busy ? "Checking…" : `Run check on v${m.current_version_number}`}
            </button>
          )
        }
      >
        <ErrorAlert error={error || loadError} onClose={() => setError(null)} />
        {required ? (
          <div className={`alert ${current && current.status !== "high_similarity" ? "alert-success" : "alert-warn"} small`}>
            This journal requires a plagiarism check before acceptance: the latest report for the current version (v{m.current_version_number}) must exist and must not
            show high similarity.{" "}
            {!current ? <strong>No report for v{m.current_version_number} yet.</strong> : <strong>Current status: {current.status.replace("_", " ")}.</strong>}
          </div>
        ) : (
          <p className="muted small">Plagiarism checks are optional for this journal.</p>
        )}
        <p className="muted small">The check compares the extracted PDF text with other submitted and published manuscripts on the platform. {LEGEND}.</p>
        {m.current_version_number === 0 && <Empty>Upload a PDF before running a plagiarism check.</Empty>}
      </Card>

      {loading ? (
        <Loading />
      ) : !reports ? null : reports.length === 0 ? (
        <Card><Empty>No plagiarism reports yet.</Empty></Card>
      ) : (
        reports.map((r) => <ReportCard key={r.id} report={r} isCurrent={r.version_number === m.current_version_number} canOpen={canOpen} />)
      )}
    </div>
  );
}

function ReportCard({ report: r, isCurrent, canOpen }) {
  return (
    <section className="card plagiarism-report">
      <header className="card-header">
        <div className="row wrap">
          <span className="version-tag">v{r.version_number}</span>
          <StatusBadge status={r.status} />
          {isCurrent && <span className="pill small">Current version</span>}
        </div>
        <span className="muted small">{formatDate(r.created_at)}</span>
      </header>
      <div className="card-body stack">
        <div className="similarity">
          <div className="similarity-value">{r.similarity_score.toFixed(1)}%</div>
          <div className="grow">
            <div className="score-bar"><span className={`sim-${r.status}`} style={{ width: `${Math.min(100, r.similarity_score)}%` }} /></div>
            <div className="muted small">Highest similarity to another manuscript</div>
          </div>
        </div>
        {r.potential_double_submission && (
          <div className="alert alert-error small">
            Possible double submission: this text closely matches a manuscript that is still under consideration in another journal.
          </div>
        )}
        {r.matched_sources.length === 0 ? (
          <p className="muted small">No matching sources found.</p>
        ) : (
          <div className="stack-sm">
            <h4>Matched sources ({r.matched_sources.length})</h4>
            {r.matched_sources.map((s, i) => (
              <details key={i} className="match">
                <summary>
                  <span className="grow">
                    {canOpen(s) ? <Link to={`/manuscripts/${s.matched_manuscript_id}`}>{s.title}</Link> : s.title}
                    {s.matched_version_number ? <span className="muted small"> · v{s.matched_version_number}</span> : null}
                  </span>
                  <span className="pill small">{SCOPE_LABELS[s.source_scope] || s.source_scope}</span>
                  <strong>{s.similarity_score.toFixed(1)}%</strong>
                </summary>
                {s.matched_excerpts.length === 0 ? (
                  <p className="muted small">No excerpts shown for this source.</p>
                ) : (
                  <ul className="excerpts">
                    {s.matched_excerpts.map((x, j) => <li key={j}>“{x}”</li>)}
                  </ul>
                )}
              </details>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
