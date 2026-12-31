/**
 * The mailbox customers' answers arrive in. By default the same account that
 * sends (SMTP_USER / SMTP_PASS), read at imap.<provider> instead of
 * smtp.<provider>. IMAP_HOST, IMAP_PORT, IMAP_USER and IMAP_PASS change that;
 * IMAP_HOST=off switches reading off.
 */
export function inboxConfig(env: NodeJS.ProcessEnv = process.env) {
  const smtp = env.SMTP_HOST?.trim() || "";
  const host = env.IMAP_HOST?.trim() || (/^smtp\./i.test(smtp) ? smtp.replace(/^smtp\./i, "imap.") : "");
  const user = env.IMAP_USER || env.SMTP_USER || "";
  const pass = env.IMAP_PASS || env.SMTP_PASS || "";
  if (!smtp || smtp === "log" || !host || host === "off" || !user || !pass) return null;
  const port = Number(env.IMAP_PORT) || 993;
  return { host, port, user, pass };
}

/**
 * Where answers to our emails should go: the mailbox the panel reads, or the
 * company's address when it reads none.
 */
export function answersTo(companyEmail: string | undefined): string | undefined {
  const user = inboxConfig()?.user;
  return (user?.includes("@") ? user : companyEmail) || undefined;
}
