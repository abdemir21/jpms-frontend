import { useEffect, useState } from "react";
import { apcApi } from "../api/endpoints";
import { Card, ErrorAlert, Field, Loading, Modal, StatusBadge, SuccessAlert, formatDate, formatMoney } from "./ui";

// [FE] 53: article processing charge (backend 13e, optional per journal). The invoice is created
// when the manuscript is accepted; the submitting author pays (simulated) or asks for a waiver;
// the Chief Editor can issue an invoice, approve a waiver or refund a payment.

export function ApcReceipt({ invoiceId, onClose }) {
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    apcApi.receipt(invoiceId).then(setReceipt).catch(setError);
  }, [invoiceId]);
  return (
    <Modal title="APC receipt" onClose={onClose}>
      <ErrorAlert error={error} />
      {!receipt && !error && <Loading />}
      {receipt && (
        <div className="stack">
          <dl className="dl">
            <dt>Receipt no.</dt><dd>{receipt.receipt_number}</dd>
            <dt>Invoice no.</dt><dd>{receipt.invoice_number}</dd>
            <dt>Manuscript</dt><dd>#{receipt.manuscript_id} {receipt.manuscript_title}</dd>
            <dt>Journal</dt><dd>{receipt.journal_title}</dd>
            <dt>Paid by</dt><dd>{receipt.payer_name}{receipt.payer_email ? ` (${receipt.payer_email})` : ""}</dd>
            <dt>Amount</dt><dd>{formatMoney(receipt.amount_cents, receipt.currency)}</dd>
            <dt>Status</dt><dd><StatusBadge status={receipt.status} /></dd>
            <dt>Paid at</dt><dd>{formatDate(receipt.paid_at)}</dd>
            {receipt.refunded_at && (<><dt>Refunded at</dt><dd>{formatDate(receipt.refunded_at)}</dd></>)}
          </dl>
          <div className="row end">
            <button type="button" className="btn" onClick={() => window.print()}>Print</button>
            <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** A reason prompt used for waiver requests, waivers and refunds. */
function ReasonModal({ title, label, submitLabel, required = true, onClose, onSubmit }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(text.trim() || null);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <ErrorAlert error={error} />
        <Field label={label}><textarea rows={4} required={required} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Invoice actions for one invoice; `isPayer` = submitting author, `isChief` = Chief Editor / admin. */
export function ApcInvoiceActions({ invoice: inv, isPayer, isChief, onChanged }) {
  const [modal, setModal] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn, msg) => {
    const updated = await fn();
    setModal(null);
    onChanged(updated, msg);
  };
  const pay = async () => {
    if (!window.confirm(`Pay ${formatMoney(inv.amount_cents, inv.currency)} now? (Simulated payment — no card is charged.)`)) return;
    setBusy(true);
    setError(null);
    try {
      await run(() => apcApi.pay(inv.id, null), "Payment received. A receipt is available.");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ErrorAlert error={error} onClose={() => setError(null)} />
      <div className="row wrap">
        {inv.status === "pending" && (isPayer || isChief) && (
          <button className="btn btn-primary btn-small" disabled={busy} onClick={pay}>{busy ? "Paying…" : "Pay now (simulated)"}</button>
        )}
        {inv.status === "pending" && isPayer && !inv.waiver_requested && (
          <button className="btn btn-small" onClick={() => setModal("request")}>Request a waiver</button>
        )}
        {inv.status === "pending" && isChief && (
          <button className="btn btn-small" onClick={() => setModal("waive")}>{inv.waiver_requested ? "Approve waiver" : "Waive"}</button>
        )}
        {inv.status === "paid" && isChief && (
          <button className="btn btn-small btn-danger-ghost" onClick={() => setModal("refund")}>Refund</button>
        )}
        {(inv.status === "paid" || inv.status === "refunded") && (
          <button className="btn btn-small btn-ghost" onClick={() => setModal("receipt")}>Receipt</button>
        )}
      </div>
      {modal === "receipt" && <ApcReceipt invoiceId={inv.id} onClose={() => setModal(null)} />}
      {modal === "request" && (
        <ReasonModal title="Request an APC waiver" label="Why should the charge be waived?" submitLabel="Send request" onClose={() => setModal(null)}
          onSubmit={(reason) => run(() => apcApi.requestWaiver(inv.id, reason), "Waiver request sent to the Chief Editor.")} />
      )}
      {modal === "waive" && (
        <ReasonModal title="Waive the APC" label="Reason for the waiver" submitLabel="Waive charge" onClose={() => setModal(null)}
          onSubmit={(reason) => run(() => apcApi.waive(inv.id, reason), "The charge was waived.")} />
      )}
      {modal === "refund" && (
        <ReasonModal title="Refund the APC" label="Reason for the refund (optional)" required={false} submitLabel="Refund" onClose={() => setModal(null)}
          onSubmit={(reason) => run(() => apcApi.refund(inv.id, reason), "The payment was refunded.")} />
      )}
    </>
  );
}

/** Manuscript page card. Hidden when the journal has no APC. */
export default function ApcPanel({ manuscript: m, journal, isPayer, isChief, className = "" }) {
  const [invoice, setInvoice] = useState(undefined); // undefined = loading, null = none
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const relevant = journal.apc_enabled && ["accepted", "production", "published"].includes(m.status);

  useEffect(() => {
    if (!relevant) return;
    apcApi
      .forManuscript(m.id)
      .then(setInvoice)
      .catch((e) => {
        if (e.status === 404) setInvoice(null);
        else setError(e);
      });
  }, [m.id, m.status, relevant]);

  if (!relevant) return null;

  const issue = async () => {
    setBusy(true);
    setError(null);
    try {
      setInvoice(await apcApi.issue(m.id));
      setMessage("Invoice issued to the author.");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Article processing charge (APC)" className={className}>
      <div className="stack">
        <SuccessAlert message={message} onClose={() => setMessage(null)} />
        <ErrorAlert error={error} onClose={() => setError(null)} />
        {invoice === undefined && !error ? (
          <Loading />
        ) : invoice === null ? (
          <>
            <p className="muted small">
              This journal charges {formatMoney(journal.apc_amount_cents, journal.apc_currency)} per published article. No invoice has been issued yet.
            </p>
            {isChief && m.status !== "published" && (
              <div><button className="btn btn-small btn-primary" disabled={busy} onClick={issue}>Issue invoice</button></div>
            )}
          </>
        ) : invoice && (
          <>
            <dl className="dl">
              <dt>Invoice</dt><dd>{invoice.invoice_number}</dd>
              <dt>Amount</dt><dd>{formatMoney(invoice.amount_cents, invoice.currency)}</dd>
              <dt>Status</dt><dd><StatusBadge status={invoice.status} />{invoice.waiver_requested && invoice.status === "pending" && <span className="pill small">Waiver requested</span>}</dd>
              {invoice.waiver_request_reason && (<><dt>Waiver request</dt><dd>{invoice.waiver_request_reason}</dd></>)}
              {invoice.waiver_reason && (<><dt>Waiver reason</dt><dd>{invoice.waiver_reason}</dd></>)}
              {invoice.paid_at && (<><dt>Paid</dt><dd>{formatDate(invoice.paid_at)}{invoice.receipt_number ? ` · ${invoice.receipt_number}` : ""}</dd></>)}
              {invoice.refunded_at && (<><dt>Refunded</dt><dd>{formatDate(invoice.refunded_at)}{invoice.refund_reason ? ` · ${invoice.refund_reason}` : ""}</dd></>)}
            </dl>
            {invoice.status === "pending" && (
              <p className="muted small">The article can be published once the charge is paid or waived.</p>
            )}
            <ApcInvoiceActions invoice={invoice} isPayer={isPayer} isChief={isChief} onChanged={(inv, msg) => { setInvoice(inv); setMessage(msg); }} />
          </>
        )}
      </div>
    </Card>
  );
}
