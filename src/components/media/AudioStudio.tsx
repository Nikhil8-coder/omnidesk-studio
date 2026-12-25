import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Music,
  Pause,
  Play,
  Repeat,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MediaData } from '../../types/workspace';
import { formatBytes } from '../../utils/fileDetector';

interface AudioStudioProps {
  data: MediaData;
  resolvedUrl: string;
}

type EqPreset = 'flat' | 'bass' | 'vocal' | 'treble' | 'studio';

const EQ_PRESETS: Record<EqPreset, { label: string; low: number; mid: number; high: number }> = {
  flat: { label: 'Flat', low: 0, mid: 0, high: 0 },
  bass: { label: 'Bass Boost', low: 8, mid: -1, high: 1 },
  vocal: { label: 'Vocal Clarity', low: -3, mid: 6, high: 3 },
  treble: { label: 'Crisp Treble', low: 0, mid: 1, high: 7 },
  studio: { label: 'Studio Warmth', low: 4, mid: 2, high: 4 },
};

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AudioStudio: React.FC<AudioStudioProps> = ({ data, resolvedUrl }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const lowFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const highFilterRef = useRef<BiquadFilterNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const rafRef = useRef<number>(0);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(data.durationSec ?? 0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [preset, setPreset] = useState<EqPreset>('studio');
  const [vizMode, setVizMode] = useState<'spectrum' | 'wave'>('spectrum');
  const [peaks, setPeaks] = useState<number[]>([]);

  // Decode static waveform peaks for scrub preview
  useEffect(() => {
    let active = true;
    if (!resolvedUrl) return;
    fetch(resolvedUrl)
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        const tempCtx = new Ctx();
        return tempCtx.decodeAudioData(buf).finally(() => tempCtx.close().catch(() => {}));
      })
      .then((audioBuf) => {
        if (!active || !audioBuf) return;
        const raw = audioBuf.getChannelData(0);
        const bars = 80;
        const step = Math.max(1, Math.floor(raw.length / bars));
        const sampled: number[] = [];
        for (let i = 0; i < bars; i++) {
          let max = 0;
          for (let j = 0; j < step; j++) {
            const val = Math.abs(raw[i * step + j] ?? 0);
            if (val > max) max = val;
          }
          sampled.push(Math.max(0.08, Math.min(1, max)));
        }
        setPeaks(sampled);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [resolvedUrl]);

  const ensureWebAudioPipeline = () => {
    const audioEl = audioRef.current;
    if (!audioEl || audioCtxRef.current) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    try {
      const ctx = new Ctx();
      const src = ctx.createMediaElementSource(audioEl);
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 180;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1200;
      mid.Q.value = 1;

      const high = ctx.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 4500;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      src.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      sourceNodeRef.current = src;
      lowFilterRef.current = low;
      midFilterRef.current = mid;
      highFilterRef.current = high;
      analyserRef.current = analyser;

      const p = EQ_PRESETS[preset];
      low.gain.value = p.low;
      mid.gain.value = p.mid;
      high.gain.value = p.high;
    } catch {
      // Fallback to native playback if audio element already connected
    }
  };

  useEffect(() => {
    const p = EQ_PRESETS[preset];
    if (lowFilterRef.current) lowFilterRef.current.gain.value = p.low;
    if (midFilterRef.current) midFilterRef.current.gain.value = p.mid;
    if (highFilterRef.current) highFilterRef.current.gain.value = p.high;
  }, [preset]);

  // Live Visualizer Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = analyserRef.current;
      if (analyser && playing) {
        if (vizMode === 'spectrum') {
          const bins = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(bins);
          const count = 48;
          const barW = w / count - 3;
          for (let i = 0; i < count; i++) {
            const val = bins[i] / 255;
            const bh = Math.max(4, val * (h - 24));
            const grad = ctx.createLinearGradient(0, h - bh, 0, h);
            grad.addColorStop(0, '#06b6d4');
            grad.addColorStop(1, '#6366f1');
            ctx.fillStyle = grad;
            ctx.fillRect(i * (barW + 3), h - bh, barW, bh);
          }
        } else {
          const wave = new Uint8Array(analyser.fftSize);
          analyser.getByteTimeDomainData(wave);
          ctx.beginPath();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          for (let i = 0; i < wave.length; i++) {
            const x = (i / wave.length) * w;
            const y = (wave[i] / 255) * h;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else {
        // Idle ambient flatline / subtle bars
        ctx.fillStyle = 'rgba(99, 102, 241, 0.25)';
        const count = 48;
        const barW = w / count - 3;
        for (let i = 0; i < count; i++) {
          ctx.fillRect(i * (barW + 3), h - 8, barW, 4);
        }
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, vizMode]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const togglePlay = async () => {
    const a = audioRef.current;
    if (!a) return;
    ensureWebAudioPipeline();
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }
    if (a.paused) {
      a.play().catch(() => {});
    } else {
      a.pause();
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      <audio
        ref={audioRef}
        src={resolvedUrl}
        loop={loop}
        crossOrigin="anonymous"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      />

      {/* Top Audio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-pink-500/20 text-pink-400">
            <Music className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-white">{data.fileName}</div>
            <div className="text-[11px] text-slate-400">
              {data.mimeType} {data.sizeBytes ? `• ${formatBytes(data.sizeBytes)}` : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVizMode((v) => (v === 'spectrum' ? 'wave' : 'spectrum'))}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
          >
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            {vizMode === 'spectrum' ? 'Spectrum Bars' : 'Oscilloscope'}
          </button>
          {resolvedUrl && (
            <a
              href={resolvedUrl}
              download={data.fileName}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </a>
          )}
        </div>
      </div>

      {/* Center Live Visualizer + Interactive Decoded Waveform */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 gap-6 max-w-4xl w-full mx-auto">
        <div className="w-full rounded-2xl bg-slate-900/80 border border-slate-800 p-5 shadow-2xl space-y-5">
          <canvas
            ref={canvasRef}
            width={760}
            height={190}
            className="w-full h-44 rounded-xl bg-slate-950 border border-slate-800/80"
          />

          {/* Clickable Static Decoded Waveform Scrub Bar */}
          {peaks.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] text-slate-400 flex justify-between">
                <span>Decoded Audio Waveform (Click anywhere to seek)</span>
                <span className="font-mono">
                  {fmtTime(currentTime)} / {fmtTime(duration)}
                </span>
              </div>
              <div className="h-14 flex items-center gap-0.5 bg-slate-950/90 rounded-lg p-2 border border-slate-800">
                {peaks.map((pk, idx) => {
                  const pct = idx / peaks.length;
                  const playedPct = duration > 0 ? currentTime / duration : 0;
                  const active = pct <= playedPct;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (audioRef.current && duration > 0) {
                          audioRef.current.currentTime = pct * duration;
                        }
                      }}
                      className="flex-1 h-full flex items-center justify-center cursor-pointer group"
                      title={`Jump to ${fmtTime(pct * duration)}`}
                    >
                      <span
                        style={{ height: `${Math.round(pk * 100)}%` }}
                        className={`w-full rounded-full transition-colors ${
                          active ? 'bg-indigo-500' : 'bg-slate-700 group-hover:bg-slate-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Progress Range */}
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono w-12 text-slate-300">{fmtTime(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.05}
              value={currentTime}
              onChange={(e) => {
                const t = Number(e.target.value);
                setCurrentTime(t);
                if (audioRef.current) audioRef.current.currentTime = t;
              }}
              className="flex-1 accent-indigo-500"
            />
            <span className="font-mono w-12 text-right text-slate-400">{fmtTime(duration)}</span>
          </div>

          {/* Transport + EQ Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-2 shadow-lg shadow-indigo-500/20"
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {playing ? 'Pause' : 'Play Track'}
              </button>
              <button
                type="button"
                onClick={() => setLoop((l) => !l)}
                className={`p-2 rounded-lg ${loop ? 'bg-indigo-600 text-white' : 'bg-slate-800 hover:bg-slate-700'}`}
                title="Loop Track"
              >
                <Repeat className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5">
                <Sliders className="w-3.5 h-3.5 text-pink-400" />
                <span className="text-slate-400">EQ:</span>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as EqPreset)}
                  className="bg-transparent text-slate-100 focus:outline-none"
                >
                  {Object.entries(EQ_PRESETS).map(([k, v]) => (
                    <option key={k} value={k} className="bg-slate-900">
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={speed}
                onChange={(e) => {
                  const s = Number(e.target.value);
                  setSpeed(s);
                  if (audioRef.current) audioRef.current.playbackRate = s;
                }}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                  <option key={s} value={s}>
                    {s}x Speed
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !muted;
                    setMuted(nextMuted);
                    if (audioRef.current) audioRef.current.muted = nextMuted;
                  }}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    setMuted(v === 0);
                    if (audioRef.current) {
                      audioRef.current.volume = v;
                      audioRef.current.muted = v === 0;
                    }
                  }}
                  className="w-20 accent-indigo-500"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
