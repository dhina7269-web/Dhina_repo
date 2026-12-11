export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/** Send the browser to the admin sign-in page, returning here afterwards. */
export const startLogin = () => {
  const here = window.location.pathname + window.location.search;
  const next = here.startsWith("/admin") && !here.startsWith("/admin/login") ? here : "/admin";
  window.location.assign(`/admin/login?next=${encodeURIComponent(next)}`);
};
