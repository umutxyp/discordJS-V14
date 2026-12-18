/** Which system the app runs on, from the web view's user agent. No side effects: the mini player imports it. */
export function detectPlatform(): "macos" | "windows" | "linux" {
  const ua = navigator.userAgent
  if (/Mac OS X|Macintosh/.test(ua)) return "macos"
  if (/Windows/.test(ua)) return "windows"
  return "linux"
}
