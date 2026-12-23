import { memo, useEffect, useRef, useState } from "react"
import { useT, fill } from "../../lib/i18n"
import { PHOTOS, ambientArt, isPhoto, type AmbientArt, type FocusBackdrop } from "./prefs"

/**
 * What is behind focus mode's clock, by theme. Nothing here is drawn per
 * frame by script: the Cover theme's fields and the photographs move as CSS
 * transforms on plain images (the compositor scales them, nothing is painted
 * again), and a modest device or "reduce motion" (.still) holds them still.
 */
export const Backdrop = memo(function Backdrop({ theme, art, picture }: { theme: FocusBackdrop; art: string | null; picture: string | null }) {
  if (theme === "ambient") return <CoverAmbient art={art} />
  if (isPhoto(theme)) return <Photo key={theme} src={PHOTOS[theme].src} motion={theme} />
  if (theme === "picture") return picture ? <Photo key={picture.length} src={picture} motion="picture" /> : <div className="fb fb-minimal" aria-hidden="true" />
  if (theme === "flip") return <div className="fb fb-flip" aria-hidden="true" />
  return <div className="fb fb-minimal" aria-hidden="true" />
})

/** How long a new song's fields take to cross-fade over the last one's (focus.css agrees). */
const FADE_MS = 1800
let generation = 0

/**
 * The Cover theme, as Apple Music's full-screen player does it: the cover,
 * blurred into soft fields of its own colours, in three layers of the same
 * picture at different sizes, each turning and drifting very slowly its own
 * way; a vignette and a fine grain over them. A new song's fields fade in
 * over the last ones. Where the cover cannot be read, its colours (the
 * palette's) as a still gradient.
 */
function CoverAmbient({ art }: { art: string | null }) {
  const [gens, setGens] = useState<{ id: number; art: AmbientArt }[]>([])
  useEffect(() => {
    let alive = true
    void ambientArt(art).then((a) => {
      if (!alive) return
      if (!a) return setGens([])
      setGens((g) => (g.length && g[g.length - 1].art === a ? g : [...g.slice(-1), { id: ++generation, art: a }]))
    })
    return () => {
      alive = false
    }
  }, [art])
  // Once the new one is in, the old one goes.
  useEffect(() => {
    if (gens.length < 2) return
    const timer = setTimeout(() => setGens((g) => g.slice(-1)), FADE_MS + 100)
    return () => clearTimeout(timer)
  }, [gens])
  return (
    <div className="fb fb-ambient" aria-hidden="true">
      {gens.map((g, i) => (
        <div key={g.id} className={`amb-gen ${gens.length > 1 && i === gens.length - 1 ? "amb-in" : ""}`}>
          <img className="amb-layer amb-1" src={g.art.base} alt="" draggable={false} />
          <img className="amb-layer amb-2" src={g.art.soft} alt="" draggable={false} />
          <img className="amb-layer amb-3" src={g.art.soft} alt="" draggable={false} />
        </div>
      ))}
      <div className="amb-shade" />
      <div className="fb-grain" />
    </div>
  )
}

/**
 * A photograph (or the listener's picture), slowly moving closer and across
 * and back (a Ken Burns move of half a minute), tinted a little towards the
 * cover's main colour, which changes with the song. It shows once loaded.
 */
function Photo({ src, motion }: { src: string; motion: string }) {
  const [ready, setReady] = useState(false)
  const img = useRef<HTMLImageElement>(null)
  // From the cache it may be complete before React sees the load.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth) setReady(true)
  }, [])
  return (
    <div className={`fb fb-photo kb-${motion} ${ready ? "ready" : ""}`} aria-hidden="true">
      <img ref={img} className="fb-photo-img" src={src} alt="" draggable={false} decoding="async" onLoad={() => setReady(true)} />
      <div className="fb-tint" />
      <div className="fb-photo-shade" />
    </div>
  )
}

/** The photograph's credit, small in a corner. */
export function PhotoCredit({ theme }: { theme: FocusBackdrop }) {
  const t = useT()
  if (!isPhoto(theme)) return null
  return <div className="focus-credit">{fill(t.focusPhotoCredit, { name: PHOTOS[theme].credit })}</div>
}
