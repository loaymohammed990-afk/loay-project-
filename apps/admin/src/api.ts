import { ApiError, requestJson, responseError } from "./errors";
export const base = (
  import.meta.env.VITE_ADMIN_API_BASE_URL || "http://localhost:3000/api/v1"
).replace(/\/$/, "");
let csrf = "";
export function setCsrf(value: string) {
  csrf = value;
}
function sessionError(error: unknown, path: string) {
  if (
    error instanceof ApiError &&
    error.status === 401 &&
    !["auth/login", "auth/me"].includes(path)
  )
    window.dispatchEvent(new Event("session-expired"));
}
export async function api(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<any> {
  try {
    return await requestJson(`${base}/admin/${path}`, {
      method,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(method === "GET" ? {} : { "X-CSRF-Token": csrf }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    sessionError(e, path);
    throw e;
  }
}
export function upload(
  file: File,
  kind: string,
  altAr: string,
  altEn: string,
  progress: (n: number) => void,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const fail = (error: ApiError) => {
      sessionError(error, "media");
      reject(error);
    };
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${base}/admin/media`);
    xhr.withCredentials = true;
    xhr.timeout = 60000;
    xhr.setRequestHeader("X-CSRF-Token", csrf);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => fail(new ApiError("NETWORK_ERROR"));
    xhr.ontimeout = () => fail(new ApiError("TIMEOUT"));
    xhr.onabort = () => fail(new ApiError("NETWORK_ERROR"));
    xhr.onload = () => {
      let body;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        fail(
          xhr.status >= 400
            ? responseError(xhr.status, null)
            : new ApiError("INVALID_RESPONSE"),
        );
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300)
        fail(responseError(xhr.status, body));
      else resolve(body);
    };
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    form.append("altAr", altAr);
    form.append("altEn", altEn);
    xhr.send(form);
  });
}
