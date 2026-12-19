import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { fetchAll, journalsApi, volumesApi } from "../api/endpoints";
import JournalAdminNav from "../components/JournalAdminNav";
import { Card, Empty, ErrorAlert, Field, Loading, Modal, StatusBadge, SuccessAlert, formatDate, useAsync } from "../components/ui";

// [FE] 47: Volumes & issues (backend 13a). Chief Editors create volumes and issues and publish an
// issue; Handling Editors can see them (they choose an issue when an article goes to production).

/** All volumes of a journal, each with its issues (newest volume first). */
export async function loadVolumesWithIssues(journalId) {
  const volumes = await volumesApi.list(journalId);
  const withIssues = await Promise.all(volumes.map(async (v) => ({ ...v, issues: await volumesApi.issues(journalId, v.id) })));
  return withIssues.sort((a, b) => b.year - a.year || b.number - a.number);
}

/** Accepted, in-production and published manuscripts of the journal (the production pipeline). */
async function loadPipeline(journalId) {
  const byStatus = await Promise.all(
    ["accepted", "production", "published"].map((status) => fetchAll((p) => journalsApi.manuscripts(journalId, p), { status }).catch(() => []))
  );
  return byStatus.flat();
}

export const issueLabel = (v, i) => `Vol. ${v.number} (${v.year}), No. ${i.number}${i.title ? ` — ${i.title}` : ""}`;

