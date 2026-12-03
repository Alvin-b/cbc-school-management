/**
 * Auth entry points served by the Worker by createFreebuffAuth (see
 * node_modules/@freebuff/auth/AGENTS.md):
 *   sign in  — link to /auth/freebuff/signin?returnTo=<path>
 *   sign out — POST form to /auth/freebuff/signout (never a plain link)
 *   session  — GET /auth/freebuff/session (display only; the server decides)
 *
 * Keep these as absolute paths: a relative or partially built URL such as
 * "/signin/../auth/freebuff/signin" resolves differently depending on the
 * current route and lands the visitor back on the sign-in screen.
 */
export const AUTH = {
  signin: '/auth/freebuff/signin',
  signout: '/auth/freebuff/signout',
  callback: '/auth/freebuff/callback',
  session: '/auth/freebuff/session',
};

/** Local path only — never an absolute URL, so the Worker can reject off-site returns. */
export const signInUrl = (returnTo = '/') =>
  `${AUTH.signin}?returnTo=${encodeURIComponent(returnTo)}`;
