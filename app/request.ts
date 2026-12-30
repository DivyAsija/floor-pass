export async function request<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const r = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: { "X-Floor-Pass": "1", ...(data ? { "Content-Type": "application/json" } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  const payload = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok || !payload) throw new Error(payload?.error ?? "We couldn’t connect. Please try again.");
  return payload as T;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
