import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserRound,
  ArrowUp,
  Search,
  MessageCircle,
  Users,
  Mic,
  Eraser,
  X,
  Check,
  CheckCheck,
  CircleCheck,
  Trash2,
  Play,
  Pause,
  Download,
  Plus,
  Smile,
  Image as ImageIcon,
  FileText,
  Crown,
  ShieldCheck,
  Briefcase,
  Wrench,
  Wallet,
  Shield,
  ChevronRight,
  ChevronLeft,
  Globe,
  Film,
  Music,
  RotateCcw,
  RotateCw,
  CornerUpLeft,
  CornerUpRight,
  Pencil,
  Pin,
  PinOff,
  Copy,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ArrowUpDown,
  Repeat,
  Link2,
  ArrowLeft,
  ArrowUpRight,
  ExternalLink,
  Square,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  ListIndentDecrease,
  ListIndentIncrease,
  Smartphone,
  Columns2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, type Staff } from '../api';
import { playSendSound } from '../utils/soundEffects';
import {
  TELEGRAM_EMOJI_CATEGORIES,
  TELEGRAM_GIF_PACK,
  loadRecentEmojis,
  saveRecentEmoji,
} from '../utils/telegramMedia';
import './ChatInbox.css';
import './StaffChat.css';

// ------------------ UNIVERSAL WAV AUDIO RECORDER ------------------
function writeWavString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

function encodeWAV(samples: Float32Array, sampleRate: number): Blob {
  // Downsample to 22050 Hz for ultra-crisp voice and lightweight payload size
  let targetSamples = samples;
  let targetSampleRate = sampleRate;

  if (sampleRate > 24000) {
    const ratio = sampleRate / 22050;
    const newLen = Math.floor(samples.length / ratio);
    targetSamples = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) {
      targetSamples[i] = samples[Math.floor(i * ratio)];
    }
    targetSampleRate = 22050;
  }

  const buffer = new ArrayBuffer(44 + targetSamples.length * 2);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeWavString(view, 0, 'RIFF');
  view.setUint32(4, 36 + targetSamples.length * 2, true);
  writeWavString(view, 8, 'WAVE');

  // "fmt " sub-chunk
  writeWavString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // 1 = PCM
  view.setUint16(22, 1, true); // 1 = Mono
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);

  // "data" sub-chunk
  writeWavString(view, 36, 'data');
  view.setUint32(40, targetSamples.length * 2, true);

  // 16-bit PCM samples
  let offset = 44;
  for (let i = 0; i < targetSamples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, targetSamples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }

  return new Blob([view], { type: 'audio/wav' });
}

class UniversalWavRecorder {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private chunks: Float32Array[] = [];
  private totalLength = 0;
  private sampleRate = 22050;

  async start(onLiveVolume?: (vol: number) => void) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error("Brauzerda Web Audio mavjud emas");
    }

    this.audioCtx = new AudioContextClass();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
    this.sampleRate = this.audioCtx.sampleRate || 44100;

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    const source = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    source.connect(this.analyser);

    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.chunks = [];
    this.totalLength = 0;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    this.processor.onaudioprocess = (e) => {
      const channel = e.inputBuffer.getChannelData(0);
      const copy = new Float32Array(channel);
      this.chunks.push(copy);
      this.totalLength += copy.length;

      if (onLiveVolume && this.analyser) {
        this.analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const norm = Math.min(100, Math.max(12, Math.round((avg / 128) * 100)));
        onLiveVolume(norm);
      }
    };

    source.connect(this.processor);
    const muteGain = this.audioCtx.createGain();
    muteGain.gain.value = 0;
    this.processor.connect(muteGain);
    muteGain.connect(this.audioCtx.destination);
  }

  stop(): Promise<{ base64: string; duration: number; peaks: number[]; samples: Float32Array; sampleRate: number }> {
    return new Promise((resolve) => {
      if (this.processor) {
        this.processor.disconnect();
        this.processor = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach(t => t.stop());
        this.stream = null;
      }

      const merged = new Float32Array(this.totalLength);
      let offset = 0;
      for (const chunk of this.chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }

      const sRate = this.sampleRate || 22050;
      const dur = this.totalLength / sRate;
      const wavBlob = encodeWAV(merged, sRate);

      // Extract 64 crisp waveform peaks for Telegram-style preview & trim bar
      const barCount = 64;
      const blockSize = Math.max(1, Math.floor(merged.length / barCount));
      const peaks: number[] = [];
      for (let i = 0; i < barCount; i++) {
        let sum = 0;
        const start = i * blockSize;
        const end = Math.min(merged.length, start + blockSize);
        const step = Math.max(1, Math.floor((end - start) / 20));
        let count = 0;
        for (let j = start; j < end; j += step) {
          sum += Math.abs(merged[j] || 0);
          count++;
        }
        const avg = count > 0 ? sum / count : 0;
        peaks.push(Math.max(14, Math.min(100, Math.round(avg * 420))));
      }

      if (this.audioCtx) {
        this.audioCtx.close().catch(() => {});
        this.audioCtx = null;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        resolve({
          base64: reader.result as string,
          duration: dur,
          peaks,
          samples: merged,
          sampleRate: sRate,
        });
      };
      reader.readAsDataURL(wavBlob);
    });
  }

  cancel() {
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.chunks = [];
    this.totalLength = 0;
  }
}

// ------------------ DYNAMIC VOICE / MUSIC PLAYER ------------------
interface ActiveAudioTrack {
  msgId: string;
  url: string;
  title: string;
  isMusic: boolean;
  senderName?: string;
}

const cleanAudioTitle = (raw?: string): string => {
  if (!raw) return 'Audio trek';
  return raw.replace(/\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i, '').trim() || raw;
};

const formatAudioMmSs = (sec: number): string => {
  if (isNaN(sec) || !isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
};

interface VoicePlayerProps {
  msgId: string;
  audioUrl: string;
  durationText?: string;
  title?: string;
  senderName?: string;
  isMine: boolean;
  isActiveTrack: boolean;
  globalIsPlaying: boolean;
  globalCurrentTime: number;
  globalDuration: number;
  onToggleTrack: (track: ActiveAudioTrack) => void;
  onSeekTrack: (time: number) => void;
}

function VoiceMessagePlayer({
  msgId,
  audioUrl,
  durationText,
  title,
  senderName,
  isMine,
  isActiveTrack,
  globalIsPlaying,
  globalCurrentTime,
  globalDuration,
  onToggleTrack,
  onSeekTrack,
}: VoicePlayerProps) {
  const isMusic = Boolean(title) || /\.(mp3|m4a|aac|flac|ogg)($|\?)/i.test(audioUrl);
  const [metaDuration, setMetaDuration] = useState(0);
  const [basePeaks, setBasePeaks] = useState<number[]>([
    16, 22, 64, 88, 52, 95, 72, 44, 82, 58, 92, 46, 20, 16, 16, 18,
    24, 54, 70, 62, 48, 36, 28, 22, 18, 86, 94, 68, 76, 88, 52, 90,
    78, 56, 30, 18, 24, 66, 96, 84, 58, 74, 62, 46, 28, 18, 16, 16,
  ]);
  const [liveBounce, setLiveBounce] = useState<number>(1.0);

  const channelDataRef = useRef<Float32Array | null>(null);
  const sampleRateRef = useRef<number>(22050);

  const isPlaying = isActiveTrack && globalIsPlaying;
  const currentTime = isActiveTrack ? globalCurrentTime : 0;
  const duration = isActiveTrack && globalDuration > 0 ? globalDuration : metaDuration;

  // Read lightweight duration metadata (and decode peaks only for voice messages)
  useEffect(() => {
    let cancelled = false;
    if (!audioUrl) return;

    const probeAudio = new Audio();
    probeAudio.preload = 'metadata';
    probeAudio.src = audioUrl;
    const handleMeta = () => {
      if (!cancelled && probeAudio.duration && isFinite(probeAudio.duration)) {
        setMetaDuration(probeAudio.duration);
      }
    };
    probeAudio.addEventListener('loadedmetadata', handleMeta);

    if (isMusic) {
      return () => {
        cancelled = true;
        probeAudio.removeEventListener('loadedmetadata', handleMeta);
        probeAudio.src = '';
      };
    }

    const extractAudioPeaks = async () => {
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;

        const res = await fetch(audioUrl);
        const arrayBuf = await res.arrayBuffer();
        const tempCtx = new AudioContextClass();
        const audioBuffer = await tempCtx.decodeAudioData(arrayBuf);
        if (cancelled) return;

        const channel = audioBuffer.getChannelData(0);
        channelDataRef.current = channel;
        sampleRateRef.current = audioBuffer.sampleRate;
        if (audioBuffer.duration && isFinite(audioBuffer.duration)) {
          setMetaDuration(audioBuffer.duration);
        }

        const barCount = 48;
        const blockSize = Math.max(1, Math.floor(channel.length / barCount));
        const peaks: number[] = [];

        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          const start = i * blockSize;
          const end = Math.min(channel.length, start + blockSize);
          const step = Math.max(1, Math.floor((end - start) / 24));
          let count = 0;
          for (let j = start; j < end; j += step) {
            sum += Math.abs(channel[j] || 0);
            count++;
          }
          const avg = count > 0 ? sum / count : 0;
          const peakVal = Math.max(14, Math.min(100, Math.round(avg * 380)));
          peaks.push(peakVal);
        }

        setBasePeaks(peaks);
        tempCtx.close().catch(() => {});
      } catch (e) {
        console.warn('Real waveform decode error:', e);
      }
    };

    extractAudioPeaks();
    return () => {
      cancelled = true;
      probeAudio.removeEventListener('loadedmetadata', handleMeta);
      probeAudio.src = '';
    };
  }, [audioUrl, isMusic]);

  // Real-time voice bounce loop when voice message is playing
  useEffect(() => {
    if (!isPlaying || isMusic) {
      setLiveBounce(1.0);
      return;
    }

    let animId: number;
    const updateVoiceAnimation = () => {
      if (channelDataRef.current) {
        const sRate = sampleRateRef.current || 22050;
        const currentSample = Math.floor(currentTime * sRate);

        const windowSize = 512;
        let sum = 0;
        const ch = channelDataRef.current;
        const start = Math.max(0, currentSample - windowSize / 2);
        const end = Math.min(ch.length, currentSample + windowSize / 2);

        for (let i = start; i < end; i++) {
          sum += Math.abs(ch[i]);
        }
        const instantAmp = end > start ? sum / (end - start) : 0;
        const bounce = Math.min(2.0, Math.max(0.75, instantAmp * 4.5 + 0.75));
        setLiveBounce(bounce);
      }
      animId = requestAnimationFrame(updateVoiceAnimation);
    };

    animId = requestAnimationFrame(updateVoiceAnimation);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, isMusic, currentTime]);

  const cleanTitle = cleanAudioTitle(title);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleTrack({
      msgId,
      url: audioUrl,
      title: isMusic ? cleanTitle : `${senderName || 'Xodim'} • Ovozli xabar`,
      isMusic,
      senderName,
    });
  };

  const formatSecs = (sec: number) => {
    if (isNaN(sec) || !isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const val = parseFloat(e.target.value);
    if (!isActiveTrack) {
      onToggleTrack({
        msgId,
        url: audioUrl,
        title: isMusic ? cleanTitle : `${senderName || 'Xodim'} • Ovozli xabar`,
        isMusic,
        senderName,
      });
    }
    onSeekTrack(val);
  };

  // Telegram-style compact MP3 Music Card
  if (isMusic) {
    const durLabel = duration > 0 ? formatAudioMmSs(duration) : (durationText || '--:--');
    const curLabel = formatAudioMmSs(currentTime);
    return (
      <div className={`ios-music-card ${isMine ? 'mine' : 'other'}`}>
        <div className="ios-music-disc-wrap">
          <button
            type="button"
            className={`ios-music-disc-btn ${isPlaying ? 'playing' : ''}`}
            onClick={handleToggle}
            title={isPlaying ? "To'xtatish" : 'Ijro etish'}
          >
            {isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" style={{ marginLeft: '2px' }} />
            )}
          </button>
          <a
            href={audioUrl}
            download={title || 'audio.mp3'}
            className="ios-music-dl-badge"
            onClick={(e) => e.stopPropagation()}
            title="Yuklab olish"
          >
            <Download size={10} strokeWidth={2.8} />
          </a>
        </div>

        <div className="ios-music-meta">
          <div className="ios-music-title" title={cleanTitle}>
            {cleanTitle}
          </div>
          <div className="ios-music-time">
            {isActiveTrack ? `${curLabel} / ${durLabel}` : (duration > 0 ? durLabel : 'MP3 audio')}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`ios-voice-box ${isMine ? 'mine' : 'other'}`}>
      <button
        type="button"
        className="ios-voice-play-btn"
        onClick={handleToggle}
        title={isPlaying ? "To'xtatish" : 'Eshitish'}
      >
        {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: '2px' }} />}
      </button>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
        {/* Thin Telegram-style Waveform Reacting to Voice Loudness */}
        <div style={{ position: 'relative', height: '22px', display: 'flex', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px', height: '20px', width: '100%' }}>
            {basePeaks.map((h, idx) => {
              const progress = duration > 0 ? currentTime / duration : 0;
              const barProgress = idx / Math.max(1, basePeaks.length - 1);
              const isPassed = duration > 0 && currentTime > 0 && barProgress <= progress;
              const isCurrent = isPlaying && Math.abs(barProgress - progress) < 0.04;

              const dynamicHeight = isCurrent
                ? Math.min(100, Math.max(16, h * liveBounce))
                : h;

              return (
                <div
                  key={idx}
                  className={`ios-voice-bar ${isPassed ? 'passed' : ''}`}
                  style={{
                    height: `${dynamicHeight}%`,
                    transform: isCurrent ? 'scaleY(1.18)' : 'scaleY(1)',
                  }}
                />
              );
            })}
          </div>

          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.05}
            value={currentTime}
            onChange={handleSlider}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              margin: 0,
              opacity: 0,
              cursor: 'pointer'
            }}
          />
        </div>

        <div className="ios-voice-timer">
          <span>{formatSecs(currentTime)}</span>
          <span>{duration > 0 ? formatSecs(duration) : (durationText || 'Ovozli xabar')}</span>
        </div>
      </div>
    </div>
  );
}

