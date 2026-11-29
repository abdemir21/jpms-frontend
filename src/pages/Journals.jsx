import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { journalsApi } from "../api/endpoints";
import { ANONYMITY_LABELS, Empty, ErrorAlert, Loading, Pagination, useAsync } from "../components/ui";

export default function Journals() {
  const [page, setPage] = useState(1);
  const [params] = useSearchParams();
  const urlQuery = params.get("search") || "";
  const [search, setSearch] = useState(urlQuery);
  const [query, setQuery] = useState(urlQuery);
  useEffect(() => {
    setSearch(urlQuery);
    setQuery(urlQuery);
    setPage(1);
  }, [urlQuery]);
  const { data, loading, error } = useAsync(() => journalsApi.list({ page, page_size: 12, search: query }), [page, query]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Journals</h1>
          <p className="muted">Browse active journals and their editorial policies.</p>
        </div>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(search);
          }}
        >
          <input placeholder="Search title, slug, description…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn">Search</button>
        </form>
      </header>
      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null /* the request failed: only the error message above is shown */ : data.items.length === 0 ? (
        <Empty>No journals found.</Empty>
      ) : (
        <>
          <div className="journal-grid">
            {data.items.map((j) => (
              <Link key={j.id} to={`/journals/${j.id}`} className="journal-card">
                <div className="journal-card-top">
                  <span className="pill">{ANONYMITY_LABELS[j.workflow_config.anonymity_mode]}</span>
                  {j.issn && <span className="muted small">ISSN {j.issn}</span>}
                </div>
                <h3>{j.title}</h3>
                <p className="muted clamp-3">{j.description || "No description."}</p>
                <div className="chips">
                  {j.scope_keywords.slice(0, 4).map((k) => (
                    <span key={k} className="chip chip-static">{k}</span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
          <Pagination page={page} pageSize={12} total={data.total} onChange={setPage} />
        </>
      )}
    </div>
  );
}
