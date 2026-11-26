import { useMemo, useRef, useState } from 'react';
import { RiPauseFill, RiPlayFill, RiPhoneLine } from 'react-icons/ri';
import './CallRecordingPlayer.css';

interface Props {
  recordId: string;
  audioUrl?: string;
  /** Duration as shown in the call log, e.g. "2 daq 45 sek". Used until the audio reports its own. */
  durationText: string;
  when: string;
  /** Call direction label, e.g. "Kiruvchi". */
  kind?: string;
  missed?: boolean;
}

const BAR_COUNT = 44;
const SPEEDS = [1, 1.5, 2];

/** Parses "2 daq 45 sek" / "45 sek" into seconds. */
const parseDuration = (text: string) => {
  const min = /(\d+)\s*daq/.exec(text);
  const sec = /(\d+)\s*sek/.exec(text);
  return (min ? Number(min[1]) * 60 : 0) + (sec ? Number(sec[1]) : 0);
};

const fmt = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Stable pseudo-waveform per record, so the shape doesn't jump between renders. */
const makeBars = (seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: BAR_COUNT }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const noise = ((h >>> 0) % 1000) / 1000;
    const envelope = 0.55 + 0.45 * Math.sin((i / BAR_COUNT) * Math.PI);
    return Math.round((0.22 + noise * 0.78) * envelope * 100);
  });
};

export default function CallRecordingPlayer({ recordId, audioUrl, durationText, when, kind, missed }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [broken, setBroken] = useState(false); // file missing, e.g. a recording from an old session
  const bars = useMemo(() => makeBars(recordId), [recordId]);

  const duration = mediaDuration || parseDuration(durationText);
  const available = Boolean(audioUrl) && !broken;
  const progress = duration > 0 ? Math.min(1, current / duration) : 0;

  if (missed || duration === 0) {
    return (
      <div className="crp crp-empty">
        <span className="crp-empty-icon"><RiPhoneLine size={16} /></span>
        <span className="crp-empty-text">
          <span>{missed ? "Javobsiz qo'ng'iroq" : "Yozuv yo'q"}</span>
          <span className="crp-empty-when">{when}</span>
        </span>
      </div>
    );
  }

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
    } else {
      a.playbackRate = speed;
      a.play().catch(() => setPlaying(false));
    }
  };

  const seekTo = (ratio: number) => {
    const a = audioRef.current;
    if (!a || !duration) return;
    const t = Math.min(1, Math.max(0, ratio)) * duration;
    a.currentTime = t;
    setCurrent(t);
  };

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div className={`crp ${available ? '' : 'is-unavailable'} ${playing ? 'is-playing' : ''}`}>
      <button
        type="button"
        className="crp-play"
        onClick={toggle}
        disabled={!available}
        aria-label={playing ? "Pauza" : "Eshitish"}
        title={
          available
            ? (playing ? 'Pauza' : 'Eshitish')
            : audioUrl
              ? "Yozuv fayli topilmadi: u faqat brauzerda saqlangan va sahifa yangilanganda o'chgan"
              : "Bu qo'ng'iroq yozib olinmagan"
        }
      >
        {playing ? <RiPauseFill size={18} /> : <RiPlayFill size={18} />}
      </button>

      <div className="crp-main">
        <div
          className="crp-wave"
          role="slider"
          tabIndex={available ? 0 : -1}
          aria-label="Yozuv joyi"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={`${fmt(current)} / ${fmt(duration)}`}
          aria-disabled={!available}
          onClick={(e) => {
            if (!available) return;
            const r = e.currentTarget.getBoundingClientRect();
            seekTo((e.clientX - r.left) / r.width);
          }}
          onKeyDown={(e) => {
            if (!available || !duration) return;
            if (e.key === 'ArrowRight') { e.preventDefault(); seekTo((current + 5) / duration); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo((current - 5) / duration); }
          }}
        >
          {bars.map((h, i) => (
            <span
              key={i}
              className={`crp-bar ${(i + 0.5) / BAR_COUNT <= progress ? 'is-played' : ''}`}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>

        <div className="crp-meta">
          <span className="crp-label">
            {when}{kind ? ` · ${kind}` : ''}
          </span>
          <span className="crp-time">
            {available && (current > 0 || playing) ? `${fmt(current)} / ` : ''}{fmt(duration)}
          </span>
        </div>
      </div>

      {available && (
        <button type="button" className="crp-speed" onClick={cycleSpeed} title="Tezlik">
          {speed}x
        </button>
      )}

      {available && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setMediaDuration(d);
          }}
          onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
          data-crp=""
          onPlay={(e) => {
            // Only one recording plays at a time.
            document.querySelectorAll<HTMLAudioElement>('audio[data-crp]').forEach(a => {
              if (a !== e.currentTarget) a.pause();
            });
            setPlaying(true);
          }}
          onError={() => setBroken(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setCurrent(0); }}
          hidden
        />
      )}
    </div>
  );
}
