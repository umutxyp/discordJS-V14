import type { SVGProps } from "react"

/** One stroke family for the whole app (24px grid, 1.75 stroke, round caps). */
type P = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 20, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  )
}

export const Home = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 10.5 12 4l8.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z" />
  </Svg>
)
export const Search = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </Svg>
)
export const Heart = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} fill={filled ? "currentColor" : "none"}>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
  </Svg>
)
export const ListMusic = (p: P) => (
  <Svg {...p}>
    <path d="M4 6h11M4 11h11M4 16h7" />
    <path d="M17 18.5V9l4-1" />
    <circle cx="15" cy="18.5" r="2" />
  </Svg>
)
export const Clock = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
)
export const Gear = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Svg>
)
export const Play = (p: P) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" />
  </Svg>
)
export const Pause = (p: P) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <rect x="6" y="5" width="4.2" height="14" rx="1.2" />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />
  </Svg>
)
export const Next = (p: P) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <path d="M3.5 6.3v11.4a1 1 0 0 0 1.55.83L13 13.2v4.5a1 1 0 0 0 1.55.83l7.9-5.7a1 1 0 0 0 0-1.66l-7.9-5.7A1 1 0 0 0 13 6.3v4.5L5.05 5.47A1 1 0 0 0 3.5 6.3z" />
  </Svg>
)
export const Prev = (p: P) => (
  <Svg {...p} fill="currentColor" stroke="none" style={{ transform: "scaleX(-1)" }}>
    <path d="M3.5 6.3v11.4a1 1 0 0 0 1.55.83L13 13.2v4.5a1 1 0 0 0 1.55.83l7.9-5.7a1 1 0 0 0 0-1.66l-7.9-5.7A1 1 0 0 0 13 6.3v4.5L5.05 5.47A1 1 0 0 0 3.5 6.3z" />
  </Svg>
)
export const Shuffle = (p: P) => (
  <Svg {...p}>
    <path d="M16 4h4v4M20 4l-6.5 6.5M4 20l5.5-5.5M16 20h4v-4M20 20 4 4" />
  </Svg>
)
export const Repeat = ({ one, ...p }: P & { one?: boolean }) => (
  <Svg {...p}>
    <path d="M17 2.5 20.5 6 17 9.5" />
    <path d="M3.5 11.5V10a4 4 0 0 1 4-4h13" />
    <path d="M7 21.5 3.5 18 7 14.5" />
    <path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13" />
    {one && <path d="M11.5 10.5 12.5 10v4" strokeWidth={1.6} />}
  </Svg>
)
export const Volume = ({ level = 1, ...p }: P & { level?: number }) => (
  <Svg {...p}>
    <path d="M4 9.5h3l4.5-4v13L7 14.5H4z" fill="currentColor" />
    {level > 0 && <path d="M15 9.5a3.5 3.5 0 0 1 0 5" />}
    {level > 0.5 && <path d="M17.8 7a7 7 0 0 1 0 10" />}
    {level === 0 && <path d="m16 10 4 4m0-4-4 4" />}
  </Svg>
)
export const QueueIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 6h12M3.5 11h12M3.5 16h7" />
    <path d="M15 14.5v5l4-2.5z" fill="currentColor" />
  </Svg>
)
export const Quote = (p: P) => (
  <Svg {...p}>
    <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" />
    <path d="M8 10h8M8 13h5" />
  </Svg>
)
export const Mini = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
    <rect x="11.5" y="12" width="7" height="5" rx="1.2" fill="currentColor" stroke="none" />
  </Svg>
)
export const Expand = (p: P) => (
  <Svg {...p}>
    <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
  </Svg>
)
export const ChevronLeft = (p: P) => (
  <Svg {...p}>
    <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
  </Svg>
)
export const ChevronRight = (p: P) => (
  <Svg {...p}>
    <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
  </Svg>
)
export const ChevronDown = (p: P) => (
  <Svg {...p}>
    <path d="m5.5 9 6.5 6.5L18.5 9" />
  </Svg>
)
export const More = (p: P) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <circle cx="5.5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="18.5" cy="12" r="1.7" />
  </Svg>
)
export const Radio = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="2" />
    <path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14" />
  </Svg>
)
/** Artists (the ones the listener follows). */
export const Mic = (p: P) => (
  <Svg {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
  </Svg>
)
export const Plus = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
export const Close = (p: P) => (
  <Svg {...p}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Svg>
)
/** Focus mode: the screen's four corners around a small clock. */
export const Focus = (p: P) => (
  <Svg {...p}>
    <path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" />
    <circle cx="12" cy="12" r="3.75" />
    <path d="M12 10.25V12l1.1.8" />
  </Svg>
)
export const ThumbDown = (p: P) => (
  <Svg {...p}>
    <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.7a2 2 0 0 0-2 1.7l-1.4 9A2 2 0 0 0 4.3 15zM17 2h2.7A2.3 2.3 0 0 1 22 4.3v6.4a2.3 2.3 0 0 1-2.3 2.3H17" />
  </Svg>
)
export const Download = (p: P) => (
  <Svg {...p}>
    <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19.5h14" />
  </Svg>
)
export const Palette = (p: P) => (
  <Svg {...p}>
    <path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7h2a4 4 0 0 0 4-4c0-4-3.8-7.2-8.5-7.2z" />
    <circle cx="7.5" cy="11.5" r="1" />
    <circle cx="10" cy="7.5" r="1" />
    <circle cx="14.5" cy="7.5" r="1" />
  </Svg>
)
export const Check = (p: P) => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
)
export const External = (p: P) => (
  <Svg {...p}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
  </Svg>
)
export const Sparkle = (p: P) => (
  <Svg {...p}>
    <path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9z" />
  </Svg>
)
export const Note = (p: P) => (
  <Svg {...p}>
    <path d="M9 18V5.5l11-2V16" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="17.5" cy="16" r="2.5" />
  </Svg>
)
export const Discord = (p: P) => (
  <svg width={p.size ?? 20} height={p.size ?? 20} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M19.6 5.3A17.5 17.5 0 0 0 15.3 4l-.2.4a12.6 12.6 0 0 1 3.8 1.9 13 13 0 0 0-11.8 0 12.6 12.6 0 0 1 3.8-1.9L10.7 4a17.5 17.5 0 0 0-4.3 1.3C3.7 9.3 3 13.2 3.3 17.1a17.6 17.6 0 0 0 5.3 2.7l1.1-1.8a11.4 11.4 0 0 1-1.8-.9l.4-.3a12.5 12.5 0 0 0 11.4 0l.4.3a11.4 11.4 0 0 1-1.8.9l1.1 1.8a17.6 17.6 0 0 0 5.3-2.7c.4-4.5-.7-8.4-3.1-11.8zM9.3 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm5.4 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z" />
  </svg>
)
export const Moon = (p: P) => (
  <Svg {...p}>
    <path d="M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.5 7.5 0 1 0 10.1 10.1z" />
  </Svg>
)
/** No network: a cloud, struck through. */
export const CloudOff = (p: P) => (
  <Svg {...p}>
    <path d="M7 18.5h10.5a4 4 0 0 0 .9-7.9 6 6 0 0 0-10.6-2.4M6.2 9.6A4.5 4.5 0 0 0 7 18.5M3.5 3.5l17 17" />
  </Svg>
)
export const LinkIcon = (p: P) => (
  <Svg {...p}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </Svg>
)
/** Your recap: bars of a listening chart. */
export const Chart = (p: P) => (
  <Svg {...p}>
    <path d="M4 20h16" />
    <path d="M7 16.5V11M12 16.5V6.5M17 16.5v-3.5" />
  </Svg>
)
/** Invite friends: a person with a plus. */
export const UserPlus = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M3.5 19.5a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" />
  </Svg>
)
/** The equalizer: three upright sliders, their knobs at different heights. */
export const Sliders = (p: P) => (
  <Svg {...p}>
    <path d="M6 4v8.5M6 16.5V20M12 4v2.5M12 10.5V20M18 4v6.5M18 14.5V20" />
    <circle cx="6" cy="14.5" r="2" />
    <circle cx="12" cy="8.5" r="2" />
    <circle cx="18" cy="12.5" r="2" />
  </Svg>
)
/** Locked (part of Premium): a small padlock. */
export const Lock = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
  </Svg>
)

