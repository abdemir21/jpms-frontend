import { Link } from "react-router-dom";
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
  // Research-integrity advisory checks (backend 14d): never block the gate.
  methodology_and_reproducibility: "Methodology and data/code availability",
  statistical_sanity: "Statistical sanity (p-values, percentages)",
  text_integrity_anomalies: "Text integrity (hidden characters, tortured phrases)",
  prior_rejected_resubmission: "Not a resubmission of a rejected manuscript",
};

export const ruleLabel = (rule) => RULE_LABELS[rule] || rule.replace(/_/g, " ");

/** severity "error" rules decide pass/fail; "warning" and "info" are advisory only. */
export const isAdvisory = (c) => c.severity && c.severity !== "error";

function checkMark(c) {
  if (!isAdvisory(c)) return c.passed ? ["✓", "ok", "passed"] : ["✗", "fail", "failed"];
  if (!c.passed || c.severity === "warning") return ["⚠", "warn", "advisory warning"];
  return ["ℹ", "info", "advisory note"];
}

function CheckItem({ c }) {
  const [mark, cls, label] = checkMark(c);
  return (
    <li className={cls}>
      <span className="check-mark" aria-label={label}>{mark}</span>
      <span className="grow">
        <strong>{ruleLabel(c.rule)}</strong>
        <span className="muted small"> — {c.message}</span>
      </span>
    </li>
  );
}

/** Highlighted warning when the PDF closely matches a manuscript this journal rejected before. */
function PriorRejectionWarning({ check }) {
  if (!check || check.passed) return null;
  const d = check.details || {};
  return (
    <div className="alert alert-warn small" role="alert">
      <strong>Possible resubmission of a rejected manuscript.</strong> {check.message}
      {d.prior_rejected_manuscript_id && (
        <>
          {" "}
          <Link to={`/manuscripts/${d.prior_rejected_manuscript_id}`}>Open manuscript #{d.prior_rejected_manuscript_id}</Link>
        </>
      )}
    </div>
  );
}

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
          for double-anonymous journals, that the PDF does not reveal the authors. Research-integrity checks (methodology, statistics, text anomalies and
          resubmission of a rejected manuscript) are <strong>advisory</strong>: ⚠ and ℹ never fail the check.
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
            <div className="card-body stack">
              <PriorRejectionWarning check={r.checks.find((c) => c.rule === "prior_rejected_resubmission")} />
              <ul className="check-list">
                {r.checks.filter((c) => !isAdvisory(c)).map((c) => <CheckItem key={c.rule} c={c} />)}
              </ul>
              {r.checks.some(isAdvisory) && (
                <>
                  <h4 className="check-group">Research-integrity checks (advisory)</h4>
                  <ul className="check-list">
                    {r.checks.filter(isAdvisory).map((c) => <CheckItem key={c.rule} c={c} />)}
                  </ul>
                </>
              )}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
