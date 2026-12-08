import { manuscriptsApi } from "../api/endpoints";
import { Card, Empty, ErrorAlert, Loading, StatusBadge, formatDate, useAsync } from "./ui";

// [FE] 37: Automated Technical Check (backend 10a). It runs on submit and resubmit for every new
// version; when the journal sets require_technical_check_pass, the latest report must pass before
// the manuscript can be sent to peer review.

const RULE_LABELS = {
  minimum_word_count: "Minimum word count",
  scholarly_structure: "Scholarly structure (abstract, introduction, conclusion, references)",
  metadata_completeness: "Metadata completeness (title, abstract, keywords)",
  corresponding_author: "Corresponding author",
  orcid_validity: "ORCID iDs are valid",
  double_anonymous_leak_check: "No author identity in the PDF (double-anonymous)",
};

export const ruleLabel = (rule) => RULE_LABELS[rule] || rule.replace(/_/g, " ");

export default function TechnicalChecksPanel({ manuscript: m, journal }) {
  const { data: reports, loading, error } = useAsync(() => manuscriptsApi.technicalChecks(m.id), [m.id, m.current_version_number]);
  const required = journal.workflow_config.require_technical_check_pass;
  const current = (reports || []).find((r) => r.version_number === m.current_version_number); // newest first

  if (loading) return <Loading />;
  return (
    <div className="stack">
      <ErrorAlert error={error} />
      <Card title="Automated technical check">
        <p className="muted small">
          Runs automatically when the manuscript is submitted or resubmitted. It checks length, structure, metadata, the corresponding author, ORCID iDs and,
          for double-anonymous journals, that the PDF does not reveal the authors.
        </p>
        {required ? (
          <div className={`alert small ${current?.status === "passed" ? "alert-success" : "alert-warn"}`}>
            This journal requires a passed technical check before peer review.{" "}
            {!current ? <strong>No check for v{m.current_version_number} yet.</strong> : <strong>Current version: {current.status}.</strong>}
          </div>
        ) : (
          <p className="muted small">A failed check is a warning for the editor; this journal does not block peer review on it.</p>
        )}
      </Card>
      {!reports ? null : reports.length === 0 ? (
        <Card><Empty>No technical check has run yet. It runs when the manuscript is submitted.</Empty></Card>
      ) : (
        reports.map((r) => (
          <section key={r.id} className="card">
            <header className="card-header">
              <div className="row wrap">
                <span className="version-tag">v{r.version_number}</span>
                <StatusBadge status={r.status} />
                {r.version_number === m.current_version_number && <span className="pill small">Current version</span>}
              </div>
              <span className="muted small">{formatDate(r.created_at)}</span>
            </header>
            <div className="card-body">
              <ul className="check-list">
                {r.checks.map((c) => (
                  <li key={c.rule} className={c.passed ? "ok" : "fail"}>
                    <span className="check-mark" aria-label={c.passed ? "passed" : "failed"}>{c.passed ? "✓" : "✗"}</span>
                    <span className="grow">
                      <strong>{ruleLabel(c.rule)}</strong>
                      <span className="muted small"> — {c.message}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