function ChatVideoTile({
  src,
  className = 'ios-video-player',
  onOpen,
  disabled = false,
}: {
  src: string;
  className?: string;
  onOpen: () => void;
  disabled?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.muted = isMuted;
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleOpen = (e: React.MouseEvent) => {
    if (disabled) return;
    e.stopPropagation();
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    onOpen();
  };

  const displayTime = isPlaying && duration > 0 ? Math.max(0, duration - currentTime) : duration;

  return (
    <div className="ios-clean-video-wrap" onClick={handleOpen} title={disabled ? undefined : 'Kattalashtirish'}>
      <video
        ref={videoRef}
        src={src}
        muted={isMuted}
        playsInline
        preload="metadata"
        className={className}
        onLoadedMetadata={() => {
          if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
            setDuration(videoRef.current.duration);
          }
        }}
        onTimeUpdate={() => {
          if (videoRef.current) {
            setCurrentTime(videoRef.current.currentTime);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        className="ios-video-top-badge"
        onClick={toggleMute}
        title={isMuted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
      >
        <span>{duration > 0 ? formatAudioMmSs(displayTime) : '00:00'}</span>
        {isMuted ? <VolumeX size={13} strokeWidth={2.2} /> : <Volume2 size={13} strokeWidth={2.2} />}
      </button>

      {!disabled && (
        <button
          type="button"
          className={`ios-video-toggle-btn ${isPlaying ? 'playing' : ''}`}
          onClick={togglePlay}
          title={isPlaying ? "To'xtatish" : 'Ijro etish'}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={19} fill="currentColor" style={{ marginLeft: '2px' }} />}
        </button>
      )}
    </div>
  );
}

function FullscreenVideoPlayer({ src }: { src: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);

  useEffect(() => {
    setIsPlaying(true);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.playbackRate = speed;
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const skipBy = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    const maxDur = Number.isFinite(v.duration) ? v.duration : duration;
    const next = Math.max(0, Math.min(maxDur || 0, v.currentTime + delta));
    v.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const next = parseFloat(e.target.value);
    setCurrentTime(next);
    if (videoRef.current) {
      videoRef.current.currentTime = next;
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const nextVol = parseFloat(e.target.value);
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (videoRef.current) {
      videoRef.current.volume = nextVol;
      videoRef.current.muted = nextVol === 0;
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
      if (!nextMuted && volume === 0) {
        setVolume(0.7);
        videoRef.current.volume = 0.7;
      }
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const togglePiP = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<any> }) | null;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (v.requestPictureInPicture) {
        await v.requestPictureInPicture();
      }
    } catch {
      // ignore PiP errors
    }
  };

  const toggleFullscreen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const target = containerRef.current || videoRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await target.requestFullscreen();
      }
    } catch {
      // ignore fullscreen errors
    }
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const remainingSecs = Math.max(0, duration - currentTime);

  return (
    <div ref={containerRef} className="tg-viewer-video-shell" onClick={(e) => e.stopPropagation()}>
      <div className="tg-viewer-video-wrap" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={src}
          autoPlay
          playsInline
          preload="auto"
          className="tg-viewer-video"
          onLoadedMetadata={() => {
            if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
              setDuration(videoRef.current.duration);
              videoRef.current.playbackRate = speed;
            }
          }}
          onTimeUpdate={() => {
            if (videoRef.current) {
              setCurrentTime(videoRef.current.currentTime);
              if (!duration && Number.isFinite(videoRef.current.duration)) {
                setDuration(videoRef.current.duration);
              }
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
        />

        {!isPlaying && (
          <button
            type="button"
            className="tg-viewer-video-toggle"
            onClick={togglePlay}
            title="Ijro etish"
          >
            <Play size={30} fill="currentColor" style={{ marginLeft: '3px' }} />
          </button>
        )}
      </div>

      {/* Telegram Desktop Floating Video Control Card */}
      <div className="tg-vid-deck" onClick={(e) => e.stopPropagation()}>
        <div className="tg-vid-deck-top">
          <div className="tg-vid-vol-group">
            <button
              type="button"
              className="tg-vbar-icon-btn"
              onClick={toggleMute}
              title={isMuted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
            >
              {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <div className="tg-vid-vol-slider-wrap">
              <div className="tg-vid-vol-track">
                <div className="tg-vid-vol-fill" style={{ width: `${(isMuted ? 0 : volume) * 100}%` }} />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="tg-vid-vol-range"
                aria-label="Ovoz balandligi"
              />
            </div>
          </div>

          <div className="tg-vid-center-controls">
            <button
              type="button"
              className="tg-vbar-icon-btn tg-vbar-skip-pill"
              onClick={(e) => skipBy(-5, e)}
              title="5 soniya orqaga"
            >
              <RotateCcw size={14} />
              <span>5</span>
            </button>

            <button
              type="button"
              className="tg-vid-play-btn"
              onClick={togglePlay}
              title={isPlaying ? "To'xtatish" : 'Ijro etish'}
            >
              {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: '2px' }} />}
            </button>

            <button
              type="button"
              className="tg-vbar-icon-btn tg-vbar-skip-pill"
              onClick={(e) => skipBy(5, e)}
              title="5 soniya oldinga"
            >
              <RotateCw size={14} />
              <span>5</span>
            </button>
          </div>

          <div className="tg-vid-right-controls">
            <button
              type="button"
              className="tg-vbar-icon-btn"
              onClick={toggleFullscreen}
              title={isNativeFullscreen ? 'Kichiklashtirish' : "To'liq ekran"}
            >
              {isNativeFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              type="button"
              className="tg-vbar-icon-btn"
              onClick={togglePiP}
              title="Kichik oyna (PiP)"
            >
              <PictureInPicture2 size={15} />
            </button>
            <button
              type="button"
              className={`tg-vid-speed-chip ${speed !== 1 ? 'active' : ''}`}
              onClick={cycleSpeed}
              title="Ijro tezligi"
            >
              {speed}X
            </button>
          </div>
        </div>

        <div className="tg-vid-deck-bottom">
          <span className="tg-vid-time-txt">{formatAudioMmSs(currentTime)}</span>

          <div className="tg-vbar-slider-wrap">
            <div className="tg-vbar-track">
              <div className="tg-vbar-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.05}
              value={currentTime}
              onChange={handleSeek}
              className="tg-vbar-range"
              aria-label="Video vaqtini o'tkazish"
            />
          </div>

          <span className="tg-vid-time-txt">-{formatAudioMmSs(remainingSecs)}</span>
        </div>
      </div>
    </div>
  );
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const UZ_SHORT_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

const parseMessageDate = (raw?: string): Date | null => {
  if (!raw) return null;
  const s = raw.trim();
  if (!s || s === 'Hozir') return new Date();
  if (/^\d{1,2}:\d{2}$/.test(s)) {
    const [hh, mm] = s.split(':').map(Number);
    const d = new Date();
    d.setHours(hh, mm, 0, 0);
    return d;
  }
  let normalized = s;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s)) {
    normalized = s.replace(' ', 'T') + (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? '' : 'Z');
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    normalized = `${s}Z`;
  }
  const d = new Date(normalized);
  if (!Number.isNaN(d.getTime())) return d;
  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
};

const getLocalDayKey = (raw?: string): string => {
  const d = parseMessageDate(raw);
  if (!d) return 'today';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatMessageClock = (raw?: string): string => {
  const d = parseMessageDate(raw);
  if (!d) return raw || 'Hozir';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const formatTelegramDateLabel = (raw?: string): string => {
  const d = parseMessageDate(raw);
  if (!d) return 'Bugun';
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMid = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayMid - targetMid) / 86400000);
  if (diffDays === 0) return 'Bugun';
  if (diffDays === 1) return 'Kecha';
  if (d.getFullYear() === now.getFullYear()) {
    return `${d.getDate()} ${UZ_MONTHS[d.getMonth()]}`;
  }
  return `${d.getFullYear()} yil ${d.getDate()} ${UZ_MONTHS[d.getMonth()]}`;
};

const formatTelegramDateTime = (raw?: string): string => {
  const d = parseMessageDate(raw);
  if (!d) return raw || 'Bugun';
  return `${formatTelegramDateLabel(raw)} • ${formatMessageClock(raw)}`;
};

interface InternalMessage {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  receiverName: string;
  text: string;
  mediaUrl?: string;
  mediaType?: string;
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  replyToMediaType?: string;
  forwardedFrom?: string;
  isEdited?: boolean;
  isPinned?: boolean;
  isRead: boolean;
  createdAt: string;
}

const getRoleIcon = (roleId?: string, size = 12) => {
  switch (roleId) {
    case 'super_admin':
      return <Crown size={size} strokeWidth={2} />;
    case 'admin':
      return <ShieldCheck size={size} strokeWidth={2} />;
    case 'manager':
      return <Briefcase size={size} strokeWidth={2} />;
    case 'specialist':
      return <Wrench size={size} strokeWidth={2} />;
    case 'cashier':
    case 'kassir':
      return <Wallet size={size} strokeWidth={2} />;
    default:
      return <Shield size={size} strokeWidth={2} />;
  }
};

const SENDER_COLORS = ['#16a34a', '#0284c7', '#7c3aed', '#ea580c', '#db2777', '#0d9488'];

const getSenderColor = (name?: string) => {
  if (!name) return SENDER_COLORS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
};

const IOS_PATTERN_SVG = `url("data:image/svg+xml,%3Csvg width='80' height='80' viewBox='0 0 80 80' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%2334c759' stroke-opacity='0.14' stroke-width='1.4'%3E%3Ccircle cx='18' cy='18' r='6'/%3E%3Cpath d='M54 14l8 8-8 8-8-8z'/%3E%3Cpath d='M16 56c4-5 10-5 14 0'/%3E%3Ccircle cx='60' cy='58' r='4'/%3E%3Cpath d='M38 36l4 4-4 4'/%3E%3C/g%3E%3C/svg%3E")`;
const IOS_PATTERN_DARK_SVG = `url("data:image/svg+xml,%3Csvg width='80' height='80' viewBox='0 0 80 80' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%238e8e93' stroke-opacity='0.11' stroke-width='1.35'%3E%3Ccircle cx='18' cy='18' r='6'/%3E%3Cpath d='M54 14l8 8-8 8-8-8z'/%3E%3Cpath d='M16 56c4-5 10-5 14 0'/%3E%3Ccircle cx='60' cy='58' r='4'/%3E%3Cpath d='M38 36l4 4-4 4'/%3E%3C/g%3E%3C/svg%3E")`;

interface PendingAttachment {
  id: string;
  url: string;
  type: 'image' | 'video' | 'audio' | 'file';
  name: string;
  uploading?: boolean;
}

interface AlbumMediaItem {
  url: string;
  type: 'image' | 'video';
  name?: string;
}

const parseAlbumItems = (m: InternalMessage): AlbumMediaItem[] | null => {
  const mType = (m.mediaType || (m as any).media_type || '').toLowerCase();
  const raw = m.mediaUrl || (m as any).media_url;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (mType !== 'album' && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.url) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
};

const getTelegramGridSpan = (index: number, total: number): React.CSSProperties | undefined => {
  if (total < 5) return undefined;
  if (total === 5) {
    // 2 on top (3 cols each), 3 on bottom (2 cols each) in 6-col grid
    return index < 2
      ? { gridColumn: 'span 3', height: '165px' }
      : { gridColumn: 'span 2', height: '130px' };
  }
  const rem = total % 3;
  if (rem === 1 && index < 4) {
    // First 4 items as two rows of 2 (span 3), rest in rows of 3 (span 2)
    return { gridColumn: 'span 3', height: '150px' };
  }
  if (rem === 2 && index < 2) {
    // First 2 items span 3 cols, rest in rows of 3 (span 2)
    return { gridColumn: 'span 3', height: '160px' };
  }
  return { gridColumn: 'span 2', height: '130px' };
};

const cleanText = (text?: string): string => {
  if (!text) return '';
  return text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1FA70}-\u{1FAFF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '').trim();
};

const GENERAL_CHAT_USER: Staff = {
  id: 'general',
  name: 'Umumiy guruh',
  firstName: 'Umumiy',
  lastName: 'guruh',
  phone: 'Barcha foydalanuvchilar',
  email: 'all@odim.uz',
  role: 'super_admin',
  roleTitle: 'Umumiy kanal (Barcha xodimlar)',
  status: 'active',
  isOnline: true,
  assignedDeals: 0,
  permissions: {
    canExportClients: false,
    canViewAllLeads: true,
    canSeeRevenue: false,
    canEditCatalog: false,
    canDeleteRecords: false,
  }
};

export default function StaffChat({ standalone = false }: { standalone?: boolean }) {
  const navigate = useNavigate();
  const { currentUser, roles } = useAuth();
  const { theme } = useTheme();

  const initialChatParam =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('chat') : null;
  const isStandalone =
    standalone ||
    (typeof window !== 'undefined' &&
      (window.location.pathname === '/chat/staff/window' ||
        new URLSearchParams(window.location.search).get('standalone') === '1'));
  const appliedInitialChatRef = useRef<boolean>(false);
  const pipWindowRef = useRef<Window | null>(null);
  const [isPipOpen, setIsPipOpen] = useState<boolean>(false);

  const [users, setUsers] = useState<Staff[]>([]);
  const [selectedUser, setSelectedUser] = useState<Staff | null>(GENERAL_CHAT_USER);
  const selectedUserRef = useRef<Staff | null>(GENERAL_CHAT_USER);
  const [recentMap, setRecentMap] = useState<Record<string, { lastMessage?: string; lastTime?: string; lastSender?: string; unread?: number }>>({});
  const [viewingGallery, setViewingGallery] = useState<{
    items: { url: string; type: 'image' | 'video'; name?: string; sender?: string; time?: string }[];
    index: number;
  } | null>(null);

  useEffect(() => {
    if (!viewingGallery) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewingGallery(null);
      } else if (e.key === 'ArrowLeft' && viewingGallery.items.length > 1) {
        setViewingGallery(prev => prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null);
      } else if (e.key === 'ArrowRight' && viewingGallery.items.length > 1) {
        setViewingGallery(prev => prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingGallery]);

  const [messages, setMessages] = useState<InternalMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const [mobileShowChat, setMobileShowChat] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('chat')) return true;
    return window.innerWidth > 768;
  });
  const [isChatListCollapsed, setIsChatListCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > 768 && window.innerWidth <= 1040 : false
  );
  const [chatSidebarWidth, setChatSidebarWidth] = useState<number>(328);
  const manualCollapseRef = useRef<boolean | null>(null);
  const isResizingSidebarRef = useRef<boolean>(false);

  const mainCardRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });
  const [chatWindowSize, setChatWindowSize] = useState<{ width: number; height: number } | null>(null);
  const isResizingWindowRef = useRef<boolean>(false);

  const isMobileLayout = isMobileViewport || (containerSize.width > 0 && containerSize.width < 560);
  const isShortLayout =
    (containerSize.height > 0 && containerSize.height < 640) ||
    (typeof window !== 'undefined' && window.innerHeight < 700);

  useEffect(() => {
    const el = mainCardRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setContainerSize({ width: Math.round(width), height: Math.round(height) });
      if (width >= 560 && width < 840) {
        if (manualCollapseRef.current === null) {
          setIsChatListCollapsed(true);
        }
      } else if (width >= 840) {
        if (manualCollapseRef.current === null) {
          setIsChatListCollapsed(false);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleWindowResizeDown = (dir: 'r' | 'b' | 'br') => (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMobileViewport || !mainCardRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    isResizingWindowRef.current = true;
    const cardRect = mainCardRef.current.getBoundingClientRect();
    const workspaceRect = mainCardRef.current.parentElement?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = cardRect.width;
    const startH = cardRect.height;
    const maxW = workspaceRect ? Math.round(workspaceRect.width) : window.innerWidth - 32;
    const maxH = workspaceRect ? Math.round(workspaceRect.height) : window.innerHeight - 120;

    const onMove = (ev: MouseEvent) => {
      if (!isResizingWindowRef.current) return;
      const dx = (ev.clientX - startX) * 2;
      const dy = (ev.clientY - startY) * 2;
      const nextW = dir === 'b' ? startW : Math.min(maxW, Math.max(340, Math.round(startW + dx)));
      const nextH = dir === 'r' ? startH : Math.min(maxH, Math.max(440, Math.round(startH + dy)));
      if (nextW >= maxW - 10 && nextH >= maxH - 10) {
        setChatWindowSize(null);
      } else {
        setChatWindowSize({ width: nextW, height: nextH });
      }
    };

    const onUp = () => {
      isResizingWindowRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = dir === 'r' ? 'ew-resize' : dir === 'b' ? 'ns-resize' : 'nwse-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const mobile = w <= 768;
      setIsMobileViewport(mobile);
      if (mobile) {
        setChatWindowSize(null);
        return;
      }
      if (w <= 1040) {
        if (manualCollapseRef.current === null) {
          setIsChatListCollapsed(true);
        }
      } else {
        if (manualCollapseRef.current === null) {
          setIsChatListCollapsed(false);
        }
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const toggleChatListCollapsed = (next?: boolean) => {
    setIsChatListCollapsed(prev => {
      const target = typeof next === 'boolean' ? next : !prev;
      manualCollapseRef.current = target;
      return target;
    });
  };

  const handleSidebarResizerDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMobileViewport) return;
    e.preventDefault();
    isResizingSidebarRef.current = true;
    const container = e.currentTarget.parentElement;
    const startLeft = container?.getBoundingClientRect().left ?? e.clientX;

    const onMove = (ev: MouseEvent) => {
      if (!isResizingSidebarRef.current) return;
      const newWidth = ev.clientX - startLeft;
      if (newWidth < 175) {
        manualCollapseRef.current = true;
        setIsChatListCollapsed(true);
      } else {
        manualCollapseRef.current = false;
        setIsChatListCollapsed(false);
        setChatSidebarWidth(Math.min(400, Math.max(250, Math.round(newWidth))));
      }
    };

    const onUp = () => {
      isResizingSidebarRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiPickerTab, setEmojiPickerTab] = useState<'emoji' | 'gif'>('emoji');
  const [emojiSearch, setEmojiSearch] = useState('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const gifInputRef = useRef<HTMLInputElement>(null);
  const emojiGridScrollRef = useRef<HTMLDivElement>(null);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isSendingMedia, setIsSendingMedia] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const uploadPromisesRef = useRef<Map<string, Promise<string>>>(new Map());
  const [showUserCard, setShowUserCard] = useState(false);
  const [profileActiveTab, setProfileActiveTab] = useState<
    'photos' | 'videos' | 'files' | 'links' | 'voices' | 'music' | 'gifs' | null
  >(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTimer, setRecordingTimer] = useState(0);
  const [recordedVoice, setRecordedVoice] = useState<{
    base64: string;
    duration: number;
    peaks: number[];
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [trimRange, setTrimRange] = useState<[number, number]>([0, 1]);
  const [trimDragging, setTrimDragging] = useState<'start' | 'end' | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const trimTrackRef = useRef<HTMLDivElement | null>(null);
  const tabSwipeStateRef = useRef<{ isDown: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  // Telegram-style Selection and Deletion Handlers
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [selectedAlbumItems, setSelectedAlbumItems] = useState<Record<string, number[]>>({});
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showClearHistoryModal, setShowClearHistoryModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // iPhone Context Menu, Reply, Edit, Pin, Forward States
  const [replyingTo, setReplyingTo] = useState<InternalMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<InternalMessage | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    msg: InternalMessage;
    isMine: boolean;
    albumTileIdx?: number;
  } | null>(null);
  const [forwardPayloads, setForwardPayloads] = useState<
    { text?: string; mediaUrl?: string; mediaType?: string; forwardedFrom: string }[] | null
  >(null);
  const [forwardSearch, setForwardSearch] = useState('');
  const [forwardTargets, setForwardTargets] = useState<string[]>([]);
  const [isForwarding, setIsForwarding] = useState(false);
  const composerInputRef = useRef<HTMLInputElement>(null);

  // Sticky Top Audio Player (MP3 & Voice unified player above Pinned Bar)
  const globalAudioRef = useRef<HTMLAudioElement | null>(null);
  const [activeAudio, setActiveAudio] = useState<ActiveAudioTrack | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioSpeed, setAudioSpeed] = useState<1 | 1.5 | 2>(1);
  const [audioRepeat, setAudioRepeat] = useState(false);
  const [audioShuffle, setAudioShuffle] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);

  const audioPlaylist: ActiveAudioTrack[] = React.useMemo(() => {
    const list: ActiveAudioTrack[] = [];
    for (const m of messages) {
      const url = m.mediaUrl || (m as any).media_url;
      if (!url) continue;
      const mType = (m.mediaType || (m as any).media_type || '').toLowerCase();
      const isVid = mType === 'video' || /\.(mp4|mov|mkv|avi|m4v)($|\?)/i.test(url);
      const isAud = mType === 'audio' || (!isVid && (url.startsWith('data:audio') || /\.(webm|mp3|wav|ogg|m4a|aac|flac)($|\?)/i.test(url)));
      if (!isAud) continue;
      const rawTitle = m.text && m.text !== 'Ovozli xabar' && !/^\d+:\d+$/.test(m.text) ? m.text : undefined;
      const isMusic = Boolean(rawTitle) || /\.(mp3|m4a|aac|flac|ogg)($|\?)/i.test(url);
      list.push({
        msgId: m.id,
        url,
        title: isMusic ? cleanAudioTitle(rawTitle) : `${m.senderName || 'Xodim'} • Ovozli xabar`,
        isMusic,
        senderName: m.senderName,
      });
    }
    return list;
  }, [messages]);

  const sharedStats = React.useMemo(() => {
    const photos: { msgId: string; albumIdx: number | null; url: string; name?: string; sender: string; time: string }[] = [];
    const videos: { msgId: string; albumIdx: number | null; url: string; name?: string; sender: string; time: string }[] = [];
    const gifs: { msgId: string; albumIdx: number | null; url: string; name?: string; sender: string; time: string }[] = [];
    const voices: { msgId: string; url: string; durationText: string; sender: string; time: string }[] = [];
    const music: { msgId: string; url: string; title: string; sender: string; time: string }[] = [];
    const files: { msgId: string; url: string; name: string; sender: string; time: string }[] = [];
    const links: { msgId: string; url: string; snippet: string; sender: string; time: string }[] = [];

    const isGifUrl = (u: string, name?: string) =>
      /\.gif($|\?)/i.test(u) || /^data:image\/gif/i.test(u) || /\.gif$/i.test(name || '');

    for (const m of messages) {
      const sender = m.senderName || 'Xodim';
      const time = formatTelegramDateTime(m.createdAt);
      const rawUrl = m.mediaUrl || (m as any).media_url;
      const mType = (m.mediaType || (m as any).media_type || '').toLowerCase();

      // Extract shared URLs from message text
      if (m.text) {
        const urlMatches = m.text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi);
        if (urlMatches) {
          for (const foundUrl of urlMatches) {
            links.push({ msgId: m.id, url: foundUrl, snippet: m.text, sender, time });
          }
        }
      }

      if (!rawUrl) continue;

      const album = parseAlbumItems(m);
      if (album && album.length > 0) {
        album.forEach((item, idx) => {
          if (item.type === 'video') {
            videos.push({ msgId: m.id, albumIdx: idx, url: item.url, name: item.name, sender, time });
          } else if (isGifUrl(item.url, item.name)) {
            gifs.push({ msgId: m.id, albumIdx: idx, url: item.url, name: item.name, sender, time });
          } else {
            photos.push({ msgId: m.id, albumIdx: idx, url: item.url, name: item.name, sender, time });
          }
        });
        continue;
      }

      const isVid = mType === 'video' || (typeof rawUrl === 'string' && (rawUrl.startsWith('data:video') || /\.(mp4|mov|mkv|avi|m4v)($|\?)/i.test(rawUrl)));
      const isAud = mType === 'audio' || (typeof rawUrl === 'string' && !isVid && (rawUrl.startsWith('data:audio') || /\.(webm|mp3|wav|ogg|m4a|aac|flac)($|\?)/i.test(rawUrl)));
      const isImg = mType === 'image' || mType === 'gif' || (typeof rawUrl === 'string' && (rawUrl.startsWith('data:image') || /\.(jpeg|jpg|gif|png|webp|svg|bmp)($|\?)/i.test(rawUrl)));

      if (isVid) {
        videos.push({ msgId: m.id, albumIdx: null, url: rawUrl, name: m.text, sender, time });
      } else if (isAud) {
        const rawTitle = m.text && m.text !== 'Ovozli xabar' && !/^\d+:\d+$/.test(m.text) ? m.text : undefined;
        const isMusic = Boolean(rawTitle) || /\.(mp3|m4a|aac|flac|ogg)($|\?)/i.test(rawUrl);
        if (isMusic) {
          music.push({ msgId: m.id, url: rawUrl, title: cleanAudioTitle(rawTitle), sender, time });
        } else {
          voices.push({
            msgId: m.id,
            url: rawUrl,
            durationText: m.text && /^\d+:\d+$/.test(m.text) ? m.text : 'Ovozli xabar',
            sender,
            time,
          });
        }
      } else if (isImg) {
        if (mType === 'gif' || isGifUrl(rawUrl, m.text)) {
          gifs.push({ msgId: m.id, albumIdx: null, url: rawUrl, name: m.text, sender, time });
        } else {
          photos.push({ msgId: m.id, albumIdx: null, url: rawUrl, name: m.text, sender, time });
        }
      } else {
        files.push({ msgId: m.id, url: rawUrl, name: m.text || 'Biriktirilgan fayl', sender, time });
      }
    }

    return {
      photos: photos.reverse(),
      videos: videos.reverse(),
      gifs: gifs.reverse(),
      voices: voices.reverse(),
      music: music.reverse(),
      files: files.reverse(),
      links: links.reverse(),
    };
  }, [messages]);

  const startPlayTrack = (track: ActiveAudioTrack) => {
    const el = globalAudioRef.current;
    setActiveAudio(track);
    if (!el) return;
    if (el.src !== track.url && !el.src.endsWith(track.url)) {
      el.src = track.url;
      el.currentTime = 0;
      setAudioCurrentTime(0);
      setAudioDuration(0);
    }
    el.playbackRate = audioSpeed;
    el.muted = audioMuted;
    el.play().then(() => setAudioPlaying(true)).catch(() => {});
  };

  const handleToggleAudioTrack = (track: ActiveAudioTrack) => {
    const el = globalAudioRef.current;
    if (activeAudio?.msgId === track.msgId && el) {
      if (audioPlaying) {
        el.pause();
        setAudioPlaying(false);
      } else {
        el.playbackRate = audioSpeed;
        el.play().then(() => setAudioPlaying(true)).catch(() => {});
      }
      return;
    }
    startPlayTrack(track);
  };

  const handleSeekAudioTrack = (time: number) => {
    const el = globalAudioRef.current;
    if (el) {
      el.currentTime = Math.max(0, time);
    }
    setAudioCurrentTime(Math.max(0, time));
  };

  const handlePrevAudio = () => {
    if (!activeAudio || audioPlaylist.length === 0) return;
    if (audioCurrentTime > 3) {
      handleSeekAudioTrack(0);
      return;
    }
    const idx = audioPlaylist.findIndex(t => t.msgId === activeAudio.msgId);
    const prevIdx = idx > 0 ? idx - 1 : audioPlaylist.length - 1;
    startPlayTrack(audioPlaylist[prevIdx]);
  };

  const handleNextAudio = () => {
    if (!activeAudio || audioPlaylist.length === 0) return;
    if (audioPlaylist.length === 1) {
      if (audioRepeat) {
        handleSeekAudioTrack(0);
        globalAudioRef.current?.play().then(() => setAudioPlaying(true)).catch(() => {});
      } else {
        setAudioPlaying(false);
        handleSeekAudioTrack(0);
      }
      return;
    }
    const idx = audioPlaylist.findIndex(t => t.msgId === activeAudio.msgId);
    let nextIdx = idx >= 0 && idx < audioPlaylist.length - 1 ? idx + 1 : 0;
    if (audioShuffle && audioPlaylist.length > 1) {
      const others = audioPlaylist.map((_, i) => i).filter(i => i !== idx);
      nextIdx = others[Math.floor(Math.random() * others.length)];
    }
    startPlayTrack(audioPlaylist[nextIdx]);
  };

  const handleCycleAudioSpeed = () => {
    const next: 1 | 1.5 | 2 = audioSpeed === 1 ? 1.5 : audioSpeed === 1.5 ? 2 : 1;
    setAudioSpeed(next);
    if (globalAudioRef.current) {
      globalAudioRef.current.playbackRate = next;
    }
  };

  const handleToggleAudioMute = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    if (globalAudioRef.current) {
      globalAudioRef.current.muted = next;
    }
  };

  const handleCloseAudioBar = () => {
    if (globalAudioRef.current) {
      globalAudioRef.current.pause();
      globalAudioRef.current.currentTime = 0;
    }
    setAudioPlaying(false);
    setAudioCurrentTime(0);
    setActiveAudio(null);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Universal WAV Voice recording refs
  const wavRecorderRef = useRef<UniversalWavRecorder | null>(null);
  const [liveRecordVolume, setLiveRecordVolume] = useState<number>(15);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const shouldSnapToBottomRef = useRef<boolean>(true);
  const prevChatIdRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const forceScrollNextRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const timerIntervalRef = useRef<any>(null);

  const scrollToBottom = (instant = false) => {
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: instant ? 'auto' : 'smooth',
      });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth' });
    }
  };

  const handleMessagesScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldSnapToBottomRef.current = distanceFromBottom < 140;
  };

  const loadRecentChats = async () => {
    if (!currentUser?.id) return;
    try {
      const recent = await api.getRecentInternalChats(currentUser.id);
      setRecentMap(recent || {});
    } catch (e) {
      console.warn('Failed to load recent chats:', e);
    }
  };

  const loadUsers = async () => {
    try {
      const data = await api.getStaff();
      const currentId = currentUser?.id;
      const currentPhone = currentUser?.phone?.replace(/\D/g, '');

      const filtered = data.filter(u => {
        if (!u) return false;
        if (currentId && u.id === currentId) return false;
        const uPhone = (u.phone || '').replace(/\D/g, '');
        if (currentPhone && uPhone && currentPhone === uPhone) return false;
        return true;
      });

      setUsers(prev => (filtered.length > 0 || prev.length === 0 ? filtered : prev));
      if (!appliedInitialChatRef.current && initialChatParam) {
        if (initialChatParam === 'general') {
          appliedInitialChatRef.current = true;
          setSelectedUser(GENERAL_CHAT_USER);
          selectedUserRef.current = GENERAL_CHAT_USER;
        } else {
          const matched = filtered.find(u => u.id === initialChatParam);
          if (matched) {
            appliedInitialChatRef.current = true;
            setSelectedUser(matched);
            selectedUserRef.current = matched;
            setMobileShowChat(true);
            loadMessages(matched);
          }
        }
      }
      loadRecentChats();
    } catch (e) {
      console.error('Failed to load users for chat:', e);
    }
  };

  const loadMessages = async (target?: Staff | null) => {
    const targetStaff = target !== undefined ? target : selectedUserRef.current;
    if (!currentUser || !targetStaff) return;

    try {
      const fetched = await api.getInternalMessages(currentUser.id, targetStaff.id);
      const map = new Map<string, InternalMessage>();
      fetched.forEach(m => {
        if (m && m.id) map.set(m.id, m);
      });
      const next = Array.from(map.values());

      setMessages(prev => {
        const same =
          prev.length === next.length &&
          prev.every((pm, idx) =>
            pm.id === next[idx]?.id &&
            pm.isRead === next[idx]?.isRead &&
            pm.text === next[idx]?.text &&
            pm.mediaUrl === next[idx]?.mediaUrl &&
            pm.isEdited === next[idx]?.isEdited &&
            pm.isPinned === next[idx]?.isPinned
          );
        return same ? prev : next;
      });
    } catch (e) {
      console.error('Failed to load chat messages:', e);
    }
  };

  useEffect(() => {
    loadUsers();
    loadRecentChats();
    const interval = setInterval(() => {
      loadUsers();
      loadRecentChats();
    }, 3000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  useEffect(() => {
    shouldSnapToBottomRef.current = true;
    forceScrollNextRef.current = true;
    prevMsgCountRef.current = 0;
    loadMessages();
    const interval = setInterval(() => {
      loadMessages();
    }, 1500);

    const handleMsgEvent = () => {
      loadMessages();
      loadRecentChats();
    };
    window.addEventListener('odim_new_message', handleMsgEvent);
    window.addEventListener('storage', handleMsgEvent);

    return () => {
      clearInterval(interval);
      window.removeEventListener('odim_new_message', handleMsgEvent);
      window.removeEventListener('storage', handleMsgEvent);
    };
  }, [selectedUser?.id]);

  useEffect(() => {
    const activeId = selectedUser?.id || null;
    const chatChanged = activeId !== prevChatIdRef.current;
    const hasNewMessages = messages.length > prevMsgCountRef.current;

    if (chatChanged) {
      prevChatIdRef.current = activeId;
      prevMsgCountRef.current = messages.length;
      if (messages.length > 0) {
        requestAnimationFrame(() => scrollToBottom(true));
      }
      return;
    }

    prevMsgCountRef.current = messages.length;

    if (forceScrollNextRef.current || (hasNewMessages && shouldSnapToBottomRef.current)) {
      forceScrollNextRef.current = false;
      requestAnimationFrame(() => scrollToBottom(false));
    }
  }, [messages, selectedUser?.id]);

  const selectUserChat = (user: Staff) => {
    setSelectedUser(user);
    selectedUserRef.current = user;
    setMobileShowChat(true);
    setIsSelectionMode(false);
    setSelectedMessageIds([]);
    setSelectedAlbumItems({});
    setReplyingTo(null);
    setEditingMessage(null);
    setContextMenu(null);
    shouldSnapToBottomRef.current = true;
    forceScrollNextRef.current = true;
    loadMessages(user);
    // Clear unread indicator locally for clicked chat
    setRecentMap(prev => ({
      ...prev,
      [user.id]: {
        ...(prev[user.id] || {}),
        unread: 0
      }
    }));
  };

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const getMessageSummary = (m: InternalMessage) => {
    if (m.text && m.text.trim()) return m.text.trim();
    const album = parseAlbumItems(m);
    if (album && album.length > 0) return `🖼 Albom (${album.length})`;
    const mt = (m.mediaType || '').toLowerCase();
    if (mt === 'image') return '📷 Rasm';
    if (mt === 'video') return '🎬 Video';
    if (mt === 'audio') return '🎵 Audio xabar';
    if (m.mediaUrl) return '📄 Fayl';
    return 'Xabar';
  };

  const scrollToMessageId = (msgId: string) => {
    const el = document.getElementById(`ios-msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(msgId);
      setTimeout(() => {
        setHighlightedMsgId(prev => (prev === msgId ? null : prev));
      }, 1800);
    }
  };

  const openContextMenu = (
    e: React.MouseEvent,
    msg: InternalMessage,
    isMine: boolean,
    albumTileIdx?: number
  ) => {
    if (isSelectionMode) return;
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 232;
    const menuHeight = 360;
    const x = Math.min(Math.max(12, e.clientX), window.innerWidth - menuWidth - 12);
    const y = Math.min(Math.max(12, e.clientY), window.innerHeight - menuHeight - 12);
    setContextMenu({ x, y, msg, isMine, albumTileIdx });
  };

  const handleStartReply = (msg: InternalMessage) => {
    setEditingMessage(null);
    setReplyingTo(msg);
    setContextMenu(null);
    setTimeout(() => composerInputRef.current?.focus(), 30);
  };

  const handleStartEdit = (msg: InternalMessage) => {
    setReplyingTo(null);
    setEditingMessage(msg);
    setInputMessage(msg.text || '');
    setContextMenu(null);
    setTimeout(() => composerInputRef.current?.focus(), 30);
  };

  const handleTogglePin = async (msg: InternalMessage) => {
    const nextPinned = !msg.isPinned;
    setContextMenu(null);
    setMessages(prev => prev.map(m => (m.id === msg.id ? { ...m, isPinned: nextPinned } : m)));
    try {
      await api.pinInternalMessage(msg.id, nextPinned);
      showToast(nextPinned ? 'Xabar qadaldi' : 'Qadalish olib tashlandi');
    } catch {
      // ignore
    }
  };

  const handleCopyText = async (msg: InternalMessage) => {
    const text = msg.text || getMessageSummary(msg);
    setContextMenu(null);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Matndan nusxa olindi');
    } catch {
      showToast('Nusxa olish imkoni bo‘lmadi');
    }
  };

  const handleSingleDeleteFromMenu = async (msg: InternalMessage, albumTileIdx?: number) => {
    setContextMenu(null);
    const album = parseAlbumItems(msg);
    if (album && albumTileIdx !== undefined) {
      const remaining = album.filter((_, idx) => idx !== albumTileIdx);
      if (remaining.length === 0) {
        await api.deleteInternalMessages([msg.id]);
        setMessages(prev => prev.filter(m => m.id !== msg.id));
      } else {
        const nextUrl = remaining.length === 1 ? remaining[0].url : JSON.stringify(remaining);
        const nextType = remaining.length === 1 ? remaining[0].type : 'album';
        await api.updateInternalMessageMedia(msg.id, nextUrl, nextType);
        setMessages(prev =>
          prev.map(m => (m.id === msg.id ? { ...m, mediaUrl: nextUrl, mediaType: nextType } : m))
        );
      }
      loadRecentChats();
      return;
    }
    await api.deleteInternalMessages([msg.id]);
    setMessages(prev => prev.filter(m => m.id !== msg.id));
    loadRecentChats();
  };

  const openForwardFromMessage = (msg: InternalMessage, albumTileIdx?: number) => {
    setContextMenu(null);
    const origSender = msg.forwardedFrom || msg.senderName || 'Xodim';
    const album = parseAlbumItems(msg);
    if (album && albumTileIdx !== undefined && album[albumTileIdx]) {
      const tile = album[albumTileIdx];
      setForwardPayloads([
        {
          text: tile.type === 'image' ? '' : (tile.name || ''),
          mediaUrl: tile.url,
          mediaType: tile.type,
          forwardedFrom: origSender,
        },
      ]);
    } else {
      setForwardPayloads([
        {
          text: msg.text || '',
          mediaUrl: msg.mediaUrl || '',
          mediaType: msg.mediaType || '',
          forwardedFrom: origSender,
        },
      ]);
    }
    setForwardSearch('');
    setForwardTargets([]);
  };

  const openForwardFromSelection = () => {
    if (totalSelectedCount === 0) return;
    const payloads: { text?: string; mediaUrl?: string; mediaType?: string; forwardedFrom: string }[] = [];
    const collectedVisuals: AlbumMediaItem[] = [];
    let visualSender = '';

    for (const m of messages) {
      const album = parseAlbumItems(m);
      if (album && album.length > 0) {
        const picked = selectedAlbumItems[m.id] || [];
        if (picked.length === 0) continue;
        if (picked.length === album.length) {
          payloads.push({
            text: m.text || '',
            mediaUrl: m.mediaUrl || '',
            mediaType: m.mediaType || 'album',
            forwardedFrom: m.forwardedFrom || m.senderName || 'Xodim',
          });
        } else {
          picked.forEach(idx => {
            const tile = album[idx];
            if (tile) {
              collectedVisuals.push(tile);
              if (!visualSender) visualSender = m.forwardedFrom || m.senderName || 'Xodim';
            }
          });
        }
        continue;
      }

      if (selectedMessageIds.includes(m.id)) {
        payloads.push({
          text: m.text || '',
          mediaUrl: m.mediaUrl || '',
          mediaType: m.mediaType || '',
          forwardedFrom: m.forwardedFrom || m.senderName || 'Xodim',
        });
      }
    }

    if (collectedVisuals.length > 1) {
      payloads.unshift({
        text: '',
        mediaUrl: JSON.stringify(collectedVisuals),
        mediaType: 'album',
        forwardedFrom: visualSender || 'Xodim',
      });
    } else if (collectedVisuals.length === 1) {
      payloads.unshift({
        text: '',
        mediaUrl: collectedVisuals[0].url,
        mediaType: collectedVisuals[0].type,
        forwardedFrom: visualSender || 'Xodim',
      });
    }

    if (payloads.length > 0) {
      setForwardPayloads(payloads);
      setForwardSearch('');
      setForwardTargets([]);
    }
  };

  const handleConfirmForward = async () => {
    if (!currentUser || !forwardPayloads || forwardTargets.length === 0 || isForwarding) return;
    setIsForwarding(true);
    const senderName =
      currentUser.name || `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Foydalanuvchi';

    try {
      for (const targetId of forwardTargets) {
        const targetStaff =
          targetId === 'general' ? GENERAL_CHAT_USER : users.find(u => u.id === targetId);
        const receiverName =
          targetId === 'general' ? 'Umumiy guruh' : targetStaff?.name || 'Xodim';

        for (const item of forwardPayloads) {
          const res = await api.sendInternalMessage({
            sender_id: currentUser.id,
            sender_name: senderName,
            receiver_id: targetId,
            receiver_name: receiverName,
            text: item.text || '',
            media_url: item.mediaUrl || '',
            media_type: item.mediaType || '',
            forwarded_from: item.forwardedFrom,
          });
          if (res.success && res.message && selectedUser?.id === targetId) {
            setMessages(prev => (prev.some(m => m.id === res.message.id) ? prev : [...prev, res.message]));
          }
        }
      }

      loadRecentChats();
      setForwardPayloads(null);
      setForwardTargets([]);
      clearAllSelections();
      setIsSelectionMode(false);
      showToast(`${forwardTargets.length} ta suhbatga ulashildi`);
    } catch (e) {
      console.error('Failed to forward messages:', e);
    } finally {
      setIsForwarding(false);
    }
  };

  const openMediaInGallery = (
    msgId: string,
    albumItemIndex: number | null,
    fallbackUrl: string,
    fallbackType: 'image' | 'video' = 'image'
  ) => {
    const galleryItems: { url: string; type: 'image' | 'video'; name?: string; sender?: string; time?: string }[] = [];
    let targetIndex = 0;

    for (const msg of messages) {
      const timeLabel = formatTelegramDateTime(msg.createdAt);
      const senderLabel = msg.senderName || 'Xodim';
      const album = parseAlbumItems(msg);
      if (album && album.length > 0) {
        album.forEach((it, idx) => {
          if (it.type === 'image' || it.type === 'video') {
            if (msg.id === msgId && albumItemIndex === idx) {
              targetIndex = galleryItems.length;
            }
            galleryItems.push({ url: it.url, type: it.type, name: it.name, sender: senderLabel, time: timeLabel });
          }
        });
        continue;
      }

      const rawUrl = msg.mediaUrl || (msg as any).media_url;
      const mType = (msg.mediaType || (msg as any).media_type || '').toLowerCase();
      const isImageMsg = mType === 'image' || mType === 'gif' ||
        (typeof rawUrl === 'string' && (rawUrl.startsWith('data:image') || /\.(jpeg|jpg|gif|png|webp|svg|bmp)($|\?)/i.test(rawUrl)));
      const isVideoMsg = mType === 'video' ||
        (typeof rawUrl === 'string' && (rawUrl.startsWith('data:video') || /\.(mp4|mov|mkv|avi|m4v)($|\?)/i.test(rawUrl)));

      if (rawUrl && (isImageMsg || isVideoMsg)) {
        if (msg.id === msgId && albumItemIndex === null) {
          targetIndex = galleryItems.length;
        }
        galleryItems.push({
          url: rawUrl,
          type: isVideoMsg ? 'video' : 'image',
          name: msg.text || (isVideoMsg ? 'video.mp4' : 'rasm.jpg'),
          sender: senderLabel,
          time: timeLabel
        });
      }
    }

    if (galleryItems.length === 0 && fallbackUrl) {
      setViewingGallery({ items: [{ url: fallbackUrl, type: fallbackType }], index: 0 });
      return;
    }

    setViewingGallery({
      items: galleryItems,
      index: targetIndex,
    });
  };

  const openSenderDirectChat = (msg: InternalMessage, senderStaff?: Staff, senderDisplayName?: string) => {
    if (isSelectionMode) return;
    const matched = senderStaff || users.find(
      u => u.id === msg.senderId ||
        (senderDisplayName && u.name && u.name.toLowerCase() === senderDisplayName.toLowerCase()) ||
        (msg.senderName && u.name && u.name.toLowerCase() === msg.senderName.toLowerCase())
    );
    if (matched) {
      selectUserChat(matched);
      return;
    }
    if (msg.senderId && msg.senderId !== currentUser?.id) {
      selectUserChat({
        id: msg.senderId,
        name: senderDisplayName || msg.senderName || 'Xodim',
        phone: '',
        email: '',
        role: 'manager',
        roleTitle: 'Xodim',
        status: 'active',
        isOnline: false,
        assignedDeals: 0,
      } as Staff);
    } else {
      showToast("Ushbu foydalanuvchi profili topilmadi");
    }
  };

  const handleSendMessage = async (mediaUrl?: string, mediaType?: string, customText?: string) => {
    if (!selectedUser || !currentUser || isSendingMedia) return;

    const isGeneral = selectedUser.id === 'general';
    const senderName = currentUser.name || `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Foydalanuvchi';
    const receiverName = isGeneral ? 'Umumiy guruh' : (selectedUser.name || `${selectedUser.firstName || ''} ${selectedUser.lastName || ''}`.trim() || 'Xodim');
    const rawInput = inputMessage.trim();

    // Edit existing message
    if (editingMessage && !mediaUrl) {
      if (!rawInput) return;
      const targetEdit = editingMessage;
      setEditingMessage(null);
      setInputMessage('');
      setMessages(prev => prev.map(m => (m.id === targetEdit.id ? { ...m, text: rawInput, isEdited: true } : m)));
      try {
        await api.editInternalMessage(targetEdit.id, rawInput);
        loadRecentChats();
      } catch (e) {
        console.error('Failed to edit message:', e);
      }
      return;
    }

    const activeReply = replyingTo;
    const replyPayload = activeReply
      ? {
          reply_to_id: activeReply.id,
          reply_to_sender: activeReply.senderName || 'Xodim',
          reply_to_text: getMessageSummary(activeReply),
          reply_to_media_type: activeReply.mediaType || '',
        }
      : {};

    // Direct single send (e.g. voice message recording)
    if (mediaUrl) {
      const textToSend = customText !== undefined ? customText : rawInput;
      if (!textToSend && !mediaUrl) return;
      playSendSound();
      setInputMessage('');
      setReplyingTo(null);
      setShowEmojiPicker(false);
      setShowPlusMenu(false);

      try {
        const res = await api.sendInternalMessage({
          sender_id: currentUser.id,
          sender_name: senderName,
          receiver_id: isGeneral ? 'general' : selectedUser.id,
          receiver_name: receiverName,
          text: textToSend,
          media_url: mediaUrl,
          media_type: mediaType || '',
          ...replyPayload,
        });
        if (res.success && res.message) {
          setMessages(prev => prev.some(m => m.id === res.message.id) ? prev : [...prev, res.message]);
          scrollToBottom();
          const targetKey = isGeneral ? 'general' : selectedUser.id;
          const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
          const preview = (mediaType === 'audio' ? '🎤 Ovozli xabar' : (mediaType === 'image' ? '📷 Rasm' : (mediaType === 'video' ? '🎬 Video' : (textToSend || 'Media fayl'))));
          setRecentMap(prev => ({ ...prev, [targetKey]: { lastMessage: preview, lastTime: nowIso, lastSender: senderName, unread: 0 } }));
          loadRecentChats();
        }
      } catch (e) {
        console.error('Failed to send message:', e);
      }
      return;
    }

    // Batch send all queued attachments (+ optional caption) OR plain text message
    if (pendingAttachments.length === 0 && !rawInput) return;

    playSendSound();
    const itemsToSend = [...pendingAttachments];
    setInputMessage('');
    setPendingAttachments([]);
    setReplyingTo(null);
    setShowEmojiPicker(false);
    setShowPlusMenu(false);

    if (itemsToSend.length === 0) {
      try {
        const res = await api.sendInternalMessage({
          sender_id: currentUser.id,
          sender_name: senderName,
          receiver_id: isGeneral ? 'general' : selectedUser.id,
          receiver_name: receiverName,
          text: rawInput,
          media_url: '',
          media_type: '',
          ...replyPayload,
        });
        if (res.success && res.message) {
          setMessages(prev => prev.some(m => m.id === res.message.id) ? prev : [...prev, res.message]);
          scrollToBottom();
          const targetKey = isGeneral ? 'general' : selectedUser.id;
          const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
          setRecentMap(prev => ({ ...prev, [targetKey]: { lastMessage: rawInput, lastTime: nowIso, lastSender: senderName, unread: 0 } }));
          loadRecentChats();
        }
      } catch (e) {
        console.error('Failed to send message:', e);
      }
      return;
    }

    setIsSendingMedia(true);
    forceScrollNextRef.current = true;
    try {
      const resolvedItems: { url: string; type: PendingAttachment['type']; name: string }[] = [];
      for (const item of itemsToSend) {
        let resolvedUrl = item.url;
        const pendingUpload = uploadPromisesRef.current.get(item.id);
        if (pendingUpload) {
          resolvedUrl = await pendingUpload;
          uploadPromisesRef.current.delete(item.id);
        }
        if (resolvedUrl && !resolvedUrl.startsWith('blob:')) {
          resolvedItems.push({ url: resolvedUrl, type: item.type, name: item.name });
        }
      }

      const visualItems = resolvedItems.filter(it => it.type === 'image' || it.type === 'video');
      const otherItems = resolvedItems.filter(it => it.type !== 'image' && it.type !== 'video');
      let lastPreview = 'Media fayl';
      let replyApplied = false;

      if (visualItems.length > 1) {
        const albumPayload = JSON.stringify(visualItems.map(v => ({ url: v.url, type: v.type, name: v.name })));
        const albumCaption = otherItems.length === 0 ? rawInput : '';
        const res = await api.sendInternalMessage({
          sender_id: currentUser.id,
          sender_name: senderName,
          receiver_id: isGeneral ? 'general' : selectedUser.id,
          receiver_name: receiverName,
          text: albumCaption,
          media_url: albumPayload,
          media_type: 'album',
          ...(!replyApplied ? replyPayload : {}),
        });
        replyApplied = true;
        if (res.success && res.message) {
          setMessages(prev => prev.some(m => m.id === res.message.id) ? prev : [...prev, res.message]);
          lastPreview = albumCaption || `🖼 ${visualItems.length} ta rasm`;
        }
      } else if (visualItems.length === 1) {
        const single = visualItems[0];
        const caption = otherItems.length === 0 ? rawInput : '';
        const res = await api.sendInternalMessage({
          sender_id: currentUser.id,
          sender_name: senderName,
          receiver_id: isGeneral ? 'general' : selectedUser.id,
          receiver_name: receiverName,
          text: caption,
          media_url: single.url,
          media_type: single.type,
          ...(!replyApplied ? replyPayload : {}),
        });
        replyApplied = true;
        if (res.success && res.message) {
          setMessages(prev => prev.some(m => m.id === res.message.id) ? prev : [...prev, res.message]);
          lastPreview = single.type === 'video' ? '🎬 Video' : '📷 Rasm';
        }
      }

      for (let i = 0; i < otherItems.length; i++) {
        const item = otherItems[i];
        const isLastOther = i === otherItems.length - 1;
        const textForItem = (isLastOther && rawInput) ? rawInput : item.name;

        const res = await api.sendInternalMessage({
          sender_id: currentUser.id,
          sender_name: senderName,
          receiver_id: isGeneral ? 'general' : selectedUser.id,
          receiver_name: receiverName,
          text: textForItem,
          media_url: item.url,
          media_type: item.type,
          ...(!replyApplied ? replyPayload : {}),
        });
        replyApplied = true;

        if (res.success && res.message) {
          setMessages(prev => prev.some(m => m.id === res.message.id) ? prev : [...prev, res.message]);
          lastPreview = item.type === 'audio' ? `🎵 ${item.name || 'Audio'}` : (item.name || 'Media fayl');
        }
      }

      scrollToBottom();
      const targetKey = isGeneral ? 'general' : selectedUser.id;
      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      setRecentMap(prev => ({
        ...prev,
        [targetKey]: {
          lastMessage: resolvedItems.length > 1 ? `🖼 ${resolvedItems.length} ta media` : lastPreview,
          lastTime: nowIso,
          lastSender: senderName,
          unread: 0
        }
      }));
      loadRecentChats();
    } catch (e) {
      console.error('Failed to send batch media:', e);
    } finally {
      setIsSendingMedia(false);
    }
  };

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxWidth = 1200;
          const maxHeight = 1200;
          let width = img.width;
          let height = img.height;

          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => resolve(e.target?.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const detectAttachmentType = (file: File): 'image' | 'video' | 'audio' | 'file' => {
    const mime = (file.type || '').toLowerCase();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) return 'image';
    if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'].includes(ext)) return 'video';
    if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'aac', 'flac'].includes(ext)) return 'audio';
    return 'file';
  };

  const readFileAsDataUrl = (file: File): Promise<string> => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string) || '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });

  const enqueueFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    for (const file of files) {
      const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const mediaType = detectAttachmentType(file);
      const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');

      if (mediaType === 'image' && !isGif) {
        const compressed = await compressImage(file);
        if (compressed) {
          setPendingAttachments(prev => [...prev, { id, url: compressed, type: 'image', name: file.name, uploading: false }]);
        }
        continue;
      }

      const objectPreviewUrl = URL.createObjectURL(file);
      setPendingAttachments(prev => [
        ...prev,
        { id, url: objectPreviewUrl, type: mediaType, name: file.name, uploading: true }
      ]);

      const uploadTask = (async () => {
        try {
          const uploaded = await api.uploadMedia(file);
          if (uploaded?.url) {
            setPendingAttachments(prev => prev.map(att => att.id === id ? { ...att, url: uploaded.url, uploading: false } : att));
            return uploaded.url;
          }
        } catch {
          // fallback for small files when backend media upload unavailable
        }
        const fallbackDataUrl = file.size <= 15 * 1024 * 1024 ? await readFileAsDataUrl(file) : '';
        setPendingAttachments(prev => prev.map(att => att.id === id ? { ...att, url: fallbackDataUrl || att.url, uploading: false } : att));
        return fallbackDataUrl;
      })();

      uploadPromisesRef.current.set(id, uploadTask);
    }
  };

  const removePendingAttachment = (id: string) => {
    uploadPromisesRef.current.delete(id);
    setPendingAttachments(prev => prev.filter(att => att.id !== id));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await enqueueFiles(files);
    }
    setShowPlusMenu(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (docInputRef.current) docInputRef.current.value = '';
  };

  const iosPatternStyle: React.CSSProperties = React.useMemo(() => {
    if (theme === 'dark') {
      return {
        backgroundColor: '#0b0c0e',
        backgroundImage: IOS_PATTERN_DARK_SVG,
        backgroundSize: '80px 80px',
        backgroundRepeat: 'repeat',
      };
    }
    return {
      backgroundColor: '#eef7f0',
      backgroundImage: IOS_PATTERN_SVG,
      backgroundSize: '80px 80px',
      backgroundRepeat: 'repeat',
    };
  }, [theme]);

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      await enqueueFiles(pastedFiles);
    }
  };

  // Universal Cross-Platform WAV Audio Voice Recording
  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast("Brauzeringiz ovoz yozishni qo'llab-quvvatlamaydi.");
        return;
      }

      const recorder = new UniversalWavRecorder();
      wavRecorderRef.current = recorder;
      await recorder.start((vol) => {
        setLiveRecordVolume(vol);
      });

      setIsRecording(true);
      setRecordingTimer(0);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(() => {
        setRecordingTimer(prev => prev + 1);
      }, 1000);
    } catch (err: any) {
      console.error('Microphone error:', err);
      showToast("Mikrofondan foydalanishga ruxsat berilmadi yoki mikrofon ulanmagan.");
    }
  };

  const stopRecordingToPreview = async () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    const recorder = wavRecorderRef.current;
    wavRecorderRef.current = null;
    const timerSecs = recordingTimer;

    setIsRecording(false);
    setRecordingTimer(0);
    setLiveRecordVolume(15);

    if (recorder) {
      try {
        const result = await recorder.stop();
        if (result && result.base64) {
          const effectiveDur = result.duration > 0.2 ? result.duration : Math.max(1, timerSecs);
          setRecordedVoice({ ...result, duration: effectiveDur });
          setTrimRange([0, 1]);
          setPreviewTime(0);
          setIsPreviewPlaying(false);
        }
      } catch (e) {
        console.error('Failed to stop & prepare preview audio:', e);
      }
    }
  };

  const togglePreviewVoicePlay = () => {
    const el = previewAudioRef.current;
    if (!el || !recordedVoice) return;
    if (isPreviewPlaying) {
      el.pause();
      setIsPreviewPlaying(false);
      return;
    }
    const startSec = trimRange[0] * recordedVoice.duration;
    const endSec = trimRange[1] * recordedVoice.duration;
    if (el.currentTime < startSec || el.currentTime >= endSec - 0.05) {
      el.currentTime = startSec;
      setPreviewTime(startSec);
    }
    el.play().then(() => setIsPreviewPlaying(true)).catch(() => {});
  };

  const discardRecordedVoice = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setIsPreviewPlaying(false);
    setPreviewTime(0);
    setRecordedVoice(null);
    setTrimRange([0, 1]);
  };

  const sendRecordedVoice = async () => {
    if (!recordedVoice) return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPreviewPlaying(false);

    const [tStart, tEnd] = trimRange;
    const needsTrim = tStart > 0.01 || tEnd < 0.99;
    let payloadBase64 = recordedVoice.base64;
    let finalDurationSecs = Math.max(1, Math.round(recordedVoice.duration * (tEnd - tStart)));

    if (needsTrim && recordedVoice.samples.length > 0) {
      const startSample = Math.floor(tStart * recordedVoice.samples.length);
      const endSample = Math.max(startSample + 1000, Math.floor(tEnd * recordedVoice.samples.length));
      const sliced = recordedVoice.samples.slice(startSample, endSample);
      const trimmedBlob = encodeWAV(sliced, recordedVoice.sampleRate);
      payloadBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string) || recordedVoice.base64);
        reader.readAsDataURL(trimmedBlob);
      });
      finalDurationSecs = Math.max(1, Math.round(sliced.length / recordedVoice.sampleRate));
    }

    const durationLabel = formatTimer(finalDurationSecs);
    setRecordedVoice(null);
    setPreviewTime(0);
    setTrimRange([0, 1]);
    await handleSendMessage(payloadBase64, 'audio', durationLabel);
  };

  useEffect(() => {
    if (!trimDragging) return;
    const handleMove = (e: MouseEvent) => {
      const track = trimTrackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      setTrimRange(prev => {
        if (trimDragging === 'start') {
          return [Math.min(ratio, prev[1] - 0.06), prev[1]];
        }
        return [prev[0], Math.max(ratio, prev[0] + 0.06)];
      });
    };
    const handleUp = () => setTrimDragging(null);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [trimDragging]);

  const stopRecordingAndSend = async () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    const recorder = wavRecorderRef.current;
    const finalDuration = formatTimer(recordingTimer);

    setIsRecording(false);
    setRecordingTimer(0);
    setLiveRecordVolume(15);

    if (recorder) {
      try {
        const result = await recorder.stop();
        if (result && result.base64) {
          handleSendMessage(result.base64, 'audio', finalDuration);
        }
      } catch (e) {
        console.error('Failed to stop & process WAV audio:', e);
      }
    }
  };

  const cancelRecording = () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (wavRecorderRef.current) {
      wavRecorderRef.current.cancel();
      wavRecorderRef.current = null;
    }
    setIsRecording(false);
    setRecordingTimer(0);
    setLiveRecordVolume(15);
  };

  const clearAllSelections = () => {
    setSelectedMessageIds([]);
    setSelectedAlbumItems({});
  };

  const totalSelectedCount =
    selectedMessageIds.length +
    Object.values(selectedAlbumItems).reduce((sum, idxs) => sum + idxs.length, 0);

  const totalSelectableCount = messages.reduce((sum, m) => {
    const album = parseAlbumItems(m);
    return sum + (album && album.length > 0 ? album.length : 1);
  }, 0);

  // Telegram-style Selection and Deletion Handlers
  const toggleSelectMessage = (msgId: string) => {
    const targetMsg = messages.find(m => m.id === msgId);
    const album = targetMsg ? parseAlbumItems(targetMsg) : null;
    if (album && album.length > 0) {
      setSelectedAlbumItems(prev => {
        const current = prev[msgId] || [];
        const allSelected = current.length === album.length;
        const next = { ...prev };
        if (allSelected) {
          delete next[msgId];
        } else {
          next[msgId] = album.map((_, idx) => idx);
        }
        return next;
      });
      return;
    }
    setSelectedMessageIds(prev =>
      prev.includes(msgId) ? prev.filter(id => id !== msgId) : [...prev, msgId]
    );
  };

  const toggleSelectAlbumTile = (msgId: string, tileIndex: number) => {
    setSelectedAlbumItems(prev => {
      const current = prev[msgId] || [];
      const exists = current.includes(tileIndex);
      const updated = exists ? current.filter(i => i !== tileIndex) : [...current, tileIndex];
      const next = { ...prev };
      if (updated.length === 0) {
        delete next[msgId];
      } else {
        next[msgId] = updated;
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (totalSelectableCount > 0 && totalSelectedCount === totalSelectableCount) {
      clearAllSelections();
      return;
    }
    const nextMsgIds: string[] = [];
    const nextAlbumMap: Record<string, number[]> = {};
    for (const m of messages) {
      const album = parseAlbumItems(m);
      if (album && album.length > 0) {
        nextAlbumMap[m.id] = album.map((_, idx) => idx);
      } else {
        nextMsgIds.push(m.id);
      }
    }
    setSelectedMessageIds(nextMsgIds);
    setSelectedAlbumItems(nextAlbumMap);
  };

  const handleDeleteSelectedMessages = async () => {
    if (totalSelectedCount === 0) return;
    try {
      const fullDeleteIds = new Set<string>(selectedMessageIds);
      const partialUpdates: { msgId: string; mediaUrl: string; mediaType: string }[] = [];

      for (const [msgId, pickedIndices] of Object.entries(selectedAlbumItems)) {
        if (!pickedIndices || pickedIndices.length === 0) continue;
        const msg = messages.find(m => m.id === msgId);
        const album = msg ? parseAlbumItems(msg) : null;
        if (!album || album.length === 0) {
          fullDeleteIds.add(msgId);
          continue;
        }
        const remaining = album.filter((_, idx) => !pickedIndices.includes(idx));
        if (remaining.length === 0) {
          fullDeleteIds.add(msgId);
        } else if (remaining.length === 1) {
          partialUpdates.push({
            msgId,
            mediaUrl: remaining[0].url,
            mediaType: remaining[0].type,
          });
        } else {
          partialUpdates.push({
            msgId,
            mediaUrl: JSON.stringify(remaining),
            mediaType: 'album',
          });
        }
      }

      if (fullDeleteIds.size > 0) {
        await api.deleteInternalMessages(Array.from(fullDeleteIds));
      }
      for (const upd of partialUpdates) {
        await api.updateInternalMessageMedia(upd.msgId, upd.mediaUrl, upd.mediaType);
      }

      setMessages(prev =>
        prev
          .filter(m => !fullDeleteIds.has(m.id))
          .map(m => {
            const upd = partialUpdates.find(u => u.msgId === m.id);
            return upd ? { ...m, mediaUrl: upd.mediaUrl, mediaType: upd.mediaType } : m;
          })
      );
      clearAllSelections();
      setIsSelectionMode(false);
      setShowDeleteConfirmModal(false);
      loadRecentChats();
    } catch (e) {
      console.error('Failed to delete messages:', e);
    }
  };

  const handleClearHistory = async () => {
    if (!currentUser || !selectedUser) return;
    try {
      await api.clearInternalChatHistory(currentUser.id, selectedUser.id);
      setMessages([]);
      clearAllSelections();
      setIsSelectionMode(false);
      setShowClearHistoryModal(false);
      loadRecentChats();
    } catch (e) {
      console.error('Failed to clear chat history:', e);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatRecentTime = (timeStr?: string) => {
    const d = parseMessageDate(timeStr);
    if (!d) return '';
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetMid = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayMid - targetMid) / 86400000);
    if (diffDays === 0) return formatMessageClock(timeStr);
    if (diffDays === 1) return 'Kecha';
    if (d.getFullYear() === now.getFullYear()) {
      return `${d.getDate()} ${UZ_SHORT_MONTHS[d.getMonth()]}`;
    }
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  };

  const parseTimestamp = (t?: string): number => {
    const d = parseMessageDate(t);
    return d ? d.getTime() : 0;
  };

  const getRecentForUser = (user: Staff) => {
    if (!user) return undefined;
    if (recentMap[user.id]) return recentMap[user.id];
    const uPhoneNorm = (user.phone || '').replace(/\D/g, '');
    for (const [key, val] of Object.entries(recentMap)) {
      if (key === user.id) return val;
      if (uPhoneNorm && uPhoneNorm.length >= 7 && key.includes(uPhoneNorm.slice(-9))) return val;
      if (val?.lastSender && user.name && val.lastSender.toLowerCase() === user.name.toLowerCase()) return val;
    }
    return undefined;
  };

  const filteredUsers = users.filter(u => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return u.name?.toLowerCase().includes(q) || u.phone?.includes(q) || u.roleTitle?.toLowerCase().includes(q);
  });

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    const recentA = getRecentForUser(a);
    const recentB = getRecentForUser(b);
    const timeA = recentA?.lastTime || '';
    const timeB = recentB?.lastTime || '';

    const tsA = parseTimestamp(timeA);
    const tsB = parseTimestamp(timeB);

    // 1. Latest message timestamp comes first (floats to the very top)
    if (tsA > 0 || tsB > 0) {
      if (tsA > 0 && tsB > 0 && tsA !== tsB) {
        return tsB - tsA;
      }
      if (tsA > 0 && tsB === 0) return -1;
      if (tsA === 0 && tsB > 0) return 1;
    }

    // 2. Unread messages come next
    const unreadA = recentA?.unread || 0;
    const unreadB = recentB?.unread || 0;
    if (unreadA !== unreadB) {
      return unreadB - unreadA;
    }

    // 3. Alphabetical fallback
    return (a.name || '').localeCompare(b.name || '');
  });

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  };

  const getStandaloneChatUrl = () => {
    const chatParam = selectedUser?.id ? `?chat=${encodeURIComponent(selectedUser.id)}` : '';
    return `${window.location.origin}/chat/staff/window${chatParam}`;
  };

  const handleOpenPopupWindow = (overrideUrl?: string) => {
    const targetUrl = overrideUrl || getStandaloneChatUrl();
    const w = 420;
    const h = 680;
    const left = Math.max(0, window.screenX + window.outerWidth - w - 24);
    const top = Math.max(0, window.screenY + window.outerHeight - h - 24);
    const popup = window.open(
      targetUrl,
      'odim_staff_chat_window',
      `popup=yes,width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=no`
    );
    if (popup) {
      popup.focus();
      if (!isStandalone) {
        pipWindowRef.current = popup;
        setIsPipOpen(true);
        const timer = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(timer);
            pipWindowRef.current = null;
            setIsPipOpen(false);
          }
        }, 700);
      }
    } else {
      showToast("Alohida oyna bloklandi — brauzerda pop-up ruxsatini yoqing");
    }
  };

  const handleOpenPictureInPicture = async () => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      pipWindowRef.current = null;
      setIsPipOpen(false);
      return;
    }

    const windowUrl = getStandaloneChatUrl();
    const docPip = (window as any).documentPictureInPicture;
    if (docPip && typeof docPip.requestWindow === 'function') {
      try {
        const pipWin: Window = await docPip.requestWindow({
          width: 420,
          height: 680,
        });
        pipWindowRef.current = pipWin;
        setIsPipOpen(true);
        pipWin.document.title = selectedUser?.name ? `ODIM Chat • ${selectedUser.name}` : 'ODIM Chat';
        pipWin.document.documentElement.style.cssText = 'margin:0;padding:0;width:100%;height:100%;overflow:hidden;';
        pipWin.document.body.style.cssText = 'margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#ffffff;';
        const frame = pipWin.document.createElement('iframe');
        frame.src = windowUrl;
        frame.allow = 'microphone; camera; autoplay; clipboard-read; clipboard-write';
        frame.style.cssText = 'width:100%;height:100%;border:0;display:block;';
        pipWin.document.body.appendChild(frame);
        pipWin.addEventListener('pagehide', () => {
          pipWindowRef.current = null;
          setIsPipOpen(false);
        });
        return;
      } catch (err) {
        console.warn('Document PiP fallback to popup:', err);
      }
    }

    handleOpenPopupWindow(windowUrl);
  };

  return (
    <div className={`staff-ios-page ${isStandalone ? 'is-standalone' : ''}`}>
      {toastMsg && (
        <div className="chat-floating-toast">
          <CircleCheck size={18} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. iOS SEGMENTED TOP NAVIGATION (hidden in standalone PiP / popup window) */}
      {!isStandalone && (
        <div className="staff-ios-topbar">
          <div className="ios-segmented-control">
            <button type="button" className="ios-segment-btn active">
              <Users size={16} strokeWidth={2} />
              <span>Foydalanuvchilar Chati</span>
              <span className="ios-segment-count">{users.length + 1}</span>
            </button>

            <button
              type="button"
              className="ios-segment-btn"
              onClick={() => navigate('/chat/inbox')}
              title="Mijozlar Inboxi"
            >
              <MessageCircle size={16} strokeWidth={2} />
              <span>Mijozlar Inboxi</span>
            </button>
          </div>

          <div className="staff-ios-topbar-actions">
            {!isMobileViewport && !isStandalone && (
              <div className="ios-window-size-pills" title="Chat oynasi o'lchamini tanlash">
                <button
                  type="button"
                  className={`ios-window-size-btn ${chatWindowSize === null ? 'active' : ''}`}
                  onClick={() => setChatWindowSize(null)}
                  title="To'liq ekran"
                >
                  <Maximize2 size={14} strokeWidth={2} />
                  <span>To'liq</span>
                </button>
                <button
                  type="button"
                  className={`ios-window-size-btn ${chatWindowSize && chatWindowSize.width >= 560 && chatWindowSize.width < 900 ? 'active' : ''}`}
                  onClick={() => {
                    const maxW = mainCardRef.current?.parentElement?.clientWidth ?? 900;
                    const maxH = mainCardRef.current?.parentElement?.clientHeight ?? 720;
                    manualCollapseRef.current = null;
                    setChatWindowSize({ width: Math.min(760, maxW), height: Math.min(640, maxH) });
                  }}
                  title="Ixcham (Telegram Desktop)"
                >
                  <Columns2 size={14} strokeWidth={2} />
                  <span>Ixcham</span>
                </button>
                <button
                  type="button"
                  className={`ios-window-size-btn ${chatWindowSize && chatWindowSize.width < 560 ? 'active' : ''}`}
                  onClick={() => {
                    const maxH = mainCardRef.current?.parentElement?.clientHeight ?? 720;
                    setChatWindowSize({ width: 390, height: Math.min(680, maxH) });
                  }}
                  title="Mobil ko'rinishga kichraytirish"
                >
                  <Smartphone size={14} strokeWidth={2} />
                  <span>Mobil</span>
                </button>
                <button
                  type="button"
                  className={`ios-window-size-btn ${isPipOpen ? 'active' : ''}`}
                  onClick={handleOpenPictureInPicture}
                  title={isPipOpen ? "Alohida oynani yopish" : "Alohida oyna (Kartinka-v-kartinke)"}
                >
                  <PictureInPicture2 size={14} strokeWidth={2} />
                  <span>PiP oyna</span>
                </button>
              </div>
            )}

            <button
              type="button"
              className={`ios-profile-toggle-pill ${showUserCard ? 'active' : ''}`}
              onClick={() => {
                setProfileActiveTab(null);
                setShowUserCard(!showUserCard);
              }}
              title="Profil va yuborilgan media fayllar"
            >
              <UserRound size={16} strokeWidth={2} />
              <span>{selectedUser?.id === 'general' ? 'Guruh profili' : 'Xodim Profili'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. MAIN iOS / TELEGRAM SPLIT-VIEW WORKSPACE */}
      <div className={`staff-ios-workspace ${chatWindowSize && !isMobileViewport ? 'is-window-resized' : ''}`}>
        <div
          ref={mainCardRef}
          style={
            chatWindowSize && !isMobileViewport
              ? {
                  width: `${chatWindowSize.width}px`,
                  height: `${chatWindowSize.height}px`,
                  maxWidth: '100%',
                  maxHeight: '100%',
                  flex: 'none',
                }
              : undefined
          }
          className={`staff-ios-main-card ${
            isMobileLayout
              ? (mobileShowChat ? 'is-mobile-chat' : 'is-mobile-list')
              : (isChatListCollapsed ? 'is-sidebar-collapsed' : '')
          } ${isShortLayout ? 'is-short-layout' : ''} ${chatWindowSize && !isMobileViewport ? 'is-windowed' : ''}`}
        >

          {/* LEFT SIDEBAR: TELEGRAM / iOS COLLAPSIBLE CHAT LIST */}
          <div
            className={`ios-contacts-sidebar ${!isMobileLayout && isChatListCollapsed ? 'is-collapsed' : ''}`}
            style={!isMobileLayout && !isChatListCollapsed ? { width: `${chatSidebarWidth}px` } : undefined}
          >
            {!isMobileLayout && isChatListCollapsed ? (
              <div className="ios-sidebar-top is-compact-top">
                <button
                  type="button"
                  className="ios-compact-rail-btn"
                  onClick={() => toggleChatListCollapsed(false)}
                  title="Chatlar ro'yxatini ochish"
                  aria-label="Chatlar ro'yxatini ochish"
                >
                  <ListIndentIncrease size={19} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  className="ios-compact-rail-btn"
                  onClick={() => {
                    toggleChatListCollapsed(false);
                    setTimeout(() => searchInputRef.current?.focus(), 180);
                  }}
                  title="Qidiruv"
                  aria-label="Qidiruv"
                >
                  <Search size={18} strokeWidth={2} />
                </button>
              </div>
            ) : (
              <div className="ios-sidebar-top">
                <div className="ios-sidebar-title-row">
                  <h2 className="ios-large-title">Foydalanuvchilar</h2>
                  {!isMobileLayout && (
                    <button
                      type="button"
                      className="ios-sidebar-collapse-btn"
                      onClick={() => toggleChatListCollapsed(true)}
                      title="Chatlar ro'yxatini yig'ish"
                      aria-label="Chatlar ro'yxatini yig'ish"
                    >
                      <ListIndentDecrease size={16} strokeWidth={2} />
                    </button>
                  )}
                </div>

                <div className="ios-search-field">
                  <Search size={16} color="#8e8e93" strokeWidth={2} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    className="ios-search-input"
                    placeholder="Qidiruv"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      style={{ background: 'none', border: 'none', color: '#8e8e93', cursor: 'pointer', display: 'flex', padding: 0 }}
                      aria-label="Tozalash"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="ios-contacts-scroll">
              {/* PINNED GENERAL GROUP CHAT */}
              <div
                className={`ios-pinned-group-card ${selectedUser?.id === 'general' ? 'active' : ''}`}
                onClick={() => selectUserChat(GENERAL_CHAT_USER)}
                title={
                  !isMobileLayout && isChatListCollapsed
                    ? `Umumiy guruh${recentMap['general']?.lastMessage ? ` — ${recentMap['general'].lastMessage}` : ''}`
                    : undefined
                }
              >
                <div className="ios-avatar-wrap">
                  <div className="ios-avatar-circle group-avatar">
                    <Users size={21} strokeWidth={2} />
                  </div>
                  <div className="ios-online-badge online" />
                  {!isMobileLayout && isChatListCollapsed && (recentMap['general']?.unread || 0) > 0 && (
                    <span className="ios-compact-unread-badge">
                      {recentMap['general']?.unread}
                    </span>
                  )}
                </div>

                <div className="ios-contact-meta">
                  <div className="ios-contact-top">
                    <span className="ios-contact-name" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Globe size={13} strokeWidth={2.2} />
                      <span>Umumiy guruh</span>
                    </span>
                    <span className="ios-contact-time-row">
                      {recentMap['general']?.lastTime && (
                        <span>{formatRecentTime(recentMap['general'].lastTime)}</span>
                      )}
                      <ChevronRight size={13} />
                    </span>
                  </div>
                  <div className="ios-contact-bottom">
                    <span className="ios-contact-preview">
                      {recentMap['general']?.lastMessage ? (
                        `${recentMap['general'].lastSender ? recentMap['general'].lastSender.split(' ')[0] + ': ' : ''}${recentMap['general'].lastMessage}`
                      ) : (
                        "Barcha xodimlar guruhi"
                      )}
                    </span>
                    {(recentMap['general']?.unread || 0) > 0 && (
                      <span className="ios-unread-pill">
                        {recentMap['general']?.unread}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="ios-section-label">
                Shaxsiy xabarlar ({sortedUsers.length})
              </div>

              {sortedUsers.length === 0 ? (
                !isMobileLayout && isChatListCollapsed ? null : (
                  <div style={{ padding: '24px', color: '#8e8e93', textAlign: 'center', fontSize: '13px' }}>
                    Foydalanuvchilar topilmadi
                  </div>
                )
              ) : (
                sortedUsers.map(u => {
                  const isSelected = selectedUser?.id === u.id;
                  const matchedRole = roles.find(r => r.id === u.role);
                  const roleTitleStr = matchedRole?.title || matchedRole?.name || u.roleTitle || u.role || 'Kassir';
                  const userRecent = getRecentForUser(u);
                  const hasUnread = (userRecent?.unread || 0) > 0;

                  return (
                    <div
                      key={u.id}
                      className={`ios-contact-row ${isSelected ? 'active' : ''}`}
                      onClick={() => selectUserChat(u)}
                      title={
                        !isMobileLayout && isChatListCollapsed
                          ? `${u.name}${userRecent?.lastMessage ? ` — ${userRecent.lastMessage}` : ''}`
                          : undefined
                      }
                    >
                      {hasUnread && <span className="ios-unread-dot" />}

                      <div className="ios-avatar-wrap">
                        <div className="ios-avatar-circle">
                          {u.avatar ? (
                            <img src={u.avatar} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            getInitials(u.name)
                          )}
                        </div>
                        <div className={`ios-online-badge ${u.isOnline ? 'online' : ''}`} />
                        {!isMobileLayout && isChatListCollapsed && hasUnread && (
                          <span className="ios-compact-unread-badge">
                            {userRecent?.unread}
                          </span>
                        )}
                      </div>

                      <div className="ios-contact-meta">
                        <div className="ios-contact-top">
                          <span className="ios-contact-name">{u.name}</span>
                          <span className="ios-contact-time-row">
                            {userRecent?.lastTime && (
                              <span>{formatRecentTime(userRecent.lastTime)}</span>
                            )}
                            <ChevronRight size={13} />
                          </span>
                        </div>
                        <div className="ios-contact-bottom">
                          <span className="ios-contact-preview">
                            {userRecent?.lastMessage || (
                              <span className="ios-role-mini-tag">
                                {getRoleIcon(u.role, 10)}
                                <span>{cleanText(roleTitleStr)}</span>
                              </span>
                            )}
                          </span>
                          {hasUnread && (
                            <span className="ios-unread-pill">
                              {userRecent?.unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {!isMobileLayout && (
            <div
              className="ios-sidebar-resizer"
              onMouseDown={handleSidebarResizerDown}
              onDoubleClick={() => toggleChatListCollapsed()}
              title="Tortib kengaytiring/yig'ing (yoki ikki marta bosing)"
            />
          )}

          {/* CENTER COLUMN: iMESSAGE CONVERSATION WINDOW */}
          <div
            className="ios-chat-pane"
            onClick={() => {
              if (showEmojiPicker) setShowEmojiPicker(false);
              if (showPlusMenu) setShowPlusMenu(false);
            }}
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                if (!isDraggingOver) setIsDraggingOver(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setIsDraggingOver(false);
              }
            }}
            onDrop={async (e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              if (e.dataTransfer?.files?.length) {
                await enqueueFiles(e.dataTransfer.files);
              }
            }}
          >
            {isDraggingOver && selectedUser && (
              <div className="ios-drop-overlay">
                <div className="ios-drop-overlay-card">
                  <ImageIcon size={34} />
                  <span>Rasm, Video yoki MP3 fayllarni shu yerga tashlang</span>
                </div>
              </div>
            )}
            {selectedUser ? (
              <>
                {/* iOS FROSTED NAVIGATION HEADER */}
                <div className="ios-chat-navbar">
                  <div className="ios-navbar-left-cluster">
                    {isMobileLayout ? (
                      <button
                        type="button"
                        className="ios-mobile-back-btn"
                        onClick={() => {
                          setMobileShowChat(false);
                          setShowEmojiPicker(false);
                          setShowPlusMenu(false);
                        }}
                        title="Chatlar ro'yxatiga qaytish"
                        aria-label="Chatlar ro'yxatiga qaytish"
                      >
                        <ChevronLeft size={22} strokeWidth={2.4} />
                        {(() => {
                          const totalOtherUnread = Object.entries(recentMap).reduce((sum, [id, info]) => {
                            if (id === selectedUser.id) return sum;
                            return sum + (info?.unread || 0);
                          }, 0);
                          return totalOtherUnread > 0 ? (
                            <span className="ios-mobile-back-count">{totalOtherUnread}</span>
                          ) : null;
                        })()}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ios-desktop-sidebar-toggle"
                        onClick={() => toggleChatListCollapsed()}
                        title={isChatListCollapsed ? "Chatlar ro'yxatini ochish" : "Chatlar ro'yxatini yig'ish"}
                        aria-label={isChatListCollapsed ? "Chatlar ro'yxatini ochish" : "Chatlar ro'yxatini yig'ish"}
                      >
                        {isChatListCollapsed ? <ListIndentIncrease size={17} strokeWidth={2} /> : <ListIndentDecrease size={17} strokeWidth={2} />}
                      </button>
                    )}

                    <div
                      className="ios-navbar-peer is-clickable-peer"
                      onClick={() => {
                        setProfileActiveTab(null);
                        setShowUserCard(true);
                      }}
                      title="Profil va media fayllarni ko'rish"
                    >
                      <div className="ios-navbar-avatar-wrap">
                        <div className={`ios-navbar-avatar ${selectedUser.id === 'general' ? 'is-group' : ''}`}>
                          {selectedUser.id === 'general' ? (
                            <Users size={20} strokeWidth={2} />
                          ) : selectedUser.avatar ? (
                            <img src={selectedUser.avatar} alt={selectedUser.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            getInitials(selectedUser.name)
                          )}
                        </div>
                        <div className={`ios-online-badge ${selectedUser.id === 'general' || selectedUser.isOnline ? 'online' : ''}`} />
                      </div>

                      <div className="ios-navbar-info">
                        <h3 className="ios-navbar-name">
                          {selectedUser.id === 'general' ? 'Umumiy guruh' : selectedUser.name}
                        </h3>
                        <span className="ios-navbar-subtitle">
                          <span className={`ios-navbar-dot ${selectedUser.id === 'general' || selectedUser.isOnline ? 'online' : ''}`} />
                          {selectedUser.id === 'general' ? (
                            `${users.length + 1} nafar xodim • Umumiy kanal`
                          ) : (
                            `${selectedUser.isOnline ? 'Hozir online' : 'Oflayn'} • ${cleanText(selectedUser.roleTitle || 'Foydalanuvchi')}`
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT-HAND iOS PILL ACTIONS */}
                  <div className="ios-navbar-actions">
                    {!isStandalone ? (
                      <button
                        type="button"
                        className={`ios-nav-action-btn is-icon-only ${isPipOpen ? 'active' : ''}`}
                        onClick={handleOpenPictureInPicture}
                        title={isPipOpen ? "Alohida oynani yopish" : "Alohida oyna (Kartinka-v-kartinke)"}
                      >
                        <PictureInPicture2 size={15} strokeWidth={2} />
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`ios-nav-action-btn is-icon-only ${showUserCard ? 'active' : ''}`}
                          onClick={() => {
                            setProfileActiveTab(null);
                            setShowUserCard(!showUserCard);
                          }}
                          title="Profil va media fayllar"
                        >
                          <UserRound size={15} strokeWidth={2} />
                        </button>
                        {typeof window !== 'undefined' && window.self !== window.top && (
                          <button
                            type="button"
                            className="ios-nav-action-btn is-icon-only"
                            onClick={() => handleOpenPopupWindow()}
                            title="Mustaqil brauzer oynasiga chiqarish"
                          >
                            <ExternalLink size={15} strokeWidth={2} />
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      className={`ios-nav-action-btn ${isSelectionMode ? 'active' : ''}`}
                      onClick={() => {
                        setIsSelectionMode(!isSelectionMode);
                        clearAllSelections();
                      }}
                      title="Xabarlarni tanlab o'chirish"
                    >
                      <Trash2 size={14} strokeWidth={2} />
                      <span>{isSelectionMode ? 'Bekor qilish' : "O'chirish"}</span>
                    </button>

                    <button
                      type="button"
                      className="ios-nav-action-btn danger"
                      onClick={() => setShowClearHistoryModal(true)}
                      title="Suhbat tarixini tozalash"
                    >
                      <Eraser size={14} strokeWidth={2} />
                      <span>Tarixni tozalash</span>
                    </button>
                  </div>
                </div>

                {/* STICKY TOP AUDIO PLAYER BAR (ABOVE PINNED MESSAGE BAR) */}
                <audio
                  ref={globalAudioRef}
                  preload="auto"
                  playsInline
                  style={{ display: 'none' }}
                  onTimeUpdate={() => {
                    if (globalAudioRef.current) setAudioCurrentTime(globalAudioRef.current.currentTime);
                  }}
                  onLoadedMetadata={() => {
                    if (globalAudioRef.current && globalAudioRef.current.duration && isFinite(globalAudioRef.current.duration)) {
                      setAudioDuration(globalAudioRef.current.duration);
                    }
                  }}
                  onEnded={() => {
                    if (audioRepeat && globalAudioRef.current) {
                      globalAudioRef.current.currentTime = 0;
                      globalAudioRef.current.play().then(() => setAudioPlaying(true)).catch(() => {});
                    } else if (audioPlaylist.length > 1) {
                      handleNextAudio();
                    } else {
                      setAudioPlaying(false);
                      setAudioCurrentTime(0);
                    }
                  }}
                />

                {activeAudio && (
                  <div className="ios-top-audio-bar">
                    <div className="ios-top-audio-controls">
                      <button
                        type="button"
                        className="ios-top-audio-btn accent"
                        onClick={handlePrevAudio}
                        title="Oldingi trek"
                      >
                        <SkipBack size={15} fill="currentColor" />
                      </button>
                      <button
                        type="button"
                        className="ios-top-audio-btn accent"
                        onClick={() => handleToggleAudioTrack(activeAudio)}
                        title={audioPlaying ? "To'xtatish" : 'Ijro etish'}
                      >
                        {audioPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                      </button>
                      <button
                        type="button"
                        className="ios-top-audio-btn accent"
                        onClick={handleNextAudio}
                        title="Keyingi trek"
                      >
                        <SkipForward size={15} fill="currentColor" />
                      </button>
                    </div>

                    <div
                      className="ios-top-audio-center"
                      onClick={() => scrollToMessageId(activeAudio.msgId)}
                      title="Xabarga o'tish"
                    >
                      <span className="ios-top-audio-title">{activeAudio.title}</span>
                      <span className="ios-top-audio-time">{formatAudioMmSs(audioCurrentTime)}</span>
                    </div>

                    <div className="ios-top-audio-right">
                      <button
                        type="button"
                        className={`ios-top-audio-btn ${!audioMuted ? 'accent' : ''}`}
                        onClick={handleToggleAudioMute}
                        title={audioMuted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
                      >
                        {audioMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                      </button>
                      <button
                        type="button"
                        className={`ios-top-audio-btn ${audioShuffle ? 'accent' : ''}`}
                        onClick={() => setAudioShuffle(v => !v)}
                        title="Tasodifiy tartib"
                      >
                        <ArrowUpDown size={15} />
                      </button>
                      <button
                        type="button"
                        className={`ios-top-audio-btn ${audioRepeat ? 'accent' : ''}`}
                        onClick={() => setAudioRepeat(v => !v)}
                        title="Takrorlash"
                      >
                        <Repeat size={15} />
                      </button>
                      <button
                        type="button"
                        className={`ios-top-audio-speed ${audioSpeed !== 1 ? 'active' : ''}`}
                        onClick={handleCycleAudioSpeed}
                        title="Ijro tezligi"
                      >
                        {audioSpeed}X
                      </button>
                      <button
                        type="button"
                        className="ios-top-audio-btn"
                        onClick={handleCloseAudioBar}
                        title="Yopish"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div
                      className="ios-top-audio-progress-track"
                      onClick={(e) => {
                        if (!audioDuration) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                        handleSeekAudioTrack(ratio * audioDuration);
                      }}
                    >
                      <div
                        className="ios-top-audio-progress-fill"
                        style={{ width: `${audioDuration > 0 ? Math.min(100, (audioCurrentTime / audioDuration) * 100) : 0}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* PINNED MESSAGE BANNER */}
                {(() => {
                  const pinnedList = messages.filter(m => m.isPinned);
                  const latestPinned = pinnedList[pinnedList.length - 1];
                  if (!latestPinned) return null;
                  return (
                    <div
                      className="ios-pinned-bar"
                      onClick={() => scrollToMessageId(latestPinned.id)}
                      title="Qadalgan xabarga o'tish"
                    >
                      <div className="ios-pinned-accent" />
                      <Pin size={15} className="ios-pinned-icon" />
                      <div className="ios-pinned-info">
                        <span className="ios-pinned-title">
                          Qadalgan xabar • {latestPinned.senderName || 'Xodim'}
                        </span>
                        <span className="ios-pinned-preview">{getMessageSummary(latestPinned)}</span>
                      </div>
                      <button
                        type="button"
                        className="ios-pinned-unpin-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePin(latestPinned);
                        }}
                        title="Qadashdan olish"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })()}

                {/* SELECTION BAR */}
                {isSelectionMode && (
                  <div className="ios-selection-bar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span className="ios-selection-count-label">
                        {totalSelectedCount > 0 ? `${totalSelectedCount} ta tanlandi` : "O'chirmoqchi yoki ulashmoqchi bo'lgan elementlarni tanlang"}
                      </span>
                      <button
                        type="button"
                        className="ios-selection-all-btn"
                        onClick={handleSelectAll}
                      >
                        {totalSelectableCount > 0 && totalSelectedCount === totalSelectableCount ? 'Barchasini bekor qilish' : 'Barchasini tanlash'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        disabled={totalSelectedCount === 0}
                        className="ios-selection-forward-btn"
                        onClick={openForwardFromSelection}
                      >
                        <CornerUpRight size={14} />
                        <span>Ulashish ({totalSelectedCount})</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedCount === 0}
                        onClick={() => setShowDeleteConfirmModal(true)}
                        style={{
                          background: totalSelectedCount > 0 ? '#ef4444' : '#fca5a5',
                          color: '#ffffff',
                          border: 'none',
                          padding: '6px 14px',
                          borderRadius: '999px',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: totalSelectedCount > 0 ? 'pointer' : 'not-allowed',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <Trash2 size={14} />
                        <span>O'chirish ({totalSelectedCount})</span>
                      </button>

                      <button
                        type="button"
                        className="ios-selection-exit-btn"
                        onClick={() => {
                          setIsSelectionMode(false);
                          clearAllSelections();
                        }}
                      >
                        Chiqish
                      </button>
                    </div>
                  </div>
                )}

                {/* iMESSAGE MESSAGES SCROLL AREA */}
                <div
                  ref={messagesScrollRef}
                  onScroll={handleMessagesScroll}
                  className="ios-messages-scroll has-wallpaper"
                  style={iosPatternStyle}
                >
                  {messages.length === 0 ? (
                    <div style={{ margin: 'auto', textAlign: 'center', color: '#8e8e93', fontSize: '14px', paddingTop: '40px' }}>
                      <MessageCircle size={44} color="#cbd5e1" style={{ marginBottom: '10px' }} />
                      <p style={{ margin: 0, fontWeight: 500 }}>
                        {selectedUser.id === 'general'
                          ? "Umumiy guruhda hali xabarlar yo'q."
                          : `Siz va ${selectedUser.name} o'rtasida hali xabarlar yo'q.`}
                      </p>
                      <p style={{ fontSize: '12.5px', marginTop: '4px' }}>Birinchi xabaringizni yozing!</p>
                    </div>
                  ) : (
                    messages.map((m, i) => {
                      const checkIsMine = (msg: InternalMessage) => Boolean(
                        msg.senderId === currentUser?.id ||
                        (currentUser?.name && msg.senderName && msg.senderName.toLowerCase() === currentUser.name.toLowerCase())
                      );
                      const sameSender = (a?: InternalMessage, b?: InternalMessage) => {
                        if (!a || !b) return false;
                        const aMine = checkIsMine(a);
                        const bMine = checkIsMine(b);
                        if (aMine !== bMine) return false;
                        if (aMine && bMine) return true;
                        if (a.senderId && b.senderId) return a.senderId === b.senderId;
                        return (a.senderName || '').toLowerCase() === (b.senderName || '').toLowerCase();
                      };

                      const isMine = checkIsMine(m);
                      const prevMsg = i > 0 ? messages[i - 1] : undefined;
                      const nextMsg = i < messages.length - 1 ? messages[i + 1] : undefined;
                      const prevSame = sameSender(prevMsg, m);
                      const nextSame = sameSender(m, nextMsg);
                      const isFirstInStreak = !prevSame;
                      const isLastInStreak = !nextSame;

                      const rowAlbumItems = parseAlbumItems(m);
                      const albumPickedIndices = selectedAlbumItems[m.id] || [];
                      const isRowAlbum = Boolean(rowAlbumItems && rowAlbumItems.length > 0);
                      const isSelected = isRowAlbum
                        ? Boolean(rowAlbumItems && albumPickedIndices.length === rowAlbumItems.length)
                        : selectedMessageIds.includes(m.id);
                      const hasPartialSelection = isRowAlbum && albumPickedIndices.length > 0 && !isSelected;
                      const imgUrl = m.mediaUrl || (m as any).media_url;
                      const mType = (m.mediaType || (m as any).media_type || '').toLowerCase();
                      const isImg = mType === 'image' || mType === 'gif' ||
                        (typeof imgUrl === 'string' && (imgUrl.startsWith('data:image') || /\.(jpeg|jpg|gif|png|webp|svg|bmp)($|\?)/i.test(imgUrl)));
                      const isVideo = mType === 'video' ||
                        (typeof imgUrl === 'string' && (imgUrl.startsWith('data:video') || /\.(mp4|mov|mkv|avi|m4v)($|\?)/i.test(imgUrl)));
                      const isAudio = mType === 'audio' ||
                        (typeof imgUrl === 'string' && !isVideo && (imgUrl.startsWith('data:audio') || /\.(webm|mp3|wav|ogg|m4a|aac|flac)($|\?)/i.test(imgUrl)));

                      const isGroupIncoming = selectedUser.id === 'general' && !isMine;
                      const senderStaff = isGroupIncoming
                        ? users.find(u => u.id === m.senderId || (u.name && m.senderName && u.name.toLowerCase() === m.senderName.toLowerCase()))
                        : undefined;
                      const senderDisplayName = m.senderName || senderStaff?.name || 'Xodim';
                      const senderColor = getSenderColor(senderDisplayName);

                      const dayKey = getLocalDayKey(m.createdAt);
                      const prevDayKey = prevMsg ? getLocalDayKey(prevMsg.createdAt) : null;
                      const showDateDivider = dayKey !== prevDayKey;
                      const dateDividerLabel = formatTelegramDateLabel(m.createdAt);

                      return (
                        <React.Fragment key={m.id || i}>
                          {showDateDivider && (
                            <div className="ios-date-chip"><span>{dateDividerLabel}</span></div>
                          )}
                          <div
                            id={`ios-msg-${m.id}`}
                            className={`ios-msg-row ${isMine ? 'is-me' : 'is-other'} ${prevSame && !showDateDivider ? 'streak-prev' : ''} ${isSelected ? 'is-selected-row' : ''} ${highlightedMsgId === m.id ? 'is-highlighted-row' : ''}`}
                          onClick={() => {
                            if (isSelectionMode && !isRowAlbum) toggleSelectMessage(m.id);
                          }}
                          style={{ cursor: isSelectionMode && !isRowAlbum ? 'pointer' : 'default' }}
                        >
                          {isSelectionMode && (
                            <div
                              className={`ios-row-select-circle ${isSelected ? 'checked' : hasPartialSelection ? 'partial' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSelectMessage(m.id);
                              }}
                              title={isRowAlbum ? "Butun albomni tanlash" : "Tanlash"}
                            >
                              {isSelected && <Check size={13} strokeWidth={3} />}
                              {hasPartialSelection && <span className="ios-partial-dot" />}
                            </div>
                          )}

                          {/* LEFT-SIDE GROUP AVATAR (only on last message of consecutive streak) */}
                          {isGroupIncoming && (
                            <div
                              className={`ios-group-avatar-slot ${isLastInStreak ? 'is-clickable-sender' : ''}`}
                              onClick={(e) => {
                                if (!isLastInStreak || isSelectionMode) return;
                                e.stopPropagation();
                                openSenderDirectChat(m, senderStaff, senderDisplayName);
                              }}
                              title={isLastInStreak ? `${senderDisplayName} — shaxsiy chatga o'tish` : undefined}
                            >
                              {isLastInStreak ? (
                                senderStaff?.avatar ? (
                                  <img src={senderStaff.avatar} alt={senderDisplayName} className="ios-group-avatar-img" />
                                ) : (
                                  <div className="ios-group-avatar-fallback">
                                    {getInitials(senderDisplayName)}
                                  </div>
                                )
                              ) : null}
                            </div>
                          )}

                          <div className="ios-msg-group-col">
                            {(() => {
                              const albumItems = parseAlbumItems(m);
                              const isAlbum = Boolean(albumItems && albumItems.length > 0);
                              const isPurePhoto = Boolean(!isAlbum && imgUrl && isImg && !isVideo && !isAudio && !m.text);
                              const isPureVideo = Boolean(!isAlbum && imgUrl && isVideo && !m.text);
                              const isFile = Boolean(!isAlbum && imgUrl && !isImg && !isVideo && !isAudio);
                              const timeLabel = formatMessageClock(m.createdAt);

                              if (isAlbum && albumItems) {
                                const count = albumItems.length;
                                const layoutClass = count === 2 ? 'album-2' : count === 3 ? 'album-3' : count === 4 ? 'album-4' : 'album-many';

                                const renderAlbumGrid = () => (
                                  <div className={`ios-telegram-album ${layoutClass}`}>
                                    {albumItems.map((item, idx) => {
                                      const isTileSelected = albumPickedIndices.includes(idx);
                                      return (
                                        <div
                                          key={idx}
                                          className={`ios-album-tile tile-${idx} ${isSelectionMode ? 'is-selectable' : ''} ${isTileSelected ? 'is-tile-selected' : ''}`}
                                          style={getTelegramGridSpan(idx, count)}
                                          onContextMenu={(e) => openContextMenu(e, m, isMine, idx)}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (isSelectionMode) {
                                              toggleSelectAlbumTile(m.id, idx);
                                              return;
                                            }
                                            openMediaInGallery(m.id, idx, item.url, item.type);
                                          }}
                                          title={isSelectionMode ? 'Tanlash / Bekor qilish' : 'Kattalashtirish'}
                                        >
                                          {item.type === 'video' ? (
                                            <ChatVideoTile
                                              src={item.url}
                                              className="ios-album-media"
                                              disabled={isSelectionMode}
                                              onOpen={() => openMediaInGallery(m.id, idx, item.url, 'video')}
                                            />
                                          ) : (
                                            <img src={item.url} alt={item.name || `Rasm ${idx + 1}`} className="ios-album-media" />
                                          )}

                                          {isSelectionMode && (
                                            <span className={`ios-album-select-badge ${isTileSelected ? 'checked' : ''}`}>
                                              {isTileSelected && <Check size={13} strokeWidth={3} />}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                );

                                const hasTopMeta = Boolean(m.forwardedFrom || m.replyToId);

                                if (!m.text && !hasTopMeta) {
                                  return (
                                    <div
                                      className={`ios-bubble media-only ios-album-only-bubble ${isMine ? 'me' : 'other'}`}
                                      onContextMenu={(e) => openContextMenu(e, m, isMine)}
                                    >
                                      <div className="ios-album-frame">
                                        {isGroupIncoming && isFirstInStreak && (
                                          <div
                                            className="ios-album-sender-pill is-clickable-sender"
                                            style={{ color: senderColor }}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openSenderDirectChat(m, senderStaff, senderDisplayName);
                                            }}
                                            title={`${senderDisplayName} — shaxsiy chatga o'tish`}
                                          >
                                            {senderDisplayName}
                                          </div>
                                        )}
                                        {renderAlbumGrid()}
                                        <div className="ios-media-overlay-meta">
                                          {m.isPinned && <Pin size={10} />}
                                          <span>{timeLabel}</span>
                                          {isMine && (
                                            m.isRead ? (
                                              <CheckCheck size={13} strokeWidth={2.3} color="#86efac" />
                                            ) : (
                                              <Check size={12} strokeWidth={2.3} color="rgba(255, 255, 255, 0.9)" />
                                            )
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    className={`ios-bubble ios-album-caption-bubble is-compact-media ${isMine ? 'me' : 'other'} ${isLastInStreak ? 'has-tail' : ''}`}
                                    onContextMenu={(e) => openContextMenu(e, m, isMine)}
                                  >
                                    {isGroupIncoming && isFirstInStreak && (
                                      <div
                                        className="ios-bubble-sender-name is-clickable-sender ios-compact-head-pad"
                                        style={{ color: senderColor }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openSenderDirectChat(m, senderStaff, senderDisplayName);
                                        }}
                                        title={`${senderDisplayName} — shaxsiy chatga o'tish`}
                                      >
                                        {senderDisplayName}
                                      </div>
                                    )}
                                    {m.forwardedFrom && (
                                      <div className="ios-forwarded-tag ios-compact-head-pad">
                                        <CornerUpRight size={11} />
                                        <span>Uzatilgan • {m.forwardedFrom}</span>
                                      </div>
                                    )}
                                    {m.replyToId && (
                                      <div
                                        className="ios-reply-quote ios-compact-quote-pad"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          scrollToMessageId(m.replyToId!);
                                        }}
                                      >
                                        <span className="ios-reply-quote-sender">{m.replyToSender || 'Xodim'}</span>
                                        <span className="ios-reply-quote-text">{m.replyToText || 'Xabar'}</span>
                                      </div>
                                    )}
                                    <div className="ios-bubble-caption-album" style={{ position: 'relative', marginBottom: m.text ? '4px' : 0 }}>
                                      {renderAlbumGrid()}
                                      {!m.text && (
                                        <div className="ios-media-overlay-meta">
                                          {m.isPinned && <Pin size={10} />}
                                          <span>{timeLabel}</span>
                                          {isMine && (
                                            m.isRead ? (
                                              <CheckCheck size={13} strokeWidth={2.3} color="#86efac" />
                                            ) : (
                                              <Check size={12} strokeWidth={2.3} color="rgba(255, 255, 255, 0.9)" />
                                            )
                                          )}
                                        </div>
                                      )}
                                    </div>
                                    {m.text && (
                                      <div className="ios-compact-foot-pad">
                                        <p className="ios-bubble-text">{m.text}</p>
                                        <div className="ios-bubble-meta">
                                          {m.isPinned && <Pin size={10} />}
                                          {m.isEdited && <span className="ios-edited-tag">tahrirlandi</span>}
                                          <span>{timeLabel}</span>
                                          {isMine && (
                                            m.isRead ? (
                                              <CheckCheck size={14} strokeWidth={2.2} className="ios-msg-check is-read" />
                                            ) : (
                                              <Check size={13} strokeWidth={2.2} className="ios-msg-check is-sent" />
                                            )
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              if (isPurePhoto && !m.forwardedFrom && !m.replyToId) {
                                return (
                                  <div
                                    className={`ios-bubble media-only ${isMine ? 'me' : 'other'}`}
                                    onContextMenu={(e) => openContextMenu(e, m, isMine)}
                                  >
                                    <div
                                      className="ios-photo-frame"
                                      onClick={(e) => {
                                        if (isSelectionMode) return;
                                        e.stopPropagation();
                                        openMediaInGallery(m.id, null, imgUrl!, 'image');
                                      }}
                                      title="Kattalashtirish"
                                    >
                                      <img src={imgUrl} alt="Rasm" className="ios-photo-img" />
                                      <div className="ios-media-overlay-meta">
                                        {isGroupIncoming && isFirstInStreak && (
                                          <span
                                            className="is-clickable-sender"
                                            style={{ fontWeight: 600, marginRight: '4px', color: '#86efac' }}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openSenderDirectChat(m, senderStaff, senderDisplayName);
                                            }}
                                            title={`${senderDisplayName} — shaxsiy chatga o'tish`}
                                          >
                                            {senderDisplayName} •
                                          </span>
                                        )}
                                        {m.isPinned && <Pin size={10} />}
                                        <span>{timeLabel}</span>
                                        {isMine && (
                                          m.isRead ? (
                                            <CheckCheck size={13} strokeWidth={2.3} color="#86efac" />
                                          ) : (
                                            <Check size={12} strokeWidth={2.3} color="rgba(255, 255, 255, 0.9)" />
                                          )
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              }

                              if (isPureVideo && !m.forwardedFrom && !m.replyToId) {
                                return (
                                  <div
                                    className={`ios-bubble media-only ${isMine ? 'me' : 'other'}`}
                                    onContextMenu={(e) => openContextMenu(e, m, isMine)}
                                  >
                                    <div className="ios-video-frame">
                                      <ChatVideoTile
                                        src={imgUrl!}
                                        className="ios-video-player"
                                        disabled={isSelectionMode}
                                        onOpen={() => openMediaInGallery(m.id, null, imgUrl!, 'video')}
                                      />
                                      <div className="ios-media-overlay-meta">
                                        {isGroupIncoming && isFirstInStreak && (
                                          <span
                                            className="is-clickable-sender"
                                            style={{ fontWeight: 600, marginRight: '4px', color: '#86efac' }}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openSenderDirectChat(m, senderStaff, senderDisplayName);
                                            }}
                                            title={`${senderDisplayName} — shaxsiy chatga o'tish`}
                                          >
                                            {senderDisplayName} •
                                          </span>
                                        )}
                                        {m.isPinned && <Pin size={10} />}
                                        <span>{timeLabel}</span>
                                        {isMine && (
                                          m.isRead ? (
                                            <CheckCheck size={13} strokeWidth={2.3} color="#86efac" />
                                          ) : (
                                            <Check size={12} strokeWidth={2.3} color="rgba(255, 255, 255, 0.9)" />
                                          )
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              }

                              const hasVisualMedia = Boolean(!isAudio && !isFile && imgUrl && (isImg || isVideo));
                              return (
                                <div
                                  className={`ios-bubble ${hasVisualMedia ? 'is-compact-media' : ''} ${isMine ? 'me' : 'other'} ${isLastInStreak ? 'has-tail' : ''}`}
                                  style={{ maxWidth: isAudio ? '330px' : undefined }}
                                  onContextMenu={(e) => openContextMenu(e, m, isMine)}
                                >
                                  {isGroupIncoming && isFirstInStreak && (
                                    <div
                                      className={`ios-bubble-sender-name is-clickable-sender ${hasVisualMedia ? 'ios-compact-head-pad' : ''}`}
                                      style={{ color: senderColor }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openSenderDirectChat(m, senderStaff, senderDisplayName);
                                      }}
                                      title={`${senderDisplayName} — shaxsiy chatga o'tish`}
                                    >
                                      {senderDisplayName}
                                    </div>
                                  )}

                                  {m.forwardedFrom && (
                                    <div className={`ios-forwarded-tag ${hasVisualMedia ? 'ios-compact-head-pad' : ''}`}>
                                      <CornerUpRight size={11} />
                                      <span>Uzatilgan • {m.forwardedFrom}</span>
                                    </div>
                                  )}

                                  {m.replyToId && (
                                    <div
                                      className={`ios-reply-quote ${hasVisualMedia ? 'ios-compact-quote-pad' : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        scrollToMessageId(m.replyToId!);
                                      }}
                                    >
                                      <span className="ios-reply-quote-sender">{m.replyToSender || 'Xodim'}</span>
                                      <span className="ios-reply-quote-text">{m.replyToText || 'Xabar'}</span>
                                    </div>
                                  )}

                                  {imgUrl && isImg && !isVideo && !isAudio && (
                                    <div
                                      className="ios-bubble-caption-photo"
                                      style={{ position: 'relative', marginBottom: m.text ? '4px' : 0 }}
                                      onClick={(e) => {
                                        if (isSelectionMode) return;
                                        e.stopPropagation();
                                        openMediaInGallery(m.id, null, imgUrl, 'image');
                                      }}
                                      title="Kattalashtirish"
                                    >
                                      <img src={imgUrl} alt="Rasm" />
                                      {!m.text && (
                                        <div className="ios-media-overlay-meta">
                                          {m.isPinned && <Pin size={10} />}
                                          <span>{timeLabel}</span>
                                          {isMine && (
                                            m.isRead ? (
                                              <CheckCheck size={13} strokeWidth={2.3} color="#86efac" />
                                            ) : (
                                              <Check size={12} strokeWidth={2.3} color="rgba(255, 255, 255, 0.9)" />
                                            )
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {imgUrl && isVideo && (
                                    <div className="ios-bubble-caption-video" style={{ position: 'relative', marginBottom: m.text ? '4px' : 0 }}>
                                      <ChatVideoTile
                                        src={imgUrl}
                                        className="ios-video-player"
                                        disabled={isSelectionMode}
                                        onOpen={() => openMediaInGallery(m.id, null, imgUrl, 'video')}
                                      />
                                      {!m.text && (
                                        <div className="ios-media-overlay-meta">
                                          {m.isPinned && <Pin size={10} />}
                                          <span>{timeLabel}</span>
                                          {isMine && (
                                            m.isRead ? (
                                              <CheckCheck size={13} strokeWidth={2.3} color="#86efac" />
                                            ) : (
                                              <Check size={12} strokeWidth={2.3} color="rgba(255, 255, 255, 0.9)" />
                                            )
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {isFile && imgUrl && (
                                    <a
                                      href={imgUrl}
                                      download={m.text || 'hujjat'}
                                      className="ios-file-card"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="ios-file-icon-box">
                                        <FileText size={18} strokeWidth={2} />
                                      </div>
                                      <div className="ios-file-info">
                                        <span className="ios-file-name">{m.text || 'Biriktirilgan fayl'}</span>
                                        <span className="ios-file-sub">Yuklab olish</span>
                                      </div>
                                      <Download size={15} />
                                    </a>
                                  )}

                                  {m.text && !isAudio && !isFile && (
                                    <p className={`ios-bubble-text ${hasVisualMedia ? 'ios-compact-foot-text' : ''}`}>{m.text}</p>
                                  )}

                                  {isAudio && imgUrl && (
                                    <VoiceMessagePlayer
                                      msgId={m.id}
                                      audioUrl={imgUrl}
                                      title={m.text && m.text !== 'Ovozli xabar' && !/^\d+:\d+$/.test(m.text) ? m.text : undefined}
                                      durationText={m.text && /^\d+:\d+$/.test(m.text) ? m.text : undefined}
                                      senderName={senderDisplayName}
                                      isMine={isMine}
                                      isActiveTrack={activeAudio?.msgId === m.id}
                                      globalIsPlaying={audioPlaying}
                                      globalCurrentTime={audioCurrentTime}
                                      globalDuration={audioDuration}
                                      onToggleTrack={handleToggleAudioTrack}
                                      onSeekTrack={handleSeekAudioTrack}
                                    />
                                  )}

                                  {(!hasVisualMedia || Boolean(m.text)) && (
                                    <div className={`ios-bubble-meta ${hasVisualMedia ? 'ios-compact-foot-meta' : ''}`}>
                                      {m.isPinned && <Pin size={10} />}
                                      {m.isEdited && <span className="ios-edited-tag">tahrirlandi</span>}
                                      <span>{timeLabel}</span>
                                      {isMine && (
                                        m.isRead ? (
                                          <CheckCheck size={14} strokeWidth={2.2} className="ios-msg-check is-read" />
                                        ) : (
                                          <Check size={13} strokeWidth={2.2} className="ios-msg-check is-sent" />
                                        )
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                        </React.Fragment>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* iMESSAGE / TELEGRAM COMPOSER BAR */}
                <div className="ios-composer-wrapper" onClick={(e) => e.stopPropagation()}>
                  {/* RIGHT-ANCHORED TELEGRAM EMOJI & GIF PICKER */}
                  {showEmojiPicker && (
                    <div className="tg-emoji-popover" onClick={(e) => e.stopPropagation()}>
                      <div className="tg-emoji-header">
                        <div className="tg-emoji-mode-tabs">
                          <button
                            type="button"
                            className={`tg-emoji-mode-btn ${emojiPickerTab === 'emoji' ? 'active' : ''}`}
                            onClick={() => setEmojiPickerTab('emoji')}
                          >
                            <Smile size={15} strokeWidth={2} />
                            <span>Emoji</span>
                          </button>
                          <button
                            type="button"
                            className={`tg-emoji-mode-btn ${emojiPickerTab === 'gif' ? 'active' : ''}`}
                            onClick={() => setEmojiPickerTab('gif')}
                          >
                            <span className="tg-emoji-gif-chip">GIF</span>
                            <span>GIFlar</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          className="tg-emoji-close-btn"
                          onClick={() => setShowEmojiPicker(false)}
                          title="Yopish"
                        >
                          <X size={15} />
                        </button>
                      </div>

                      <div className="tg-emoji-search-wrap">
                        <Search size={14} color="#8e8e93" />
                        <input
                          type="text"
                          placeholder={emojiPickerTab === 'emoji' ? 'Emoji qidirish...' : 'GIF qidirish...'}
                          value={emojiSearch}
                          onChange={(e) => setEmojiSearch(e.target.value)}
                        />
                        {emojiSearch && (
                          <button
                            type="button"
                            className="tg-emoji-search-clear"
                            onClick={() => setEmojiSearch('')}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      {emojiPickerTab === 'emoji' ? (
                        <>
                          {!emojiSearch.trim() && (
                            <div className="tg-emoji-cat-bar">
                              <button
                                type="button"
                                className="tg-emoji-cat-btn"
                                title="So'nggi ishlatilgan"
                                onClick={() => emojiGridScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                              >
                                🕒
                              </button>
                              {TELEGRAM_EMOJI_CATEGORIES.map(cat => (
                                <button
                                  key={cat.id}
                                  type="button"
                                  className="tg-emoji-cat-btn"
                                  title={cat.label}
                                  onClick={() => {
                                    const el = document.getElementById(`tg-emoji-cat-${cat.id}`);
                                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }}
                                >
                                  {cat.icon}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="tg-emoji-scroll" ref={emojiGridScrollRef}>
                            {emojiSearch.trim() ? (() => {
                              const q = emojiSearch.toLowerCase();
                              const matched = TELEGRAM_EMOJI_CATEGORIES.flatMap(c => c.emojis).filter(e =>
                                e.keywords.toLowerCase().includes(q) || e.char.includes(q)
                              );
                              if (matched.length === 0) {
                                return <div className="tg-emoji-empty">Hech narsa topilmadi</div>;
                              }
                              return (
                                <div className="tg-emoji-grid">
                                  {matched.map((em, idx) => (
                                    <button
                                      key={`${em.char}-${idx}`}
                                      type="button"
                                      className="tg-emoji-cell"
                                      onClick={() => {
                                        setInputMessage(prev => prev + em.char);
                                        setRecentEmojis(saveRecentEmoji(em.char));
                                        composerInputRef.current?.focus();
                                      }}
                                    >
                                      {em.char}
                                    </button>
                                  ))}
                                </div>
                              );
                            })() : (
                              <>
                                <div className="tg-emoji-section-title">So'nggi ishlatilgan</div>
                                <div className="tg-emoji-grid">
                                  {recentEmojis.map((char, idx) => (
                                    <button
                                      key={`rec-${char}-${idx}`}
                                      type="button"
                                      className="tg-emoji-cell"
                                      onClick={() => {
                                        setInputMessage(prev => prev + char);
                                        setRecentEmojis(saveRecentEmoji(char));
                                        composerInputRef.current?.focus();
                                      }}
                                    >
                                      {char}
                                    </button>
                                  ))}
                                </div>

                                {TELEGRAM_EMOJI_CATEGORIES.map(cat => (
                                  <div key={cat.id} id={`tg-emoji-cat-${cat.id}`}>
                                    <div className="tg-emoji-section-title">{cat.label}</div>
                                    <div className="tg-emoji-grid">
                                      {cat.emojis.map((em, idx) => (
                                        <button
                                          key={`${cat.id}-${em.char}-${idx}`}
                                          type="button"
                                          className="tg-emoji-cell"
                                          onClick={() => {
                                            setInputMessage(prev => prev + em.char);
                                            setRecentEmojis(saveRecentEmoji(em.char));
                                            composerInputRef.current?.focus();
                                          }}
                                        >
                                          {em.char}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="tg-emoji-scroll">
                          <div className="tg-gif-upload-row">
                            <input
                              ref={gifInputRef}
                              type="file"
                              accept="image/gif"
                              style={{ display: 'none' }}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const uploaded = await api.uploadMedia(file);
                                  const urlToSend = uploaded?.url || (await readFileAsDataUrl(file));
                                  if (urlToSend) {
                                    setShowEmojiPicker(false);
                                    await handleSendMessage(urlToSend, 'gif', '');
                                  }
                                } catch {
                                  const dataUrl = await readFileAsDataUrl(file);
                                  if (dataUrl) {
                                    setShowEmojiPicker(false);
                                    await handleSendMessage(dataUrl, 'gif', '');
                                  }
                                }
                                if (gifInputRef.current) gifInputRef.current.value = '';
                              }}
                            />
                            <button
                              type="button"
                              className="tg-gif-upload-btn"
                              onClick={() => gifInputRef.current?.click()}
                            >
                              <Plus size={14} strokeWidth={2.3} />
                              <span>Qurilmadan GIF yuborish</span>
                            </button>
                          </div>

                          {sharedStats.gifs.length > 0 && !emojiSearch.trim() && (
                            <>
                              <div className="tg-emoji-section-title">Suhbatdagi GIFlar</div>
                              <div className="tg-gif-grid">
                                {sharedStats.gifs.slice(0, 9).map((g, idx) => (
                                  <button
                                    key={`chat-gif-${g.msgId}-${idx}`}
                                    type="button"
                                    className="tg-gif-tile"
                                    onClick={async () => {
                                      setShowEmojiPicker(false);
                                      await handleSendMessage(g.url, 'gif', '');
                                    }}
                                    title={g.name || 'GIF yuborish'}
                                  >
                                    <img src={g.url} alt={g.name || 'GIF'} />
                                    <span className="tg-gif-corner-badge">GIF</span>
                                  </button>
                                ))}
                              </div>
                            </>
                          )}

                          <div className="tg-emoji-section-title">Telegram reaksiyalar (GIF)</div>
                          {(() => {
                            const q = emojiSearch.trim().toLowerCase();
                            const filteredGifs = q
                              ? TELEGRAM_GIF_PACK.filter(g => g.title.toLowerCase().includes(q) || g.keywords.includes(q))
                              : TELEGRAM_GIF_PACK;
                            if (filteredGifs.length === 0) {
                              return <div className="tg-emoji-empty">Mos GIF topilmadi</div>;
                            }
                            return (
                              <div className="tg-gif-grid">
                                {filteredGifs.map(g => (
                                  <button
                                    key={g.id}
                                    type="button"
                                    className="tg-gif-tile"
                                    onClick={async () => {
                                      setShowEmojiPicker(false);
                                      await handleSendMessage(g.url, 'gif', '');
                                    }}
                                    title={`${g.title} — yuborish`}
                                  >
                                    <img src={g.url} alt={g.title} />
                                    <span className="tg-gif-corner-badge">GIF</span>
                                  </button>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  )}

                  {showPlusMenu && (
                    <div className="ios-plus-popover">
                      <button
                        type="button"
                        className="ios-plus-menu-item"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <span className="ios-plus-menu-icon">
                          <ImageIcon size={17} strokeWidth={2} />
                        </span>
                        <span>Rasm, Video va MP3</span>
                      </button>
                      <button
                        type="button"
                        className="ios-plus-menu-item"
                        onClick={() => docInputRef.current?.click()}
                      >
                        <span className="ios-plus-menu-icon">
                          <FileText size={17} strokeWidth={2} />
                        </span>
                        <span>Hujjat / Barcha fayllar</span>
                      </button>
                      <button
                        type="button"
                        className="ios-plus-menu-item"
                        onClick={() => {
                          setShowPlusMenu(false);
                          setEmojiPickerTab('emoji');
                          setShowEmojiPicker(true);
                        }}
                      >
                        <span className="ios-plus-menu-icon">
                          <Smile size={17} strokeWidth={2} />
                        </span>
                        <span>Emoji va GIF</span>
                      </button>
                    </div>
                  )}

                  {isRecording ? (
                    <div className="ios-rec-bar">
                      <div className="ios-rec-left">
                        <span className="ios-rec-dot" />
                        <Mic size={16} strokeWidth={2.1} />
                        <span className="ios-rec-timer">{formatTimer(recordingTimer)}</span>

                        <div className="ios-rec-live-wave">
                          {[0.35, 0.7, 1.15, 0.6, 1.3, 1.55, 0.85, 1.4, 0.65, 1.2, 1.5, 0.8, 1.1, 0.5, 0.95, 0.45].map((factor, idx) => (
                            <div
                              key={idx}
                              className="ios-rec-live-stick"
                              style={{
                                height: `${Math.min(18, Math.max(3, Math.round(liveRecordVolume * 0.18 * factor)))}px`,
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="ios-rec-actions">
                        <button type="button" className="ios-rec-cancel-btn" onClick={cancelRecording}>
                          Bekor qilish
                        </button>
                        <button
                          type="button"
                          className="ios-rec-stop-btn"
                          onClick={stopRecordingToPreview}
                          title="To'xtatib eshitib ko'rish"
                        >
                          <Square size={12} fill="currentColor" />
                          <span>To'xtatish</span>
                        </button>
                        <button
                          type="button"
                          className="ios-rec-send-btn"
                          onClick={stopRecordingAndSend}
                          title="Darhol yuborish"
                        >
                          <ArrowUp size={16} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  ) : recordedVoice ? (
                    <div className="ios-rec-preview-row">
                      <audio
                        ref={previewAudioRef}
                        src={recordedVoice.base64}
                        preload="auto"
                        playsInline
                        style={{ display: 'none' }}
                        onTimeUpdate={() => {
                          const el = previewAudioRef.current;
                          if (!el) return;
                          const endSec = trimRange[1] * recordedVoice.duration;
                          if (el.currentTime >= endSec) {
                            el.pause();
                            el.currentTime = trimRange[0] * recordedVoice.duration;
                            setIsPreviewPlaying(false);
                            setPreviewTime(trimRange[0] * recordedVoice.duration);
                          } else {
                            setPreviewTime(el.currentTime);
                          }
                        }}
                        onEnded={() => {
                          setIsPreviewPlaying(false);
                          setPreviewTime(trimRange[0] * recordedVoice.duration);
                        }}
                      />

                      <button
                        type="button"
                        className="ios-rec-discard-btn"
                        onClick={discardRecordedVoice}
                        title="O'chirish"
                      >
                        <Trash2 size={17} strokeWidth={2} />
                      </button>

                      <div
                        ref={trimTrackRef}
                        className="ios-rec-trim-track"
                        onClick={(e) => {
                          if (!previewAudioRef.current || !recordedVoice) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                          const clamped = Math.min(trimRange[1], Math.max(trimRange[0], ratio));
                          const targetTime = clamped * recordedVoice.duration;
                          previewAudioRef.current.currentTime = targetTime;
                          setPreviewTime(targetTime);
                        }}
                      >
                        {/* Active trim highlight region */}
                        <div
                          className="ios-rec-trim-selection"
                          style={{
                            left: `${trimRange[0] * 100}%`,
                            right: `${(1 - trimRange[1]) * 100}%`,
                          }}
                        />

                        {/* Left Trim Handle */}
                        <div
                          className="ios-rec-trim-handle left"
                          style={{ left: `calc(${trimRange[0] * 100}% - 1px)` }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setTrimDragging('start');
                          }}
                          title="Boshlanishini kesish"
                        >
                          <span />
                        </div>

                        {/* Waveform Dots/Bars */}
                        <div className="ios-rec-preview-waves">
                          {recordedVoice.peaks.map((h, idx) => {
                            const barRatio = idx / Math.max(1, recordedVoice.peaks.length - 1);
                            const inRange = barRatio >= trimRange[0] && barRatio <= trimRange[1];
                            const curRatio = recordedVoice.duration > 0 ? previewTime / recordedVoice.duration : 0;
                            const isPlayed = inRange && barRatio <= curRatio;
                            return (
                              <div
                                key={idx}
                                className={`ios-rec-preview-stick ${inRange ? 'in-range' : ''} ${isPlayed ? 'played' : ''}`}
                                style={{ height: `${Math.max(16, Math.round(h * 0.72))}%` }}
                              />
                            );
                          })}
                        </div>

                        {/* Playhead indicator line */}
                        <div
                          className="ios-rec-playhead"
                          style={{
                            left: `${recordedVoice.duration > 0 ? Math.min(trimRange[1] * 100, Math.max(trimRange[0] * 100, (previewTime / recordedVoice.duration) * 100)) : trimRange[0] * 100}%`,
                          }}
                        />

                        {/* Floating Center Play/Pause + Timer Pill (matches Telegram) */}
                        <button
                          type="button"
                          className="ios-rec-center-play-pill"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePreviewVoicePlay();
                          }}
                          title={isPreviewPlaying ? "To'xtatish" : 'Eshitib ko‘rish'}
                        >
                          {isPreviewPlaying ? (
                            <Pause size={13} fill="currentColor" />
                          ) : (
                            <Play size={13} fill="currentColor" style={{ marginLeft: '1px' }} />
                          )}
                          <span>
                            {formatTimer(
                              isPreviewPlaying
                                ? Math.floor(previewTime)
                                : Math.max(1, Math.round(recordedVoice.duration * (trimRange[1] - trimRange[0])))
                            )}
                          </span>
                        </button>

                        {/* Right Trim Handle */}
                        <div
                          className="ios-rec-trim-handle right"
                          style={{ left: `calc(${trimRange[1] * 100}% - 13px)` }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setTrimDragging('end');
                          }}
                          title="Oxirini kesish"
                        >
                          <span />
                        </div>
                      </div>

                      <button
                        type="button"
                        className="ios-rec-send-btn"
                        onClick={sendRecordedVoice}
                        title="Ovozli xabarni yuborish"
                      >
                        <ArrowUp size={17} strokeWidth={2.5} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <input
                        type="file"
                        ref={fileInputRef}
                        style={{ display: 'none' }}
                        onChange={handleFileUpload}
                        accept="image/*,video/*,audio/*,.mp3,.wav,.m4a,.ogg,.mp4,.mov,.webm"
                        multiple
                      />
                      <input
                        type="file"
                        ref={docInputRef}
                        style={{ display: 'none' }}
                        onChange={handleFileUpload}
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.rar,image/*,video/*,audio/*,.mp3,.wav,.m4a,.ogg,.mp4,.mov,.webm"
                        multiple
                      />

                      <div className="ios-composer-row">
                        <button
                          type="button"
                          className={`ios-tool-circle ${showPlusMenu ? 'plus-open' : ''}`}
                          onClick={() => setShowPlusMenu(prev => !prev)}
                          title="Rasm, video, MP3 yoki fayl qo'shish"
                        >
                          <Plus size={19} strokeWidth={2.3} />
                        </button>

                        <div className={`ios-input-pill ${pendingAttachments.length > 0 || replyingTo || editingMessage ? 'has-attachment' : ''}`}>
                          {(replyingTo || editingMessage) && (
                            <div className="ios-composer-banner">
                              <div className="ios-composer-banner-bar" />
                              {editingMessage ? <Pencil size={15} className="ios-composer-banner-icon" /> : <CornerUpLeft size={15} className="ios-composer-banner-icon" />}
                              <div className="ios-composer-banner-info">
                                <span className="ios-composer-banner-title">
                                  {editingMessage
                                    ? 'Xabarni tahrirlash'
                                    : `Javob: ${replyingTo?.senderName || 'Xodim'}`}
                                </span>
                                <span className="ios-composer-banner-sub">
                                  {editingMessage
                                    ? editingMessage.text
                                    : getMessageSummary(replyingTo!)}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="ios-composer-banner-close"
                                onClick={() => {
                                  if (editingMessage) {
                                    setEditingMessage(null);
                                    setInputMessage('');
                                  } else {
                                    setReplyingTo(null);
                                  }
                                }}
                                title="Bekor qilish"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          )}
                          {pendingAttachments.length > 0 && (
                            <div className="ios-pending-strip">
                              {pendingAttachments.map((att) => (
                                att.type === 'image' ? (
                                  <div key={att.id} className="ios-pending-thumb-box">
                                    <img src={att.url} alt={att.name} className="ios-pending-thumb-img" />
                                    <button
                                      type="button"
                                      className="ios-pending-remove-btn"
                                      onClick={() => removePendingAttachment(att.id)}
                                      title="Olib tashlash"
                                    >
                                      <X size={12} strokeWidth={2.5} />
                                    </button>
                                  </div>
                                ) : att.type === 'video' ? (
                                  <div key={att.id} className="ios-pending-thumb-box ios-pending-video-box">
                                    <video src={att.url} muted playsInline className="ios-pending-thumb-img" />
                                    <span className="ios-pending-video-badge">
                                      <Film size={11} />
                                    </span>
                                    <button
                                      type="button"
                                      className="ios-pending-remove-btn"
                                      onClick={() => removePendingAttachment(att.id)}
                                      title="Olib tashlash"
                                    >
                                      <X size={12} strokeWidth={2.5} />
                                    </button>
                                  </div>
                                ) : (
                                  <div key={att.id} className="ios-pending-file-chip">
                                    {att.type === 'audio' ? <Music size={15} /> : <FileText size={15} />}
                                    <span>{att.name}</span>
                                    <button
                                      type="button"
                                      className="ios-pending-remove-btn"
                                      onClick={() => removePendingAttachment(att.id)}
                                      title="Olib tashlash"
                                    >
                                      <X size={12} strokeWidth={2.5} />
                                    </button>
                                  </div>
                                )
                              ))}
                              {pendingAttachments.length > 1 && (
                                <span className="ios-pending-count-pill">{pendingAttachments.length} ta fayl</span>
                              )}
                            </div>
                          )}

                          <div className="ios-pill-input-line">
                            <input
                              ref={composerInputRef}
                              type="text"
                              className="ios-pill-text-input"
                              placeholder={
                                editingMessage
                                  ? 'Tahrirlangan matn...'
                                  : replyingTo
                                  ? `${replyingTo.senderName || 'Xodim'} xabariga javob...`
                                  : pendingAttachments.length > 0
                                  ? "Izoh qo'shish (ixtiyoriy)..."
                                  : (selectedUser.id === 'general' ? "iMessage • Umumiy guruh..." : `iMessage • ${selectedUser.name}...`)
                              }
                              value={inputMessage}
                              onChange={(e) => setInputMessage(e.target.value)}
                              onPaste={handlePaste}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSendMessage();
                              }}
                            />

                            <button
                              type="button"
                              className={`ios-input-emoji-btn ${showEmojiPicker ? 'active' : ''}`}
                              onClick={() => {
                                setShowPlusMenu(false);
                                setShowEmojiPicker(prev => !prev);
                              }}
                              title="Emoji va GIFlar"
                            >
                              <Smile size={18} strokeWidth={2} />
                            </button>

                            {!inputMessage.trim() && pendingAttachments.length === 0 && (
                              <button
                                type="button"
                                onClick={startRecording}
                                title="Ovozli xabar yozish"
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '50%',
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#8e8e93',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  flexShrink: 0
                                }}
                              >
                                <Mic size={17} strokeWidth={2} />
                              </button>
                            )}

                            <button
                              type="button"
                              className="ios-send-arrow-btn"
                              onClick={() => handleSendMessage()}
                              disabled={isSendingMedia || (!inputMessage.trim() && pendingAttachments.length === 0)}
                              title="Yuborish"
                            >
                              <ArrowUp size={17} strokeWidth={2.6} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div style={{ margin: 'auto', textAlign: 'center', color: '#8e8e93', padding: '40px' }}>
                <MessageCircle size={48} color="#cbd5e1" style={{ marginBottom: '12px' }} />
                <h3>Suhbatni boshlash uchun foydalanuvchini tanlang</h3>
                <p style={{ fontSize: '13px', marginTop: '6px' }}>Tizimda ro'yxatdan o'tgan barcha xodimlar bilan yozishishingiz mumkin.</p>
              </div>
            )}
          </div>

          {!isMobileViewport && !isStandalone && (
            <>
              <div
                className="ios-window-resize-r"
                onMouseDown={handleWindowResizeDown('r')}
                onDoubleClick={() => setChatWindowSize(null)}
                title="Oynani eniga kichraytirish/kattalashtirish"
              />
              <div
                className="ios-window-resize-b"
                onMouseDown={handleWindowResizeDown('b')}
                onDoubleClick={() => setChatWindowSize(null)}
                title="Oynani bo'yiga kichraytirish/kattalashtirish"
              />
              <div
                className="ios-window-resize-br"
                onMouseDown={handleWindowResizeDown('br')}
                onDoubleClick={() => setChatWindowSize(null)}
                title="Butun chat oynasini burchakdan kichraytirish/kattalashtirish"
              />
            </>
          )}
        </div>

        {/* RIGHT COLUMN: iOS CONTACT / GROUP INFO SHEET */}
        {/* TELEGRAM-STYLE USER / GROUP PROFILE & SHARED MEDIA POPUP */}
        {selectedUser && showUserCard && (
          <div
            className="ios-tg-profile-overlay"
            onClick={() => setShowUserCard(false)}
          >
            <div
              className="ios-tg-profile-card"
              onClick={(e) => e.stopPropagation()}
            >
              {/* TOP PROFILE HEADER */}
              <div className="ios-tg-profile-header">
                <div className="ios-tg-profile-user">
                  <div className={`ios-tg-profile-avatar ${selectedUser.id === 'general' ? 'is-group' : ''}`}>
                    {selectedUser.id === 'general' ? (
                      <Users size={24} strokeWidth={2} />
                    ) : selectedUser.avatar ? (
                      <img src={selectedUser.avatar} alt={selectedUser.name} />
                    ) : (
                      getInitials(selectedUser.name)
                    )}
                  </div>
                  <div className="ios-tg-profile-titles">
                    <h4>{selectedUser.id === 'general' ? 'Umumiy guruh' : selectedUser.name}</h4>
                    <span className={selectedUser.id === 'general' || selectedUser.isOnline ? 'online' : ''}>
                      {selectedUser.id === 'general'
                        ? `${users.length + 1} nafar xodim • Umumiy kanal`
                        : (selectedUser.isOnline ? 'online' : 'oxirgi marta yaqinda')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="ios-tg-profile-close"
                  onClick={() => setShowUserCard(false)}
                  title="Yopish"
                >
                  <X size={19} />
                </button>
              </div>

              {profileActiveTab === null ? (
                <div className="ios-tg-profile-body">
                  {/* INFO BLOCK */}
                  <div className="ios-tg-profile-info-card">
                    <div
                      className="ios-tg-info-row"
                      onClick={() => {
                        const val = selectedUser.id === 'general'
                          ? `${users.length + 1} nafar xodim`
                          : (selectedUser.phone || '');
                        if (val) {
                          navigator.clipboard?.writeText(val).catch(() => {});
                          showToast('Nusxa olindi');
                        }
                      }}
                      title="Nusxa olish"
                    >
                      <div className="ios-tg-info-main">
                        <span className="ios-tg-info-val">
                          {selectedUser.id === 'general'
                            ? `${users.length + 1} nafar a'zo`
                            : (selectedUser.phone || 'Kiritilmagan')}
                        </span>
                        <span className="ios-tg-info-sub">
                          {selectedUser.id === 'general' ? "Guruh a'zolari" : 'Telefon raqam'}
                        </span>
                      </div>
                      <Copy size={15} className="ios-tg-row-muted-icon" />
                    </div>

                    <div className="ios-tg-info-row">
                      <div className="ios-tg-info-main">
                        <span className="ios-tg-info-val" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {selectedUser.id === 'general'
                            ? 'Barcha xodimlar uchun kanal'
                            : cleanText(selectedUser.roleTitle || selectedUser.role || 'Xodim')}
                        </span>
                        <span className="ios-tg-info-sub">
                          {selectedUser.id === 'general'
                            ? "Ta'rif"
                            : (selectedUser.email ? `Email: ${selectedUser.email}` : 'Lavozim / Rol')}
                        </span>
                      </div>
                      {selectedUser.id !== 'general' && getRoleIcon(selectedUser.role, 15)}
                    </div>
                  </div>

                  {/* SHARED MEDIA & COUNTS LIST (MATCHES TELEGRAM DESKTOP) */}
                  <div className="ios-tg-shared-list">
                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('photos')}
                    >
                      <ImageIcon size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                      <span className="ios-tg-shared-label">{sharedStats.photos.length} ta rasm</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('videos')}
                    >
                      <Film size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                      <span className="ios-tg-shared-label">{sharedStats.videos.length} ta video</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('files')}
                    >
                      <FileText size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                      <span className="ios-tg-shared-label">{sharedStats.files.length} ta fayl</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('links')}
                    >
                      <Link2 size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                      <span className="ios-tg-shared-label">{sharedStats.links.length} ta havola</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('voices')}
                    >
                      <Mic size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                      <span className="ios-tg-shared-label">{sharedStats.voices.length} ta ovozli xabar</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('music')}
                    >
                      <Music size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                      <span className="ios-tg-shared-label">{sharedStats.music.length} ta MP3 musiqa</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    <button
                      type="button"
                      className="ios-tg-shared-row"
                      onClick={() => setProfileActiveTab('gifs')}
                    >
                      <span className="ios-tg-gif-badge">GIF</span>
                      <span className="ios-tg-shared-label">{sharedStats.gifs.length} ta GIF</span>
                      <ChevronRight size={15} className="ios-tg-shared-chevron" />
                    </button>

                    {selectedUser.id !== 'general' && (
                      <button
                        type="button"
                        className="ios-tg-shared-row"
                        onClick={() => {
                          selectUserChat(GENERAL_CHAT_USER);
                          setShowUserCard(false);
                        }}
                      >
                        <Users size={18} strokeWidth={1.85} className="ios-tg-shared-icon" />
                        <span className="ios-tg-shared-label">1 ta umumiy guruh</span>
                        <ChevronRight size={15} className="ios-tg-shared-chevron" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="ios-tg-profile-detail">
                  <div className="ios-tg-detail-nav">
                    <button
                      type="button"
                      className="ios-tg-back-btn"
                      onClick={() => setProfileActiveTab(null)}
                    >
                      <ArrowLeft size={16} />
                      <span>Orqaga</span>
                    </button>
                    <span className="ios-tg-detail-title">
                      {profileActiveTab === 'photos' && `Rasmlar (${sharedStats.photos.length})`}
                      {profileActiveTab === 'videos' && `Videolar (${sharedStats.videos.length})`}
                      {profileActiveTab === 'files' && `Fayllar (${sharedStats.files.length})`}
                      {profileActiveTab === 'links' && `Havolalar (${sharedStats.links.length})`}
                      {profileActiveTab === 'voices' && `Ovozli xabarlar (${sharedStats.voices.length})`}
                      {profileActiveTab === 'music' && `MP3 musiqalar (${sharedStats.music.length})`}
                      {profileActiveTab === 'gifs' && `GIFlar (${sharedStats.gifs.length})`}
                    </span>
                  </div>

                  <div
                    className="ios-tg-tab-strip"
                    onWheel={(e) => {
                      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                    onMouseDown={(e) => {
                      tabSwipeStateRef.current = {
                        isDown: true,
                        startX: e.clientX,
                        scrollLeft: e.currentTarget.scrollLeft,
                        moved: false,
                      };
                    }}
                    onMouseMove={(e) => {
                      if (!tabSwipeStateRef.current.isDown) return;
                      const dx = e.clientX - tabSwipeStateRef.current.startX;
                      if (Math.abs(dx) > 4) {
                        tabSwipeStateRef.current.moved = true;
                        e.currentTarget.scrollLeft = tabSwipeStateRef.current.scrollLeft - dx;
                      }
                    }}
                    onMouseUp={() => {
                      tabSwipeStateRef.current.isDown = false;
                    }}
                    onMouseLeave={() => {
                      tabSwipeStateRef.current.isDown = false;
                    }}
                  >
                    {([
                      ['photos', 'Rasmlar', sharedStats.photos.length],
                      ['videos', 'Videolar', sharedStats.videos.length],
                      ['music', 'MP3', sharedStats.music.length],
                      ['voices', 'Golos', sharedStats.voices.length],
                      ['files', 'Fayllar', sharedStats.files.length],
                      ['links', 'Havolalar', sharedStats.links.length],
                      ['gifs', 'GIF', sharedStats.gifs.length],
                    ] as const).map(([key, label, cnt]) => (
                      <button
                        key={key}
                        type="button"
                        className={`ios-tg-tab-pill ${profileActiveTab === key ? 'active' : ''}`}
                        onClick={(e) => {
                          if (tabSwipeStateRef.current.moved) {
                            tabSwipeStateRef.current.moved = false;
                            return;
                          }
                          setProfileActiveTab(key);
                          e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                        }}
                      >
                        {label} ({cnt})
                      </button>
                    ))}
                  </div>

                  <div className="ios-tg-detail-scroll">
                    {/* PHOTOS / VIDEOS / GIFS GRID */}
                    {(profileActiveTab === 'photos' || profileActiveTab === 'videos' || profileActiveTab === 'gifs') && (() => {
                      const items =
                        profileActiveTab === 'photos'
                          ? sharedStats.photos
                          : profileActiveTab === 'videos'
                            ? sharedStats.videos
                            : sharedStats.gifs;
                      if (items.length === 0) {
                        return <div className="ios-tg-empty-state">Hozircha bu bo'limda fayllar yo'q</div>;
                      }
                      return (
                        <div className="ios-tg-media-grid">
                          {items.map((it, idx) => (
                            <div
                              key={`${it.msgId}-${idx}`}
                              className="ios-tg-media-cell"
                              onClick={() => openMediaInGallery(it.msgId, it.albumIdx, it.url, profileActiveTab === 'videos' ? 'video' : 'image')}
                              title={`${it.sender}${it.time ? ` • ${it.time}` : ''}`}
                            >
                              {profileActiveTab === 'videos' ? (
                                <>
                                  <video src={it.url} muted playsInline preload="metadata" />
                                  <span className="ios-tg-video-badge">
                                    <Play size={13} fill="currentColor" />
                                  </span>
                                </>
                              ) : (
                                <img src={it.url} alt={it.name || 'Media'} />
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* MP3 MUSIC LIST */}
                    {profileActiveTab === 'music' && (
                      sharedStats.music.length === 0 ? (
                        <div className="ios-tg-empty-state">Hozircha MP3 musiqalar yuborilmagan</div>
                      ) : (
                        <div className="ios-tg-items-list">
                          {sharedStats.music.map((item, idx) => {
                            const isThisPlaying = activeAudio?.msgId === item.msgId && audioPlaying;
                            return (
                              <div key={`${item.msgId}-${idx}`} className="ios-tg-list-row">
                                <button
                                  type="button"
                                  className={`ios-tg-round-play ${isThisPlaying ? 'playing' : ''}`}
                                  onClick={() => handleToggleAudioTrack({
                                    msgId: item.msgId,
                                    url: item.url,
                                    title: item.title,
                                    isMusic: true,
                                    senderName: item.sender,
                                  })}
                                  title={isThisPlaying ? "To'xtatish" : 'Ijro etish'}
                                >
                                  {isThisPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" style={{ marginLeft: '2px' }} />}
                                </button>
                                <div className="ios-tg-row-meta">
                                  <span className="ios-tg-row-title">{item.title}</span>
                                  <span className="ios-tg-row-sub">{item.sender}{item.time ? ` • ${item.time}` : ''}</span>
                                </div>
                                <a
                                  href={item.url}
                                  download={item.title}
                                  className="ios-tg-row-action"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Yuklab olish"
                                >
                                  <Download size={15} />
                                </a>
                                <button
                                  type="button"
                                  className="ios-tg-row-action"
                                  onClick={() => {
                                    setShowUserCard(false);
                                    scrollToMessageId(item.msgId);
                                  }}
                                  title="Xabarga o'tish"
                                >
                                  <ArrowUpRight size={15} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}

                    {/* VOICE MESSAGES (GOLOS) LIST */}
                    {profileActiveTab === 'voices' && (
                      sharedStats.voices.length === 0 ? (
                        <div className="ios-tg-empty-state">Hozircha ovozli xabarlar yo'q</div>
                      ) : (
                        <div className="ios-tg-items-list">
                          {sharedStats.voices.map((item, idx) => {
                            const isThisPlaying = activeAudio?.msgId === item.msgId && audioPlaying;
                            return (
                              <div key={`${item.msgId}-${idx}`} className="ios-tg-list-row">
                                <button
                                  type="button"
                                  className={`ios-tg-round-play ${isThisPlaying ? 'playing' : ''}`}
                                  onClick={() => handleToggleAudioTrack({
                                    msgId: item.msgId,
                                    url: item.url,
                                    title: `${item.sender} • Ovozli xabar`,
                                    isMusic: false,
                                    senderName: item.sender,
                                  })}
                                  title={isThisPlaying ? "To'xtatish" : 'Eshitish'}
                                >
                                  {isThisPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" style={{ marginLeft: '2px' }} />}
                                </button>
                                <div className="ios-tg-row-meta">
                                  <span className="ios-tg-row-title">{item.sender}</span>
                                  <span className="ios-tg-row-sub">
                                    Ovozli xabar • {item.durationText}{item.time ? ` • ${item.time}` : ''}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="ios-tg-row-action"
                                  onClick={() => {
                                    setShowUserCard(false);
                                    scrollToMessageId(item.msgId);
                                  }}
                                  title="Xabarga o'tish"
                                >
                                  <ArrowUpRight size={15} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}

                    {/* FILES LIST */}
                    {profileActiveTab === 'files' && (
                      sharedStats.files.length === 0 ? (
                        <div className="ios-tg-empty-state">Hozircha fayllar yuborilmagan</div>
                      ) : (
                        <div className="ios-tg-items-list">
                          {sharedStats.files.map((item, idx) => (
                            <div key={`${item.msgId}-${idx}`} className="ios-tg-list-row">
                              <div className="ios-tg-row-icon-box">
                                <FileText size={16} />
                              </div>
                              <div className="ios-tg-row-meta">
                                <span className="ios-tg-row-title">{item.name}</span>
                                <span className="ios-tg-row-sub">{item.sender}{item.time ? ` • ${item.time}` : ''}</span>
                              </div>
                              <a
                                href={item.url}
                                download={item.name}
                                className="ios-tg-row-action"
                                onClick={(e) => e.stopPropagation()}
                                title="Yuklab olish"
                              >
                                <Download size={15} />
                              </a>
                              <button
                                type="button"
                                className="ios-tg-row-action"
                                onClick={() => {
                                  setShowUserCard(false);
                                  scrollToMessageId(item.msgId);
                                }}
                                title="Xabarga o'tish"
                              >
                                <ArrowUpRight size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )
                    )}

                    {/* SHARED LINKS LIST */}
                    {profileActiveTab === 'links' && (
                      sharedStats.links.length === 0 ? (
                        <div className="ios-tg-empty-state">Hozircha havolalar yuborilmagan</div>
                      ) : (
                        <div className="ios-tg-items-list">
                          {sharedStats.links.map((item, idx) => (
                            <div key={`${item.msgId}-${idx}`} className="ios-tg-list-row">
                              <div className="ios-tg-row-icon-box">
                                <Link2 size={16} />
                              </div>
                              <div className="ios-tg-row-meta">
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ios-tg-row-link"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {item.url}
                                </a>
                                <span className="ios-tg-row-sub">{item.sender}{item.time ? ` • ${item.time}` : ''}</span>
                              </div>
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ios-tg-row-action"
                                onClick={(e) => e.stopPropagation()}
                                title="Ochish"
                              >
                                <ExternalLink size={15} />
                              </a>
                              <button
                                type="button"
                                className="ios-tg-row-action"
                                onClick={() => {
                                  setShowUserCard(false);
                                  scrollToMessageId(item.msgId);
                                }}
                                title="Xabarga o'tish"
                              >
                                <ArrowUpRight size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* TELEGRAM-STYLE FULLSCREEN IMAGE / ALBUM VIEWER */}
      {viewingGallery && viewingGallery.items[viewingGallery.index] && (() => {
        const activePhoto = viewingGallery.items[viewingGallery.index];
        return (
          <div
            className="tg-viewer-overlay"
            onClick={() => setViewingGallery(null)}
          >
            {/* Top-right Close (X) exactly like Telegram */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewingGallery(null);
              }}
              className="tg-viewer-close-btn"
              title="Yopish (Esc)"
            >
              <X size={26} strokeWidth={1.8} />
            </button>

            {/* Full-height Edge Click Zones for Left / Right Arrows */}
            {viewingGallery.items.length > 1 && (
              <button
                type="button"
                className="tg-viewer-arrow-zone prev"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewingGallery(prev => prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null);
                }}
                title="Oldingi rasm (←)"
              >
                <ChevronLeft size={42} strokeWidth={1.6} />
              </button>
            )}

            <div className="tg-viewer-stage" onClick={() => setViewingGallery(null)}>
              {activePhoto.type === 'video' ? (
                <FullscreenVideoPlayer key={activePhoto.url} src={activePhoto.url} />
              ) : (
                <img
                  src={activePhoto.url}
                  alt={activePhoto.name || 'Kattalashtirilgan rasm'}
                  className="tg-viewer-img"
                  onClick={(e) => e.stopPropagation()}
                />
              )}
            </div>

            {viewingGallery.items.length > 1 && (
              <button
                type="button"
                className="tg-viewer-arrow-zone next"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewingGallery(prev => prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null);
                }}
                title="Keyingi media (→)"
              >
                <ChevronRight size={42} strokeWidth={1.6} />
              </button>
            )}

            {/* Telegram Bottom Bar: Left Metadata | Center Thumbnails | Right Download */}
            <div className="tg-viewer-bottombar" onClick={(e) => e.stopPropagation()}>
              <div className="tg-viewer-meta">
                <div className="tg-viewer-meta-count">
                  {activePhoto.type === 'video' ? 'Video' : 'Rasm'} {viewingGallery.index + 1} / {viewingGallery.items.length}
                </div>
                {(activePhoto.sender || activePhoto.time) && (
                  <div className="tg-viewer-meta-sub">
                    {activePhoto.sender || 'Xodim'}{activePhoto.time ? ` • ${activePhoto.time}` : ''}
                  </div>
                )}
              </div>

              <div className="tg-viewer-thumbs">
                {viewingGallery.items.length > 1 && viewingGallery.items.map((item, idx) => (
                  <button
                    key={`${item.url}-${idx}`}
                    type="button"
                    className={`tg-viewer-thumb-btn ${idx === viewingGallery.index ? 'active' : ''}`}
                    onClick={() => setViewingGallery(prev => prev ? { ...prev, index: idx } : null)}
                  >
                    {item.type === 'video' ? (
                      <video src={item.url} muted playsInline preload="metadata" />
                    ) : (
                      <img src={item.url} alt={`Thumb ${idx + 1}`} />
                    )}
                  </button>
                ))}
              </div>

              <div className="tg-viewer-actions">
                <a
                  href={activePhoto.url}
                  download={activePhoto.name || 'odim_chat_image.jpg'}
                  className="tg-viewer-icon-btn"
                  title="Rasmni yuklab olish"
                >
                  <Download size={22} strokeWidth={1.8} />
                </a>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 1. iOS ALERT: DELETE SELECTED MESSAGES */}
      {showDeleteConfirmModal && (
        <div className="ios-alert-backdrop" onClick={() => setShowDeleteConfirmModal(false)}>
          <div className="ios-alert-card" onClick={(e) => e.stopPropagation()}>
            <div className="ios-alert-body">
              <div className="ios-alert-icon">
                <Trash2 size={24} />
              </div>
              <h3 className="ios-alert-title">Xabarlarni o'chirish</h3>
              <p className="ios-alert-desc">
                Haqiqatan ham tanlangan <strong>{totalSelectedCount} ta</strong> elementni o'chirmoqchimisiz?
              </p>
            </div>
            <div className="ios-alert-actions">
              <button type="button" className="ios-alert-btn" onClick={() => setShowDeleteConfirmModal(false)}>
                Bekor qilish
              </button>
              <button type="button" className="ios-alert-btn destructive" onClick={handleDeleteSelectedMessages}>
                O'chirish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. iOS ALERT: CLEAR FULL CHAT HISTORY */}
      {showClearHistoryModal && (
        <div className="ios-alert-backdrop" onClick={() => setShowClearHistoryModal(false)}>
          <div className="ios-alert-card" onClick={(e) => e.stopPropagation()}>
            <div className="ios-alert-body">
              <div className="ios-alert-icon">
                <Eraser size={24} />
              </div>
              <h3 className="ios-alert-title">Suhbat tarixini tozalash</h3>
              <p className="ios-alert-desc">
                <strong>{selectedUser?.id === 'general' ? 'Umumiy guruhdagi' : `${selectedUser?.name} bilan bo'lgan`}</strong> barcha xabarlarni to'liq tozalamoqchimisiz?
              </p>
            </div>
            <div className="ios-alert-actions">
              <button type="button" className="ios-alert-btn" onClick={() => setShowClearHistoryModal(false)}>
                Bekor qilish
              </button>
              <button type="button" className="ios-alert-btn destructive" onClick={handleClearHistory}>
                Tozalash
              </button>
            </div>
          </div>
        </div>
      )}
      {/* iPHONE FROSTED GLASS CONTEXT MENU (Reply / Edit / Pin / Copy / Forward / Delete / Select) */}
      {contextMenu && (() => {
        const cmMsg = contextMenu.msg;
        const cmIsMine = contextMenu.isMine;
        const cmDateTime = formatTelegramDateTime(cmMsg.createdAt);
        const canEdit = cmIsMine && Boolean(cmMsg.text && cmMsg.text.trim()) && cmMsg.mediaType !== 'audio';
        return (
          <div
            className="ios-ctx-menu"
            style={{ top: contextMenu.y, left: contextMenu.x }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="ios-ctx-item" onClick={() => handleStartReply(cmMsg)}>
              <CornerUpLeft size={16} strokeWidth={1.9} />
              <span>Javob berish</span>
            </button>

            {canEdit && (
              <button type="button" className="ios-ctx-item" onClick={() => handleStartEdit(cmMsg)}>
                <Pencil size={16} strokeWidth={1.9} />
                <span>Tahrirlash</span>
              </button>
            )}

            <button type="button" className="ios-ctx-item" onClick={() => handleTogglePin(cmMsg)}>
              {cmMsg.isPinned ? <PinOff size={16} strokeWidth={1.9} /> : <Pin size={16} strokeWidth={1.9} />}
              <span>{cmMsg.isPinned ? 'Qadashdan olish' : 'Qadash'}</span>
            </button>

            <button type="button" className="ios-ctx-item" onClick={() => handleCopyText(cmMsg)}>
              <Copy size={16} strokeWidth={1.9} />
              <span>Matndan nusxa olish</span>
            </button>

            <button
              type="button"
              className="ios-ctx-item"
              onClick={() => openForwardFromMessage(cmMsg, contextMenu.albumTileIdx)}
            >
              <CornerUpRight size={16} strokeWidth={1.9} />
              <span>
                {contextMenu.albumTileIdx !== undefined ? 'Shu rasmni ulashish' : 'Ulashish (Forward)'}
              </span>
            </button>

            <button
              type="button"
              className="ios-ctx-item destructive"
              onClick={() => handleSingleDeleteFromMenu(cmMsg, contextMenu.albumTileIdx)}
            >
              <Trash2 size={16} strokeWidth={1.9} />
              <span>O'chirish</span>
            </button>

            <button
              type="button"
              className="ios-ctx-item"
              onClick={() => {
                setIsSelectionMode(true);
                clearAllSelections();
                if (contextMenu.albumTileIdx !== undefined) {
                  toggleSelectAlbumTile(cmMsg.id, contextMenu.albumTileIdx);
                } else {
                  toggleSelectMessage(cmMsg.id);
                }
                setContextMenu(null);
              }}
            >
              <CircleCheck size={16} strokeWidth={1.9} />
              <span>Tanlash</span>
            </button>

            <div className="ios-ctx-footer">
              {cmIsMine && (
                cmMsg.isRead ? <CheckCheck size={14} /> : <Check size={13} />
              )}
              <span>{cmDateTime}</span>
            </div>
          </div>
        );
      })()}

      {/* iPHONE FORWARD SHEET MODAL */}
      {forwardPayloads && (() => {
        const candidates: Staff[] = [GENERAL_CHAT_USER, ...users].filter(c => {
          if (!forwardSearch.trim()) return true;
          const q = forwardSearch.toLowerCase();
          return c.name?.toLowerCase().includes(q) || c.roleTitle?.toLowerCase().includes(q);
        });
        const toggleForwardTarget = (id: string) => {
          setForwardTargets(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
        };
        return (
          <div className="ios-forward-overlay" onClick={() => setForwardPayloads(null)}>
            <div className="ios-forward-card" onClick={(e) => e.stopPropagation()}>
              <div className="ios-forward-header">
                <h3>Kimga ulashish?</h3>
                <button type="button" className="ios-forward-close" onClick={() => setForwardPayloads(null)}>
                  <X size={18} />
                </button>
              </div>

              <div className="ios-forward-search-wrap">
                <Search size={15} color="#8e8e93" />
                <input
                  type="text"
                  placeholder="Xodim yoki guruhni qidirish..."
                  value={forwardSearch}
                  onChange={(e) => setForwardSearch(e.target.value)}
                />
              </div>

              <div className="ios-forward-list">
                {candidates.map(c => {
                  const isPicked = forwardTargets.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      className={`ios-forward-row ${isPicked ? 'selected' : ''}`}
                      onClick={() => toggleForwardTarget(c.id)}
                    >
                      <div className={`ios-forward-avatar ${c.id === 'general' ? 'is-group' : ''}`}>
                        {c.id === 'general' ? (
                          <Users size={16} />
                        ) : c.avatar ? (
                          <img src={c.avatar} alt={c.name} />
                        ) : (
                          getInitials(c.name)
                        )}
                      </div>
                      <div className="ios-forward-meta">
                        <span className="ios-forward-name">{c.id === 'general' ? 'Umumiy guruh' : c.name}</span>
                        <span className="ios-forward-role">{c.roleTitle || 'Xodim'}</span>
                      </div>
                      <span className={`ios-row-select-circle ${isPicked ? 'checked' : ''}`} style={{ marginBottom: 0 }}>
                        {isPicked && <Check size={13} strokeWidth={3} />}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="ios-forward-footer">
                <button type="button" className="ios-forward-cancel" onClick={() => setForwardPayloads(null)}>
                  Bekor qilish
                </button>
                <button
                  type="button"
                  className="ios-forward-send"
                  disabled={forwardTargets.length === 0 || isForwarding}
                  onClick={handleConfirmForward}
                >
                  <CornerUpRight size={15} />
                  <span>{isForwarding ? 'Yuborilmoqda...' : `Yuborish (${forwardTargets.length})`}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
