// lib/validation.ts — shared input checks, safe to import on client and server.

/**
 * Returns an error message for an unacceptable submission link, or null if it's fine.
 * Same rules the student dashboard shows in the browser; the API enforces them too,
 * so a hand-crafted request can't store a javascript:/data:/localhost "link".
 */
export function linkError(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return "A link is required";
  if (trimmed.length > 2048) return "Link is too long";
  let parsed: URL;
  try { parsed = new URL(trimmed); } catch { return "Enter a valid URL (e.g. https://github.com/you/project)"; }
  if (parsed.protocol !== "https:") return "Link must start with https://";
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return "Localhost links are not allowed";
  if (parsed.hostname === "github.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return "GitHub link must include a repository (e.g. github.com/user/repo)";
  }
  return null;
}
