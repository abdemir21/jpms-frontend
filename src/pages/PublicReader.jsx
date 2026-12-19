import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { journalsApi, publicApi } from "../api/endpoints";
import { Card, Empty, ErrorAlert, Loading, Pagination, formatDate, useAsync } from "../components/ui";

// [FE] 48–51: open-access reader (backend 13b–13d). No login needed: article search,
// journal archive (volumes -> issues -> table of contents), article page with HTML/PDF
// full text and citation export (BibTeX, RIS, CSL-JSON).

export const CITATION_FORMATS = [
  ["bibtex", "BibTeX", ".bib"],
  ["ris", "RIS", ".ris"],
  ["csl-json", "CSL-JSON", ".json"],
];

const doiUrl = (doi) => `https://doi.org/${doi}`;
const orcidUrl = (orcid) => `https://orcid.org/${orcid}`;

export const citationLine = (a) =>
  [a.volume_number && `Vol. ${a.volume_number}${a.volume_year ? ` (${a.volume_year})` : ""}`, a.issue_number && `No. ${a.issue_number}`, a.page_range && `pp. ${a.page_range}`]
    .filter(Boolean)
    .join(", ");

/** One search result or table-of-contents entry. */
export function ArticleSummary({ article: a, showJournal = true }) {
  return (
    <article className="article-summary">
      <h3><Link to={`/articles/${a.id}`}>{a.title}</Link></h3>
      <div className="muted small">{a.authors.map((x) => x.full_name).join(", ")}</div>
      <div className="small row wrap">
        {showJournal && <span>{a.journal_title}</span>}
        {citationLine(a) && <span className="muted">{citationLine(a)}</span>}
        {a.published_at && <span className="muted">Published {formatDate(a.published_at, false)}</span>}
        {a.doi && <a href={doiUrl(a.doi)} target="_blank" rel="noreferrer">doi:{a.doi}</a>}
      </div>
      <div className="row wrap small">
        <Link to={`/articles/${a.id}`}>Abstract & full text</Link>
        <a href={publicApi.pdfUrl(a.id)} target="_blank" rel="noreferrer">PDF</a>
        <span className="muted">{a.view_count} views · {a.download_count} downloads</span>
      </div>
    </article>
  );
}

/** /articles: search all published articles. */
export function ArticleSearch() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const journalSlug = params.get("journal") || "";
  const year = params.get("year") || "";
  const page = Number(params.get("page") || 1);
  const [draft, setDraft] = useState(q);
  const { data: journals } = useAsync(() => journalsApi.list({ page_size: 100 }), []);
  const { data, loading, error } = useAsync(
    () => publicApi.articles({ q, journal_slug: journalSlug, year, page, page_size: 10 }),
    [q, journalSlug, year, page]
  );
  useEffect(() => setDraft(q), [q]);

  const update = (changes) => {
    const next = { q, journal: journalSlug, year, page: 1, ...changes };
    setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== "" && v !== null && !(k === "page" && v === 1))));
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Published articles</h1>
          <p className="muted">Open access: read and cite every published article without an account.</p>
        </div>
      </header>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); update({ q: draft.trim() }); }}>
        <input type="search" placeholder="Search title, abstract, keywords, authors or DOI" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Search articles" />
        <select value={journalSlug} onChange={(e) => update({ journal: e.target.value })} aria-label="Journal">
          <option value="">All journals</option>
          {(journals?.items || []).map((j) => <option key={j.id} value={j.slug}>{j.title}</option>)}
        </select>
        <input type="number" min={1900} max={2200} placeholder="Year" value={year} onChange={(e) => update({ year: e.target.value })} aria-label="Year" className="input-narrow" />
        <button className="btn btn-primary">Search</button>
      </form>
      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null : data.items.length === 0 ? (
        <Card><Empty>No published articles match your search.</Empty></Card>
      ) : (
        <Card title={`${data.total} article${data.total === 1 ? "" : "s"}`}>
          <div className="stack">
            {data.items.map((a) => <ArticleSummary key={a.id} article={a} />)}
          </div>
          <Pagination page={page} pageSize={data.page_size} total={data.total} onChange={(p) => update({ page: p })} />
        </Card>
      )}
    </div>
  );
}

