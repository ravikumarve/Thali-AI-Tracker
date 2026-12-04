/**
 * Who may read deployment-wide scan telemetry.
 *
 * Two ways in, both decided on the server:
 *  1. `users.role === "admin"` — set deliberately on that one account.
 *  2. The account email appears in the `ADMIN_EMAILS` deployment variable
 *     (comma separated, case-insensitive).
 *
 * With neither set, nobody is an admin. That default matters: the usage view
 * shows AI spend for the whole deployment, not just your own scans.
 */

export interface AdminCandidate {
  email?: string | null;
  role?: string | null;
}

export function parseAdminEmails(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

export function isAdminUser(
  user: AdminCandidate | null | undefined,
  allowList: string[],
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const email = user.email?.trim().toLowerCase();
  if (!email) return false;
  return allowList.includes(email);
}
