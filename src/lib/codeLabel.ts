/**
 * Turn a backend code such as `ITEM_NOT_RECEIVED` or `item-not-received` into
 * readable text ("Item not received"), for places that used to fall back to an
 * internal id because nothing friendlier was at hand.
 */
export function codeLabel(code: string | null | undefined, fallback = "—"): string {
  const words = (code ?? "").trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ").toLowerCase();
  if (!words) return fallback;
  return words.charAt(0).toUpperCase() + words.slice(1);
}