function CitationExport({ articleId }) {
  const [format, setFormat] = useState("bibtex");
  const [text, setText] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setText(null);
    setError(null);
    setCopied(false);
    publicApi.citation(articleId, format).then(setText).catch(setError);
  }, [articleId, format]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Card title="Cite this article">
      <div className="tabs" role="tablist">
        {CITATION_FORMATS.map(([f, label]) => (
          <button key={f} type="button" role="tab" aria-selected={format === f} className={format === f ? "active" : ""} onClick={() => setFormat(f)}>{label}</button>
        ))}
      </div>
      <ErrorAlert error={error} />
      {text === null && !error ? <Loading /> : text && <pre className="citation-box" aria-label="Citation">{text}</pre>}
      <div className="row end">
        <button type="button" className="btn" onClick={copy} disabled={!text}>{copied ? "Copied ✓" : "Copy"}</button>
        <a className="btn btn-primary" href={publicApi.citationUrl(articleId, format)} download>
          Download {CITATION_FORMATS.find(([f]) => f === format)[1]}
        </a>
      </div>
    </Card>
  );
}

/** /articles/:articleId: public landing page of one published article. */
export function ArticlePage() {
  const { articleId } = useParams();
  const { data: a, loading, error } = useAsync(() => publicApi.article(articleId), [articleId]);
  const [reading, setReading] = useState(false);
  const [copied, setCopied] = useState(false);
  if (loading) return <Loading />;
  if (error) return <div className="page"><ErrorAlert error={error} /></div>;

  const copyDoi = async () => {
    try {
      await navigator.clipboard.writeText(doiUrl(a.doi));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs">
            <Link to={`/journals/${a.journal_id}`}>{a.journal_title}</Link>
            {a.issue_id && (
              <>
                {" / "}
                <Link to={`/journals/${a.journal_id}/issues/${a.issue_id}`}>
                  Vol. {a.volume_number} ({a.volume_year}), No. {a.issue_number}
                </Link>
              </>
            )}
          </div>
          <h1 className="article-title">{a.title}</h1>
          <ol className="article-authors">
            {a.authors.map((x) => (
              <li key={x.author_order}>
                <strong>{x.full_name}</strong>
                {x.is_corresponding && <span className="pill small" title="Corresponding author">✉ Corresponding</span>}
                {x.affiliation && <span className="muted small"> · {x.affiliation}</span>}
                {x.orcid && (
                  <a className="small orcid" href={orcidUrl(x.orcid)} target="_blank" rel="noreferrer" aria-label={`ORCID of ${x.full_name}`}> ORCID {x.orcid}</a>
                )}
              </li>
            ))}
          </ol>
        </div>
      </header>

      <div className="grid-2 align-start article-layout">
        <div className="stack">
          <Card title="Abstract">
            <p className="prose">{a.abstract || <span className="muted">No abstract.</span>}</p>
            {a.keywords.length > 0 && (
              <div className="row wrap">
                {a.keywords.map((k) => <span key={k} className="pill small">{k}</span>)}
              </div>
            )}
          </Card>
          <Card
            title="Full text"
            actions={
              <>
                <button type="button" className="btn btn-small" onClick={() => setReading(!reading)}>{reading ? "Hide" : "Read online (HTML)"}</button>
                <a className="btn btn-small btn-primary" href={publicApi.pdfUrl(a.id)} target="_blank" rel="noreferrer">Download PDF</a>
              </>
            }
          >
            {reading ? (
              <iframe className="article-frame" title={`Full text of ${a.title}`} src={publicApi.htmlUrl(a.id)} />
            ) : (
              <p className="muted small">Read the article in your browser or download the PDF. Both are free.</p>
            )}
          </Card>
          <CitationExport articleId={a.id} />
        </div>
        <div className="stack">
          <Card title="Article information">
            <dl className="dl">
              <dt>Journal</dt><dd><Link to={`/journals/${a.journal_id}`}>{a.journal_title}</Link></dd>
              {a.journal_issn && (<><dt>ISSN</dt><dd>{a.journal_issn}</dd></>)}
              {a.journal_publisher_name && (<><dt>Publisher</dt><dd>{a.journal_publisher_name}</dd></>)}
              {a.issue_id && (
                <>
                  <dt>Issue</dt>
                  <dd>
                    <Link to={`/journals/${a.journal_id}/issues/${a.issue_id}`}>
                      Vol. {a.volume_number} ({a.volume_year}), No. {a.issue_number}{a.issue_title ? ` — ${a.issue_title}` : ""}
                    </Link>
                  </dd>
                </>
              )}
              {a.page_range && (<><dt>Pages</dt><dd>{a.page_range}</dd></>)}
              <dt>Published</dt><dd>{formatDate(a.published_at, false)}</dd>
              {a.subject_area && (<><dt>Subject</dt><dd>{a.subject_area}</dd></>)}
              {a.doi && (
                <>
                  <dt>DOI</dt>
                  <dd className="row wrap">
                    <a href={doiUrl(a.doi)} target="_blank" rel="noreferrer">{doiUrl(a.doi)}</a>
                    <button type="button" className="btn btn-small btn-ghost" onClick={copyDoi}>{copied ? "Copied ✓" : "Copy"}</button>
                  </dd>
                </>
              )}
              <dt>License</dt><dd>Open access</dd>
            </dl>
          </Card>
          <Card title="Metrics">
            <div className="stats-row">
              <div className="stat"><div className="stat-value">{a.view_count}</div><div className="stat-label">Views</div></div>
              <div className="stat"><div className="stat-value">{a.download_count}</div><div className="stat-label">PDF downloads</div></div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** /journals/:journalId/archive: published volumes and issues of one journal. */
export function JournalArchive() {
  const { journalId } = useParams();
  const { data, loading, error } = useAsync(async () => {
    const journal = await journalsApi.get(journalId);
    return { journal, volumes: await publicApi.volumes(journal.slug) };
  }, [journalId]);
  if (loading) return <Loading />;
  if (error) return <div className="page"><ErrorAlert error={error} /></div>;
  const { journal, volumes } = data;
  const withIssues = volumes.filter((v) => v.issues.length > 0);
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to={`/journals/${journal.id}`}>{journal.title}</Link> / Archive</div>
          <h1>Archive</h1>
          <p className="muted">All published issues of {journal.title}.</p>
        </div>
        <Link className="btn" to={`/articles?journal=${journal.slug}`}>Search this journal</Link>
      </header>
      {withIssues.length === 0 ? (
        <Card><Empty>No issues have been published yet.</Empty></Card>
      ) : (
        <div className="stack">
          {withIssues.map((v) => (
            <Card key={v.id} title={`Volume ${v.number} (${v.year})${v.title ? ` — ${v.title}` : ""}`}>
              <ul className="issue-list">
                {v.issues.map((i) => (
                  <li key={i.id}>
                    <Link to={`/journals/${journal.id}/issues/${i.id}`}>No. {i.number}{i.title ? ` — ${i.title}` : ""}</Link>
                    {i.published_at && <span className="muted small"> · published {formatDate(i.published_at, false)}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      <p className="muted small">
        For indexing services: <a href={publicApi.indexingUrl(journal.slug)} target="_blank" rel="noreferrer">metadata feed of published articles (JSON)</a>.
      </p>
    </div>
  );
}

/** /journals/:journalId/issues/:issueId: table of contents of one published issue. */
export function IssuePage() {
  const { journalId, issueId } = useParams();
  const { data, loading, error } = useAsync(async () => {
    const journal = await journalsApi.get(journalId);
    return publicApi.issue(journal.slug, issueId);
  }, [journalId, issueId]);
  if (loading) return <Loading />;
  if (error) return <div className="page"><ErrorAlert error={error} /></div>;
  const i = data;
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs">
            <Link to={`/journals/${journalId}`}>{i.journal_title}</Link> / <Link to={`/journals/${journalId}/archive`}>Archive</Link>
          </div>
          <h1>Vol. {i.volume_number} ({i.volume_year}), No. {i.number}</h1>
          {(i.title || i.volume_title) && <p className="muted">{[i.title, i.volume_title].filter(Boolean).join(" · ")}</p>}
          {i.published_at && <p className="muted small">Published {formatDate(i.published_at, false)}</p>}
        </div>
      </header>
      <Card title="Table of contents">
        {i.articles.length === 0 ? (
          <Empty>No articles in this issue yet.</Empty>
        ) : (
          <div className="stack">
            {i.articles.map((a) => <ArticleSummary key={a.id} article={a} showJournal={false} />)}
          </div>
        )}
      </Card>
    </div>
  );
}
