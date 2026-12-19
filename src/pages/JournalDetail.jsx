import { Link, useLocation, useParams } from "react-router-dom";
import { journalsApi, publicApi } from "../api/endpoints";
import { ArticleSummary } from "./PublicReader";
import { useAuth } from "../auth/AuthContext";
import { ANONYMITY_LABELS, Card, Empty, ErrorAlert, Loading, formatMoney, useAsync } from "../components/ui";

function LatestArticles({ journal }) {
  const { data } = useAsync(() => publicApi.articles({ journal_slug: journal.slug, page_size: 3 }), [journal.slug]);
  return (
    <Card
      title="Latest articles"
      className="span-2"
      actions={
        <>
          <Link className="btn btn-small" to={`/journals/${journal.id}/archive`}>Archive</Link>
          <Link className="btn btn-small" to={`/articles?journal=${journal.slug}`}>All articles</Link>
        </>
      }
    >
      {!data ? null : data.items.length === 0 ? (
        <Empty>No articles have been published yet.</Empty>
      ) : (
        <div className="stack">{data.items.map((a) => <ArticleSummary key={a.id} article={a} showJournal={false} />)}</div>
      )}
    </Card>
  );
}

export default function JournalDetail() {
  const { journalId } = useParams();
  const { user, isEditorOf, isChiefOf } = useAuth();
  const location = useLocation();
  const { data: j, loading, error } = useAsync(() => journalsApi.get(journalId), [journalId]);

  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  const wf = j.workflow_config;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs">
            <Link to="/journals">Journals</Link> / {j.slug}
          </div>
          <h1>{j.title}</h1>
          <p className="muted">{j.publisher_name}{j.issn && ` · ISSN ${j.issn}`}</p>
        </div>
        <div className="row">
          {isEditorOf(j.id) && <Link className="btn" to={`/editorial/${j.id}`}>Editorial queue</Link>}
          <Link className="btn" to={`/journals/${j.id}/archive`}>Archive</Link>
          {isChiefOf(j.id) && <Link className="btn" to={`/journal-admin/${j.id}`}>Settings</Link>}
          {user ? (
            <Link className="btn btn-primary" to={`/manuscripts/new?journal=${j.id}`}>Submit to this journal</Link>
          ) : (
            // After logging in, the user comes back to this journal page.
            <Link className="btn btn-primary" to="/login" state={{ from: location }}>Login to submit</Link>
          )}
        </div>
      </header>

      <div className="grid-2">
        <Card title="About" className="span-2">
          <p>{j.description || "No description provided."}</p>
          <div className="chips">
            {j.scope_keywords.map((k) => <span key={k} className="chip chip-static">{k}</span>)}
          </div>
        </Card>
        <LatestArticles journal={j} />
        <Card title="Peer review policy">
          <dl className="dl">
            <dt>Review model</dt><dd>{ANONYMITY_LABELS[wf.anonymity_mode]}</dd>
            <dt>Minimum reviewers</dt><dd>{wf.min_reviewers}</dd>
            <dt>Desk review</dt><dd>{wf.require_desk_review ? "Required" : "Not required"}</dd>
            <dt>Plagiarism check</dt><dd>{wf.require_plagiarism_check ? "Required" : "Not required"}</dd>
          </dl>
        </Card>
        <Card title="Service levels (days)">
          <dl className="dl">
            <dt>Desk review</dt><dd>{wf.desk_review_sla_days}</dd>
            <dt>Peer review</dt><dd>{wf.review_sla_days}</dd>
            <dt>Decision</dt><dd>{wf.decision_sla_days}</dd>
            <dt>Revision</dt><dd>{wf.revision_sla_days}</dd>
          </dl>
        </Card>
        <Card title="Publication charges">
          <dl className="dl">
            <dt>APC</dt>
            <dd>{j.apc_enabled ? formatMoney(j.apc_amount_cents, j.apc_currency) : "No article processing charge"}</dd>
            <dt>DOI prefix</dt><dd>{j.doi_prefix}</dd>
          </dl>
        </Card>
      </div>
    </div>
  );
}
