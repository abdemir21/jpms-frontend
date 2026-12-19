import { useState } from "react";
import { referenceChecksApi } from "../api/endpoints";
import { Card, Empty, ErrorAlert, Loading, StatusBadge, SuccessAlert, formatDate, useAsync } from "./ui";

// Reference validation (backend 13g): in-text citations vs. the reference list, citation style
// consistency and DOI checks (Crossref when the server may go online). Editors only; it also
// runs automatically when the manuscript goes to production.

const STYLE_LABELS = { numeric: "Numeric [1]", author_year: "Author–year (Smith, 2020)", mixed: "Mixed styles", none: "None detected" };

function DoiRow({ d }) {
  const ok = d.doi_valid && (!d.metadata_mismatches || d.metadata_mismatches.length === 0);
  return (
    <li className={ok ? "ok" : "warn"}>
      <span className="check-mark">{ok ? "✓" : "⚠"}</span>
      <span className="grow">
        <strong>{d.reference_label || `Reference ${d.reference_index + 1}`}</strong>{" "}
        <a href={`https://doi.org/${d.doi}`} target="_blank" rel="noreferrer">{d.doi}</a>
        <span className="muted small">
          {" — "}
          {!d.doi_valid ? "DOI format is not valid" : d.verified_online ? "found in Crossref" : "format valid (not checked online)"}
          {d.crossref_title && `: “${d.crossref_title}”${d.crossref_year ? ` (${d.crossref_year})` : ""}`}
        </span>
        {d.metadata_mismatches?.length > 0 && (
          <ul className="small">{d.metadata_mismatches.map((x, i) => <li key={i}>{typeof x === "string" ? x : x.message || JSON.stringify(x)}</li>)}</ul>
        )}
        {d.fallback_reason && <div className="muted small">{d.fallback_reason}</div>}
      </span>
    </li>
  );
}

function Report({ r, current }) {
  const rep = r.report || {};
  const problems = (rep.unmatched_in_text_citations?.length || 0) + (rep.uncited_references?.length || 0) + (rep.format_mismatches?.length || 0);
  return (
    <section className="card">
      <header className="card-header">
        <div className="row wrap">
          <span className="version-tag">v{r.version_number}</span>
          <StatusBadge status={r.status} />
          {current && <span className="pill small">Current version</span>}
        </div>
        <span className="muted small">{formatDate(r.created_at)}</span>
      </header>
      <div className="card-body stack">
        <dl className="dl">
          <dt>Citation style</dt><dd>{STYLE_LABELS[rep.detected_style] || rep.detected_style || "—"}</dd>
          <dt>References section</dt><dd>{rep.has_references_section ? "Found" : "Not found"}</dd>
          <dt>In-text citations</dt><dd>{r.in_text_citations_count}</dd>
          <dt>References</dt><dd>{r.references_count}</dd>
        </dl>
        {problems === 0 && !rep.doi_verifications?.length && <p className="muted small">No problems found.</p>}
        {rep.unmatched_in_text_citations?.length > 0 && (
          <div>
            <h4 className="check-group">Citations without a matching reference ({rep.unmatched_in_text_citations.length})</h4>
            <div className="row wrap">{rep.unmatched_in_text_citations.map((c) => <code key={c}>{c}</code>)}</div>
          </div>
        )}
        {rep.uncited_references?.length > 0 && (
          <div>
            <h4 className="check-group">References never cited in the text ({rep.uncited_references.length})</h4>
            <ul className="small">{rep.uncited_references.map((u) => <li key={u.index}><strong>{u.label}</strong> {u.raw_text}</li>)}</ul>
          </div>
        )}
        {rep.format_mismatches?.length > 0 && (
          <div>
            <h4 className="check-group">Formatting problems ({rep.format_mismatches.length})</h4>
            <ul className="small">{rep.format_mismatches.map((f, i) => <li key={i}>{f.message}</li>)}</ul>
          </div>
        )}
        {rep.doi_verifications?.length > 0 && (
          <div>
            <h4 className="check-group">DOI checks ({rep.doi_verifications.length})</h4>
            <ul className="check-list">{rep.doi_verifications.map((d) => <DoiRow key={`${d.reference_index}-${d.doi}`} d={d} />)}</ul>
          </div>
        )}
      </div>
    </section>
  );
}

export default function ReferenceChecksPanel({ manuscript: m }) {
  const { data: reports, loading, error, reload } = useAsync(() => referenceChecksApi.list(m.id), [m.id, m.current_version_number]);
  const [busy, setBusy] = useState(false);
  const [runError, setRunError] = useState(null);
  const [message, setMessage] = useState(null);
  const hasPdf = m.current_version_number > 0;

  const run = async () => {
    setBusy(true);
    setRunError(null);
    setMessage(null);
    try {
      const r = await referenceChecksApi.run(m.id, m.current_version_number);
      setMessage(`Reference check finished for v${r.version_number}: ${r.status.replace(/_/g, " ")}.`);
      reload();
    } catch (e) {
      setRunError(e);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;
  return (
    <div className="stack">
      <Card
        title="Reference validation"
        actions={hasPdf && <button className="btn btn-primary btn-small" disabled={busy} onClick={run}>{busy ? "Checking…" : `Check references (v${m.current_version_number})`}</button>}
      >
        <p className="muted small">
          Compares the in-text citations with the reference list, checks that one citation style is used, and verifies DOIs. It also runs automatically when
          the manuscript goes to production. The result is advice for the editor and does not block the workflow.
        </p>
        <SuccessAlert message={message} onClose={() => setMessage(null)} />
        <ErrorAlert error={error || runError} onClose={() => setRunError(null)} />
      </Card>
      {reports && reports.length === 0 ? (
        <Card><Empty>No reference check yet.</Empty></Card>
      ) : (
        (reports || []).map((r) => <Report key={r.id} r={r} current={r.version_number === m.current_version_number} />)
      )}
    </div>
  );
}
