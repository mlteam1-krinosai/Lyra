/**
 * Heuristic: does the string look like Markdown?
 * Used to decide whether to render AI chat content with a markdown renderer.
 */
export function looksLikeMarkdown(text: string): boolean {
  if (!text || typeof text !== "string") return false;
  const t = text.trim();
  // Common markdown patterns (avoid false positives on plain sentences)
  return (
    /\*\*[^*]+\*\*/.test(t) || // **bold**
    /__[^_]+__/.test(t) || // __bold__
    /^#{1,6}\s/m.test(t) || // # header
    /^[-*]\s/m.test(t) || // - or * list
    /^\d+\.\s/m.test(t) || // 1. ordered list
    /`[^`]+`/.test(t) || // `code`
    /^```/m.test(t) || // ``` fenced block
    /\[[^\]]+\]\([^)]+\)/.test(t) || // [link](url)
    /^\s*>\s/m.test(t) // > blockquote
  );
}
