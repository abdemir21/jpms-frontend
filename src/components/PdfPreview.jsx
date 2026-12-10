import { useEffect, useState } from "react";
import { ErrorAlert, Loading, Modal } from "./ui";

/**
 * Shows a PDF in the browser. `load` returns a Promise<Blob>: either the file the author just picked, or
 * a protected version fetched with the Bearer token (no token or public file URL is ever put in a link).
 */
export default function PdfPreview({ title, load, onClose }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let objectUrl = null;
    let closed = false;
    load()
      .then((blob) => {
        if (closed) return;
        // Always render as PDF, whatever type the file claims to have.
        objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
        setUrl(objectUrl);
      })
      .catch((e) => !closed && setError(e));
    return () => {
      closed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // The preview is opened for one file; `load` is a new function on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Modal title={title} onClose={onClose} wide>
      <ErrorAlert error={error} />
      {!url && !error && <Loading label="Loading PDF…" />}
      {url && <iframe className="pdf-frame" src={url} title={title} />}
    </Modal>
  );
}
