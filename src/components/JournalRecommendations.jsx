import { useEffect, useRef, useState } from "react";
import { journalsApi } from "../api/endpoints";
import { Empty, ErrorAlert } from "./ui";

/** "Recommend journal": ranks active journals by similarity to the title, abstract and keywords. */
export default function JournalRecommendations({ title, abstract, keywords, selectedId, onSelect }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  // The percentages belong to the text they were calculated from, so drop them when it changes.
  useEffect(() => {
    requestId.current += 1;
    setItems(null);
    setError(null);
    setBusy(false);
  }, [title, abstract, keywords]);

  const ready = title.trim() && abstract.trim();
  const recommend = async () => {
    const id = ++requestId.current;
    setBusy(true);
    setError(null);
    try {
      const result = await journalsApi.recommend({ title, abstract, keywords });
      if (id === requestId.current) setItems(result);
    } catch (e) {
      if (id === requestId.current) setError(e);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  };

  return (
    <div className="stack-sm">
      <div className="row wrap">
        <button type="button" className="btn" onClick={recommend} disabled={!ready || busy}>{busy ? "Comparing…" : "Recommend journal"}</button>
        <span className="muted small">{ready ? "Compares your title, abstract and keywords with each journal's scope." : "Add a title and an abstract first."}</span>
      </div>
      <ErrorAlert error={error} onClose={() => setError(null)} />
      {items?.length === 0 && <Empty>No active journals to compare with.</Empty>}
      {items?.length > 0 && items[0].similarity_percent < 10 && (
        <p className="muted small">
          No journal is a strong match yet. The percentage compares your text with each journal's short scope description; adding keywords usually helps.
        </p>
      )}
      {items?.length > 0 && (
        <ol className="journal-matches" aria-label="Recommended journals">
          {items.map((j) => {
            const selected = String(j.journal_id) === String(selectedId);
            return (
              <li key={j.journal_id} className={selected ? "selected" : ""}>
                <span className="journal-match-percent">{Math.round(j.similarity_percent)}%</span>
                <div className="grow">
                  <strong>{j.title}</strong>
                  <div className="score-bar" aria-hidden="true"><span style={{ width: `${j.similarity_percent}%` }} /></div>
                  <div className="muted small">{j.explanation}</div>
                  {j.matched_keywords.length > 0 && (
                    <div className="chips">{j.matched_keywords.map((k) => <span key={k} className="chip chip-static">{k}</span>)}</div>
                  )}
                </div>
                <button type="button" className="btn" disabled={selected} onClick={() => onSelect(j.journal_id)} aria-label={`Select ${j.title}`}>{selected ? "Selected" : "Select"}</button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
