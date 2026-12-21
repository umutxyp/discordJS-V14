/**
 * Which key a shortcut means (no imports, so it is tested on its own).
 *
 * A Latin layout goes by the character, whatever Caps Lock says ("F" is f). A
 * layout whose key makes no Latin character (Russian, Ukrainian, Greek,
 * Arabic…) goes by the key's place on the keyboard, so Ctrl+F still searches
 * where that key types "а".
 */
const PLACES: Record<string, string> = { BracketLeft: "[", BracketRight: "]", Comma: ",", Slash: "/" }

export function shortcutKey(key: string, code: string): string | null {
  if (key.length === 1 && /^[\x21-\x7e]$/.test(key)) return key.toLowerCase()
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter && key.length === 1) return letter[1].toLowerCase()
  if (key.length === 1 && PLACES[code]) return PLACES[code]
  return null
}
