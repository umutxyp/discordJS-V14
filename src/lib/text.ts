// Case folding that is the same on every computer. toLocaleLowerCase() with no
// locale follows the system's language: on a Turkish or Azerbaijani system "I"
// becomes "ı", so "Imagine" no longer matches "imagine". toLowerCase() maps the
// same everywhere; "İ" becomes "i" plus a combining dot, which is dropped here.

/** Lower case, the same on every system ("İstanbul" and "ISTANBUL" → "istanbul"). */
export function lower(s: string): string {
  return s.toLowerCase().replace(/i\u0307/g, "i")
}

/** Upper case, the same on every system ("i" → "I", not the Turkish "İ"). */
export function upper(s: string): string {
  return s.toUpperCase()
}
