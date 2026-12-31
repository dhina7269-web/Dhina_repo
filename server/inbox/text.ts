/** Reading an email's headers and text. No mailbox or database here. */

/** "Re: RE: Fwd: Your quote" → "your quote", to compare subjects. */
export const bareSubject = (s: string) =>
  s.replace(/\s+/g, " ").trim().replace(/^(?:(?:re|fw|fwd|aw|sv)(?:\[\d+\])?\s*:\s*)+/i, "").toLowerCase();

export type ThreadHeaders = { answers: string[]; automatic: boolean };

/** The message ids an email answers, and whether a machine wrote it. */
export function threadHeaders(raw: string): ThreadHeaders {
  const lines = raw.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/);
  const get = (name: string) =>
    lines.filter(l => l.toLowerCase().startsWith(`${name}:`)).map(l => l.slice(name.length + 1).trim()).join(" ");
  const ids = `${get("in-reply-to")} ${get("references")}`.match(/<[^<>\s]{1,498}>/g) ?? [];
  const auto = get("auto-submitted").toLowerCase();
  return { answers: [...new Set(ids)].slice(-50), automatic: Boolean(auto && auto !== "no") };
}

const QUOTE_START = [
  // Gmail, Apple Mail: "On Mon, 5 Jan 2026 at 10:00, OPRL <x@y> wrote:", often over two lines.
  /^[ \t]*On [^\n]{5,250}(?:\n[^\n]{0,250}){0,2}?wrote:[ \t]*$/m,
  // Any language: a line ending in ":" right before the ">" lines.
  /^(?!>)[^\n]{5,300}:[ \t]*\n(?:[ \t]*\n){0,2}(?=>)/m,
  /^[ \t]*-{2,}[ \t]*Original Message[ \t]*-{2,}/im,
  /^[ \t]*_{20,}[ \t]*$/m,
  /^\*?From:\*? [^\n]+\n(?:[^\n]+\n)?\*?(?:Sent|Date):/m,
];

/**
 * Only what the customer wrote, without our own email repeated below it.
 * Answers typed between or under the quoted lines keep the whole text.
 */
export function newText(body: string): string {
  const text = body.replace(/\r\n?/g, "\n").trim();
  const starts = QUOTE_START.map(r => text.search(r)).filter(i => i > 0);
  if (!starts.length) return text;
  const at = Math.min(...starts);
  const top = text.slice(0, at).trim();
  const below = text.slice(at).split("\n");
  const firstQuoted = below.findIndex(l => l.startsWith(">"));
  const writtenBelow = firstQuoted > -1 && below.slice(firstQuoted).some(l => l.trim() && !l.startsWith(">"));
  return top && !writtenBelow ? top : text;
}
