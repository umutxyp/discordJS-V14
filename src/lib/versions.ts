/** Version strings compared and picked for "What's new" (ui/WhatsNew.tsx). No side effects: tested in tests/versions.test.ts. */

/** "1.10.2" > "1.9.0": compared number by number; a missing part counts as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  const pb = b.split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d
  }
  return 0
}

/**
 * Of the versions that have highlights, those to tell about: newer than the
 * last one seen, up to the one running. Nothing seen yet (the sheet came with
 * an update from a version before it) counts as "just this one".
 */
export function versionsToShow(withHighlights: string[], current: string, seen: string | null): string[] {
  return withHighlights.filter((v) => compareVersions(v, current) <= 0 && (seen ? compareVersions(v, seen) > 0 : compareVersions(v, current) === 0))
}
