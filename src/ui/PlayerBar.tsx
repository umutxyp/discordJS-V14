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
import { Art, Slider } from "./common"
import { Heart, Mini, Next, Pause, Play, Prev, Quote, QueueIcon, Radio, Repeat, Shuffle, Volume } from "./icons"

export function PlayerBar() {
  const t = useT()
  const s = useStore(playerStore)
  const ui = useStore(uiStore)
  const track = s.index >= 0 ? s.queue[s.index] : null
  const liked = !!(track?.videoId && s.liked[track.videoId])

  return (
    <footer className="player-bar">
      <div className="np">
        {!track && <img className="np-idle" src="/brand-wave.png" alt="" draggable={false} />}
        {track && (
          <>
            <button className="np-art-btn" aria-label={t.nowPlaying} onClick={() => setNowPlaying(!ui.nowPlaying)}>
              <Art className="np-art" src={track.artwork} />
            </button>
            <div className="np-text">
              <div className="np-title" title={track.title}>
                {track.title}
              </div>
              <div className="np-artist">{track.artist}</div>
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
          <button className="icon-btn" aria-label={t.previous} disabled={!track} onClick={() => void previous()}>
            <Prev size={19} />
          </button>
          <button className={`play-btn ${s.loading ? "loading" : ""}`} aria-label={s.playing ? t.pause : t.play} disabled={!track} onClick={toggle}>
            {s.loading && !s.playing ? <span className="spinner" /> : s.playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
          <button className="icon-btn" aria-label={t.next} disabled={!track} onClick={() => void next()}>
            <Next size={19} />
          </button>
          <button className={`icon-btn dim ${s.repeat !== "off" ? "on" : ""}`} aria-label={t.repeat} onClick={cycleRepeat}>
            <Repeat size={17} one={s.repeat === "one"} />
          </button>
        </div>
        <Timeline />
      </div>

      <div className="extras">
        {track && (
          <span className={`quality ${s.downloaded >= 1 ? "done" : ""}`} title={s.downloaded >= 1 ? t.cached : `${t.downloading} ${Math.round(s.downloaded * 100)}%`}>
            {s.downloaded >= 1 ? "HQ" : `${Math.round(s.downloaded * 100)}%`}
          </span>
        )}
        <button className={`icon-btn ${s.radio ? "on" : ""}`} aria-label={t.radio} aria-pressed={s.radio} title={t.radio} onClick={toggleRadio}>
          <Radio size={17} />
        </button>
        <button className={`icon-btn ${ui.panel === "lyrics" ? "on" : ""}`} aria-label={t.lyrics} title={t.lyrics} onClick={() => togglePanel("lyrics")}>
          <Quote size={17} />
        </button>
        <button className={`icon-btn ${ui.panel === "queue" ? "on" : ""}`} aria-label={t.queue} title={t.queue} onClick={() => togglePanel("queue")}>
          <QueueIcon size={17} />
        </button>
        <button className="icon-btn" aria-label={s.muted ? t.volume : t.mute} onClick={toggleMute}>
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