export default function JournalIssues() {
  const { journalId } = useParams();
  const { isChiefOf } = useAuth();
  const { data: journal, loading: jl, error: je } = useAsync(() => journalsApi.get(journalId), [journalId]);
  const { data: volumes, loading, error, reload } = useAsync(() => loadVolumesWithIssues(journalId), [journalId]);
  const { data: pipeline } = useAsync(() => loadPipeline(journalId), [journalId]);
  const [modal, setModal] = useState(null); // { kind: "volume" | "issue", volume?, item? }
  const [actionError, setActionError] = useState(null);
  const [message, setMessage] = useState(null);

  if (jl) return <Loading />;
  if (je) return <ErrorAlert error={je} />;
  const canEdit = isChiefOf(journal.id);

  const articlesIn = (issueId) => (pipeline || []).filter((m) => m.issue_id === issueId);

  const setIssueStatus = async (volume, issue, status) => {
    const verb = status === "published" ? "Publish" : "Move back to draft";
    let warning = "";
    if (status === "published") {
      const articles = articlesIn(issue.id);
      const notReady = articles.filter((m) => m.status !== "published").length;
      if (articles.length === 0) warning = "\n\nThis issue has no articles yet. It will appear empty in the public archive.";
      else if (notReady) warning = `\n\n${notReady} article(s) in this issue are not published yet. Readers will only see them after each article is published.`;
    }
    if (!window.confirm(`${verb}: ${issueLabel(volume, issue)}?${warning}`)) return;
    setActionError(null);
    setMessage(null);
    try {
      await volumesApi.updateIssue(journal.id, issue.id, { status });
      setMessage(status === "published" ? "Issue published. It now appears in the public archive." : "Issue moved back to draft.");
      reload();
    } catch (e) {
      setActionError(e);
    }
  };

  const done = (msg) => {
    setModal(null);
    setMessage(msg);
    reload();
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to={`/journals/${journal.id}`}>{journal.title}</Link> / Volumes & issues</div>
          <h1>Volumes & issues</h1>
          <p className="muted">
            Articles are published into an issue. A published issue is visible in the{" "}
            <Link to={`/journals/${journal.id}/archive`}>public archive</Link>.
          </p>
        </div>
        {canEdit && <button className="btn btn-primary" onClick={() => setModal({ kind: "volume" })}>+ New volume</button>}
      </header>
      <JournalAdminNav journal={journal} />
      <ProductionList items={(pipeline || []).filter((m) => m.status !== "published")} volumes={volumes || []} />
      <SuccessAlert message={message} onClose={() => setMessage(null)} />
      <ErrorAlert error={error || actionError} onClose={() => setActionError(null)} />
      {loading ? (
        <Loading />
      ) : !volumes ? null : volumes.length === 0 ? (
        <Card><Empty>No volumes yet.{canEdit && " Create the first volume, then add issues to it."}</Empty></Card>
      ) : (
        <div className="stack">
          {volumes.map((v) => (
            <Card
              key={v.id}
              title={`Volume ${v.number} (${v.year})${v.title ? ` — ${v.title}` : ""}`}
              actions={
                canEdit && (
                  <>
                    <button className="btn btn-small" onClick={() => setModal({ kind: "volume", item: v })}>Edit volume</button>
                    <button className="btn btn-small btn-primary" onClick={() => setModal({ kind: "issue", volume: v })}>+ New issue</button>
                  </>
                )
              }
            >
              {v.issues.length === 0 ? (
                <Empty>No issues in this volume yet.</Empty>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>No.</th><th>Title</th><th>Status</th><th>Articles</th><th>Published</th><th /></tr></thead>
                    <tbody>
                      {v.issues.map((i) => (
                        <tr key={i.id}>
                          <td>{i.number}</td>
                          <td>{i.title || <span className="muted">—</span>}</td>
                          <td><StatusBadge status={i.status} /></td>
                          <td><IssueArticles articles={articlesIn(i.id)} loaded={!!pipeline} /></td>
                          <td className="muted small">{i.published_at ? formatDate(i.published_at, false) : "—"}</td>
                          <td className="right row end">
                            {i.status === "published" && (
                              <Link className="btn btn-small btn-ghost" to={`/journals/${journal.id}/issues/${i.id}`}>View</Link>
                            )}
                            {canEdit && (
                              <>
                                <button className="btn btn-small" onClick={() => setModal({ kind: "issue", volume: v, item: i })}>Edit</button>
                                {i.status === "draft" ? (
                                  <button className="btn btn-small btn-primary" onClick={() => setIssueStatus(v, i, "published")}>Publish issue</button>
                                ) : (
                                  <button className="btn btn-small btn-danger-ghost" onClick={() => setIssueStatus(v, i, "draft")}>Unpublish</button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {modal?.kind === "volume" && <VolumeModal journalId={journal.id} volume={modal.item} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "issue" && <IssueModal journalId={journal.id} volume={modal.volume} issue={modal.item} onClose={() => setModal(null)} onDone={done} />}
    </div>
  );
}

/** Articles placed in one issue, sorted by page range. */
function IssueArticles({ articles, loaded }) {
  if (!loaded) return <span className="muted small">…</span>;
  if (articles.length === 0) return <span className="muted small">No articles yet</span>;
  const sorted = [...articles].sort((a, b) => (parseInt(a.page_range, 10) || 0) - (parseInt(b.page_range, 10) || 0));
  return (
    <ol className="issue-articles small">
      {sorted.map((m) => (
        <li key={m.id}>
          <Link to={`/manuscripts/${m.id}`}>{m.title}</Link>
          {m.page_range && <span className="muted"> · pp. {m.page_range}</span>}
          {m.status !== "published" && <span className="pill small">{m.status === "production" ? "In production" : "Accepted"}</span>}
        </li>
      ))}
    </ol>
  );
}

/** [FE] 46: accepted and in-production manuscripts, so the editor sees what still has to be published. */
function ProductionList({ items, volumes }) {
  if (items.length === 0) return null;
  const issueName = (id) => {
    for (const v of volumes) {
      const i = v.issues.find((x) => x.id === id);
      if (i) return issueLabel(v, i);
    }
    return id ? `Issue #${id}` : null;
  };
  return (
    <Card title={`Production (${items.length})`}>
      <p className="muted small">Accepted articles waiting for production, and articles in production. Open one to choose its issue, upload the final PDF and publish it.</p>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>#</th><th>Title</th><th>Status</th><th>Issue</th><th>Pages</th><th /></tr></thead>
          <tbody>
            {items.map((m) => (
              <tr key={m.id}>
                <td className="muted">{m.id}</td>
                <td>{m.title}</td>
                <td><StatusBadge status={m.status} /></td>
                <td>{issueName(m.issue_id) || <span className="muted">Not chosen</span>}</td>
                <td>{m.page_range || "—"}</td>
                <td className="right">
                  <Link className="btn btn-small btn-primary" to={`/manuscripts/${m.id}`}>{m.status === "accepted" ? "Start production" : "Open"}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function VolumeModal({ journalId, volume, onClose, onDone }) {
  const [form, setForm] = useState({
    number: volume?.number ?? "",
    year: volume?.year ?? new Date().getFullYear(),
    title: volume?.title ?? "",
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = { number: Number(form.number), year: Number(form.year), title: form.title.trim() || null };
    try {
      if (volume) await volumesApi.update(journalId, volume.id, payload);
      else await volumesApi.create(journalId, payload);
      onDone(volume ? "Volume saved." : `Volume ${payload.number} created.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={volume ? `Edit volume ${volume.number}` : "New volume"} onClose={onClose}>
      <form onSubmit={save} className="stack">
        <ErrorAlert error={error} />
        <div className="grid-2 tight">
          <Field label="Volume number"><input type="number" min={1} required value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} /></Field>
          <Field label="Year"><input type="number" min={1900} max={2200} required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} /></Field>
        </div>
        <Field label="Title (optional)"><input value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

function IssueModal({ journalId, volume, issue, onClose, onDone }) {
  const [form, setForm] = useState({
    number: issue?.number ?? (volume.issues.reduce((m, i) => Math.max(m, i.number), 0) + 1),
    title: issue?.title ?? "",
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = { number: Number(form.number), title: form.title.trim() || null };
    try {
      if (issue) await volumesApi.updateIssue(journalId, issue.id, payload);
      else await volumesApi.createIssue(journalId, volume.id, { ...payload, status: "draft" });
      onDone(issue ? "Issue saved." : `Issue ${payload.number} created as a draft.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={issue ? `Edit issue ${issue.number}` : `New issue in volume ${volume.number}`} onClose={onClose}>
      <form onSubmit={save} className="stack">
        <ErrorAlert error={error} />
        <Field label="Issue number"><input type="number" min={1} required value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} /></Field>
        <Field label="Title (optional)" hint="For example: Special issue on machine learning"><input value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        {!issue && <p className="muted small">New issues start as drafts. Publish the issue when its articles are ready.</p>}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
