/**
 * ngrok free tier returns an HTML browser warning for API calls unless this header is set.
 * Harmless on non-ngrok URLs (FastAPI ignores unknown request headers).
 */
export const FASTAPI_FETCH_HEADERS: HeadersInit = {
  "ngrok-skip-browser-warning": "true",
};

/**
 * Normalized API origin for building paths. Avoids 404s from:
 * - trailing slash + `/ai/chat` → `//ai/chat`
 * - accidental `/ai/chat` in env (would become `.../ai/chat/ai/chat`)
 */
export function getFastApiBaseUrl(): string {
  let u = (import.meta.env.VITE_FASTAPI_URL as string | undefined)?.trim() ?? "";
  u = u.replace(/\/+$/, "");
  u = u.replace(/\/ai\/chat\/?$/i, "");
  return u.replace(/\/+$/, "");
}
