// Thin fetch wrapper matching the backend contract (docs/api-manual.md):
//  - Bearer JWT access token, automatic refresh via POST /auth/refresh on 401
//  - Every 4xx/5xx returns { code, message, details } -> thrown as ApiError

export const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");

const ACCESS_KEY = "jpms.access_token";
export const REFRESH_KEY = "jpms.refresh_token";

// "Remember me" keeps tokens in localStorage; otherwise sessionStorage (cleared
// when the browser closes). Refreshes stay in whichever store was chosen.
const stores = () => [localStorage, sessionStorage];
const read = (key) => localStorage.getItem(key) ?? sessionStorage.getItem(key);

export const tokenStore = {
  get access() {
    return read(ACCESS_KEY);
  },
  get refresh() {
    return read(REFRESH_KEY);
  },
  set({ access_token, refresh_token }, remember) {
    const persist = remember ?? localStorage.getItem(REFRESH_KEY) !== null;
    this.clear();
    const store = persist ? localStorage : sessionStorage;
    store.setItem(ACCESS_KEY, access_token);
    store.setItem(REFRESH_KEY, refresh_token);
  },
  clear() {
    stores().forEach((s) => {
      s.removeItem(ACCESS_KEY);
      s.removeItem(REFRESH_KEY);
    });
  },
};

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.code || "unknown_error";
    this.details = body?.details ?? null;
  }
}

let onAuthLost = () => {};
export function setAuthLostHandler(fn) {
  onAuthLost = fn;
}

let refreshPromise = null;
async function refreshTokens() {
  if (!tokenStore.refresh) return false;
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: tokenStore.refresh }),
    })
      .then(async (res) => {
        if (!res.ok) return false;
        tokenStore.set(await res.json());
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function buildQuery(params) {
  if (!params) return "";
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") q.append(k, v);
  });
  const s = q.toString();
  return s ? `?${s}` : "";
}

/**
 * request(path, { method, body, params, form, raw, auth })
 *  body  -> JSON payload
 *  form  -> FormData (multipart, e.g. PDF upload)
 *  raw   -> return the Response (for binary downloads)
 */
export async function request(path, opts = {}, _retried = false) {
  const { method = "GET", body, params, form, raw = false, auth = true } = opts;
  const headers = {};
  if (auth && tokenStore.access) headers.Authorization = `Bearer ${tokenStore.access}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${API_URL}${path}${buildQuery(params)}`, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, {
      code: "network_error",
      message: `Cannot reach the backend at ${API_URL}. Is uvicorn running?`,
    });
  }

  if (res.status === 401 && auth && !_retried && tokenStore.refresh) {
    if (await refreshTokens()) return request(path, opts, true);
    tokenStore.clear();
    onAuthLost();
  }

  if (!res.ok) {
    let errBody = null;
    try {
      errBody = await res.json();
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, errBody);
  }
  if (raw) return res;
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/** Fetch a protected binary (PDF) with the Bearer token, e.g. for the in-browser preview. */
export async function fetchBlob(path) {
  const res = await request(path, { raw: true });
  return res.blob();
}

/** Download a protected binary (PDF) and trigger a browser save. */
export async function downloadFile(path, fallbackName = "manuscript.pdf") {
  const res = await request(path, { raw: true });
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = match ? match[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