/* Sound effects (ui/EffectsPicker.tsx): one picture each. */
/** No effect: the music as it is, one calm wave. */
export const FxOff = (p: P) => (
  <Svg {...p}>
    <path d="M3 12c1.5 0 1.5-3 3-3s1.5 6 3 6 1.5-6 3-6 1.5 6 3 6 1.5-3 3-3 1.5 3 3 3" opacity="0.55" />
    <path d="M4 20 20 4" />
  </Svg>
)
/** 8D audio: a head with the sound circling round it. */
export const Fx8d = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.5" />
    <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-20 12 12)" />
    <circle cx="19.6" cy="8.4" r="1" fill="currentColor" stroke="none" />
  </Svg>
)
/** Concert hall: a hall's front, columns under a roof. */
export const FxHall = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 9 12 4l8.5 5zM4 20.5h16M5.5 18h13" />
    <path d="M7 11.5V18M10.3 11.5V18M13.7 11.5V18M17 11.5V18" />
  </Svg>
)
/** Wide stereo: the sound pushed out to both sides. */
export const FxWide = (p: P) => (
  <Svg {...p}>
    <path d="M12 7v10" />
    <path d="M8.5 12H3m0 0 2.8-2.8M3 12l2.8 2.8M15.5 12H21m0 0-2.8-2.8M21 12l-2.8 2.8" />
  </Svg>
)
/** Karaoke: a hand-held microphone. */
export const FxKaraoke = (p: P) => (
  <Svg {...p}>
    <circle cx="15.5" cy="8.5" r="4" />
    <path d="m12.6 11.4-7.4 7.4a1.3 1.3 0 0 0 1.8 1.8l7.4-7.4" />
    <path d="m13 6 4.9 4.9" />
  </Svg>
)
/** Lo-fi radio: an old radio with its aerial. */
export const FxRadio = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="8.5" width="17" height="11.5" rx="2.5" />
    <path d="M7 8.5 16 4" />
    <circle cx="9" cy="14.25" r="2.75" />
    <path d="M15 12.5h2.5M15 16h2.5" />
  </Svg>
)
/** Party next door: a closed door, the music coming through. */
export const FxDoor = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 20.5V5A1.5 1.5 0 0 1 6 3.5h7A1.5 1.5 0 0 1 14.5 5v15.5M2.5 20.5h14" />
    <path d="M11.5 12.5v.01" />
    <path d="M17.5 9.5a3.5 3.5 0 0 1 0 5M20 7.5a6.5 6.5 0 0 1 0 9" />
  </Svg>
)

/** Beatra's mark: the seven bars of the app icon, in the text colour (white on
 *  the dark theme), with no tile behind it. The tile is only the app icon. */
export const BeatraMark = ({ className, label }: { className?: string; label?: string }) => (
  <svg className={className} viewBox="0 0 252 130" fill="currentColor" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
    <rect x="0" y="48" width="28" height="48" rx="7" />
    <rect x="37" y="34" width="28" height="83" rx="7" />
    <rect x="75" y="14" width="28" height="116" rx="7" />
    <rect x="112" y="19" width="28" height="89" rx="7" />
    <rect x="149" y="0" width="28" height="101" rx="7" />
    <rect x="187" y="24" width="28" height="82" rx="7" />
    <rect x="224" y="48" width="28" height="48" rx="7" />
  </svg>
)
