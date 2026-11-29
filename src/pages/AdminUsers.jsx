import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { adminUsersApi } from "../api/endpoints";
import { Empty, ErrorAlert, Loading, Pagination, formatDate, useAsync } from "../components/ui";

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("");
  const [error, setError] = useState(null);
  const { data, loading, error: loadError, reload } = useAsync(
    () => adminUsersApi.list({ page, page_size: 20, search: query, is_active: active }),
    [page, query, active]
  );

  const toggle = async (u) => {
    setError(null);
    try {
      await adminUsersApi.setActive(u.id, !u.is_active);
      reload();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Users</h1>
          <p className="muted">Platform user directory. Deactivated users cannot sign in or refresh tokens.</p>
        </div>
      </header>
      <div className="filters">
        <form className="search" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search); }}>
          <input placeholder="Search email, name, affiliation…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn">Search</button>
        </form>
        <select value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }}>
          <option value="">All accounts</option>
          <option value="true">Active</option>
          <option value="false">Deactivated</option>
        </select>
      </div>
      <ErrorAlert error={error || loadError} onClose={() => setError(null)} />
      {loading ? (
        <Loading />
      ) : !data ? null /* the request failed: only the error message above is shown */ : data.items.length === 0 ? (
        <Empty>No users found.</Empty>
      ) : (
        <div className="card">
          <table className="table">
            <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Affiliation</th><th>Joined</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id}>
                  <td className="muted">{u.id}</td>
                  <td>{u.full_name} {u.is_system_admin && <span className="pill small">Admin</span>}</td>
                  <td>{u.email}</td>
                  <td>{u.affiliation || "—"}</td>
                  <td>{formatDate(u.created_at, false)}</td>
                  <td><span className={`badge ${u.is_active ? "badge-accepted" : "badge-rejected"}`}>{u.is_active ? "Active" : "Deactivated"}</span></td>
                  <td className="right">
                    {u.id !== me.id && (
                      <button className={`btn btn-small ${u.is_active ? "btn-danger-ghost" : ""}`} onClick={() => toggle(u)}>
                        {u.is_active ? "Deactivate" : "Activate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={20} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
