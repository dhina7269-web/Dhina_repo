import { orCall } from "./settings";

/** POST to our own server. Rejects with a message that can be shown as it is. */
export async function post<T = object>(url: string, body: object): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error("Please check your internet connection and try again.");
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) throw new Error(data.message || `That did not work. Please try again${orCall}.`);
  return data as T;
}
