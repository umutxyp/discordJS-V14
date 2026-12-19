import { useStore } from "../lib/store"
import { formatTime } from "../lib/format"
import { useT } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import {
  playerStore,
  timeStore,
  toggle,
  next,
  previous,
  seek,
  setVolume,
  toggleMute,
  toggleShuffle,
  cycleRepeat,
  like,
  toggleRadio,
} from "../player/player"
import { uiStore, togglePanel, setNowPlaying } from "./ui"
import { adStore } from "../player/ads"
import { planStore, showPremium } from "../lib/plan"
import { navigate } from "../lib/app"
import { Art, Slider } from "./common"
import { ArtistLink } from "./Cards"
import { SleepTimer } from "./SleepTimer"
import { Heart, Mini, Next, Pause, Play, Prev, Quote, QueueIcon, Radio, Repeat, Shuffle, Volume } from "./icons"

export function PlayerBar() {
  const t = useT()
  const s = useStore(playerStore)
  const ui = useStore(uiStore)
  const track = s.index >= 0 ? s.queue[s.index] : null
  const liked = !!(track?.videoId && s.liked[track.videoId])
  const ad = useStore(adStore)
  const plan = useStore(planStore)
  const playing = ad ? !ad.paused : s.playing
  // Lit only while the panel can be seen: Now Playing covers it.
  const panel = ui.nowPlaying ? null : ui.panel

  return (
    <footer className="player-bar">
      <div className="np">
        {!track && !ad && <img className="np-idle" src="/brand-wave.png" alt="" draggable={false} />}
        {ad && (
          <div className="np-ad" role="status" aria-live="polite">
            <span className="ad-badge">{t.adLabel}</span>
            <div className="np-text">
              <div className="np-title">{t.adPlaying}</div>
              {showPremium(plan) ? (
                <button className="link-btn" onClick={() => navigate({ name: "premium" })}>
                  {t.adUpsell}
                </button>
              ) : (
                <div className="np-artist">{t.adThanks}</div>
              )}
            </div>
          </div>
        )}
        {track && !ad && (
          <>
            <button className="np-art-btn" aria-label={t.nowPlaying} title={t.nowPlaying} aria-expanded={ui.nowPlaying} onClick={() => setNowPlaying(!ui.nowPlaying)}>
              <Art className="np-art" src={track.artwork} />
            </button>
            <div className="np-text">
              <div className="np-title" title={track.title}>
                {track.title}
              </div>
              <div className="np-artist">
                <ArtistLink line={track.artist} />
              </div>
            </div>
            <button className={`icon-btn ${liked ? "on" : ""}`} style={{ marginLeft: 4 }} aria-label={liked ? t.liked : t.like} onClick={() => void like()}>
              <Heart size={18} filled={liked} />
            </button>
          </>
        )}
      </div>

      <div className="transport">
        <div className="buttons">
          <button className={`icon-btn dim ${s.shuffle ? "on" : ""}`} aria-label={t.shuffle} aria-pressed={s.shuffle} onClick={toggleShuffle}>
            <Shuffle size={17} />
          </button>
          <button className="icon-btn" aria-label={t.previous} disabled={!track || !!ad} onClick={() => void previous()}>
            <Prev size={19} />
          </button>
          <button className={`play-btn ${s.waiting && !ad ? "loading" : ""}`} aria-label={playing ? t.pause : t.play} aria-busy={s.waiting && !ad} disabled={!track && !ad} onClick={toggle}>
            {s.waiting && !ad ? <span className="spinner" /> : playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
          <button className="icon-btn" aria-label={t.next} disabled={!track || !!ad} onClick={() => void next()}>
            <Next size={19} />
          </button>
          <button className={`icon-btn dim ${s.repeat !== "off" ? "on" : ""}`} aria-label={t.repeat} onClick={cycleRepeat}>
            <Repeat size={17} one={s.repeat === "one"} />
          </button>
        </div>
        {ad ? <AdTimeline remaining={ad.remaining} duration={ad.duration} /> : <Timeline />}
      </div>

      <div className="extras">
        {track && (s.loading || s.downloaded > 0) && (
          <span className={`quality ${s.downloaded >= 1 ? "done" : ""}`} title={s.downloaded >= 1 ? t.cached : `${t.downloading} ${Math.round(s.downloaded * 100)}%`}>
            {s.downloaded >= 1 ? "HQ" : `${Math.round(s.downloaded * 100)}%`}
          </span>
        )}
        <button className={`icon-btn ${s.radio ? "on" : ""}`} aria-label={t.radio} aria-pressed={s.radio} title={t.radio} onClick={toggleRadio}>
          <Radio size={17} />
        </button>
        <button className={`icon-btn ${panel === "lyrics" ? "on" : ""}`} aria-label={t.lyrics} title={t.lyrics} aria-pressed={panel === "lyrics"} onClick={() => togglePanel("lyrics")}>
          <Quote size={17} />
        </button>
        <button className={`icon-btn ${panel === "queue" ? "on" : ""}`} aria-label={t.queue} title={t.queue} aria-pressed={panel === "queue"} onClick={() => togglePanel("queue")}>
          <QueueIcon size={17} />
        </button>
        <SleepTimer />
        <button className="icon-btn" aria-label={t.mute} aria-pressed={s.muted} onClick={toggleMute}>
          <Volume size={17} level={s.muted ? 0 : s.volume} />
        </button>
        <Slider className="volume" label={t.volume} value={s.muted ? 0 : s.volume} max={1} onChange={setVolume} />
        <button className="icon-btn" aria-label={t.miniPlayer} title={t.miniPlayer} onClick={() => void ipc.miniToggle()}>
          <Mini size={17} />
        </button>
      </div>
    </footer>
  )
}

/** The ad's progress: it cannot be skipped or seeked. */
function AdTimeline({ remaining, duration }: { remaining: number; duration: number }) {
  const t = useT()
  const elapsed = Math.max(0, duration - remaining)
  return (
    <div className="timeline ad">
      <span>{formatTime(elapsed)}</span>
      <div className="ad-progress" role="progressbar" aria-label={t.adPlaying} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={elapsed}>
        <div style={{ width: `${duration ? (elapsed / duration) * 100 : 0}%` }} />
      </div>
      <span>{formatTime(duration)}</span>
    </div>
  )
}

/** Separate component: re-renders four times a second without touching the rest of the bar. */
function Timeline() {
  const t = useT()
  const { position, duration } = useStore(timeStore)
  const downloaded = useStore(playerStore, (s) => s.downloaded)
  return (
    <div className="timeline">
      <span>{formatTime(position)}</span>
      <Slider label={t.duration} value={position} max={duration} buffered={downloaded} onCommit={seek} />
      <span>{formatTime(duration)}</span>
    </div>
  )
}
