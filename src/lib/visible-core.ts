/** The part of `document` this needs (a stand-in in the tests). */
export interface VisibilitySource {
  readonly hidden: boolean
  addEventListener(type: "visibilitychange", listener: () => void): void
  removeEventListener(type: "visibilitychange", listener: () => void): void
}

type Subscribe = (listener: () => void) => () => void

/**
 * A store subscription that holds its notifications while the page is hidden
 * (the window minimised, closed to the tray, or behind the mini player) and
 * sends one as soon as it shows again, if anything changed meanwhile. What
 * only draws the screen (the song's clock, the sung line) does no work that
 * nobody sees; the store itself stays current for everything else.
 */
export function whileVisible(subscribe: Subscribe, doc: VisibilitySource | undefined): Subscribe {
  if (!doc) return subscribe
  return (listener) => {
    let missed = false
    const off = subscribe(() => {
      if (doc.hidden) missed = true
      else listener()
    })
    const onShow = () => {
      if (doc.hidden || !missed) return
      missed = false
      listener()
    }
    doc.addEventListener("visibilitychange", onShow)
    return () => {
      off()
      doc.removeEventListener("visibilitychange", onShow)
    }
  }
}
