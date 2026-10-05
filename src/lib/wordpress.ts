import "server-only";

const wpRoot = process.env.WORDPRESS_URL?.replace(/\/$/, "");

function requireConfig() {
  if (!wpRoot || !process.env.EPIC_ADMIN_CLIENT_SECRET) {
    throw new Error("WordPress dashboard connection is not configured");
  }
  return { root: wpRoot, clientSecret: process.env.EPIC_ADMIN_CLIENT_SECRET };
}

export async function wordpressRequest<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const { root, clientSecret } = requireConfig();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  else headers["X-Epic-Admin-Client"] = clientSecret;
  Object.assign(headers, options.headers ?? {});
  const response = await fetch(`${root}/wp-json/epic-admin/v1/${path.replace(/^\//, "")}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
    redirect: "error",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload.message === "string" ? payload.message : "WordPress could not complete the request";
    const error = new Error(message);
    Object.assign(error, { status: response.status, payload });
    throw error;
  }
  return payload as T;
}

export function wordpressOrigin() {
  if (!wpRoot) throw new Error("WORDPRESS_URL is not configured");
  return new URL(wpRoot).origin;
}
