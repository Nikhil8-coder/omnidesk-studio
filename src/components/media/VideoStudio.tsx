import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Captions,
  Download,
  FastForward,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Rewind,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MediaData } from '../../types/workspace';
import { formatBytes } from '../../utils/fileDetector';
import { triggerDownload } from '../../engines/xlsxAdapter';

interface VideoStudioProps {
  data: MediaData;
  resolvedUrl: string;
  onCaptureFrameToWorkspace?: (dataUrl: string, fileName: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VideoStudio: React.FC<VideoStudioProps> = ({
  data,
  resolvedUrl,
  onCaptureFrameToWorkspace,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const vttInputRef = useRef<HTMLInputElement>(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(data.durationSec ?? 0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [snapshotMsg, setSnapshotMsg] = useState<string>('');

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
  }, [resolvedUrl]);

  useEffect(() => {
    return () => {
      if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    };
  }, [subtitleUrl]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(duration || v.duration || 0, t));
    v.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (videoRef.current) videoRef.current.playbackRate = nextSpeed;
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
  };

  const handleTogglePip = async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (v.requestPictureInPicture) {
        await v.requestPictureInPicture();
      }
    } catch {
      // ignore unsupported PiP
    }
  };

  const handleSnapshot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const pngUrl = canvas.toDataURL('image/png');
    const snapName = `${data.fileName.replace(/\.[^.]+$/, '')}-frame-${Math.round(currentTime * 10)}.png`;

    if (onCaptureFrameToWorkspace) {
      onCaptureFrameToWorkspace(pngUrl, snapName);
      setSnapshotMsg(`Captured "${snapName}" to Media Library!`);
    } else {
      canvas.toBlob((b) => b && triggerDownload(b, snapName), 'image/png');
      setSnapshotMsg(`Downloaded ${snapName}`);
    }
    setTimeout(() => setSnapshotMsg(''), 3000);
  };

  const handleSubtitleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    let content = await f.text();
    if (f.name.toLowerCase().endsWith('.srt')) {
      // Convert basic SRT timestamps (00:00:01,500) to WebVTT (00:00:01.500)
      content = 'WEBVTT\n\n' + content.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    }
    if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    const blob = new Blob([content], { type: 'text/vtt' });
    setSubtitleUrl(URL.createObjectURL(blob));
    e.target.value = '';
  };

  return (
    <div ref={stageRef} className="flex flex-col h-full bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-white">{data.fileName}</span>
          <span className="text-slate-400">
            {data.mimeType} {data.sizeBytes ? `• ${formatBytes(data.sizeBytes)}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {snapshotMsg && <span className="text-emerald-400 mr-2">{snapshotMsg}</span>}
          <input
            ref={vttInputRef}
            type="file"
            accept=".vtt,.srt"
            className="hidden"
            onChange={handleSubtitleUpload}
          />
          <button
            type="button"
            onClick={() => vttInputRef.current?.click()}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
            title="Load .vtt or .srt captions"
          >
            <Captions className="w-3.5 h-3.5 text-sky-400" /> Subtitles
          </button>
          <button
            type="button"
            onClick={handleSnapshot}
            className="px-2.5 py-1 rounded bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 hover:bg-indigo-600/35 flex items-center gap-1"
            title="Capture current video frame as PNG"
          >
            <Camera className="w-3.5 h-3.5" /> Frame Snapshot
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

      {/* Video Stage */}
      <div
        className="flex-1 bg-black flex items-center justify-center relative overflow-hidden p-3"
        onClick={togglePlay}
      >
        {resolvedUrl ? (
          <video
            ref={videoRef}
            src={resolvedUrl}
            loop={loop}
            playsInline
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (Number.isFinite(v.duration)) setDuration(v.duration);
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              if (loopA !== null && loopB !== null && loopB > loopA && t >= loopB) {
                e.currentTarget.currentTime = loopA;
              }
            }}
            className="max-w-full max-h-full rounded-lg shadow-2xl"
          >
            {subtitleUrl && <track kind="subtitles" src={subtitleUrl} default label="Subtitles" />}
          </video>
        ) : (
          <div className="text-sm text-slate-400">Preparing video stream...</div>
        )}
      </div>

      {/* Pro Transport Controls */}
      <div className="bg-slate-900 border-t border-slate-800 px-4 py-3 space-y-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-mono text-slate-300 w-12">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.05}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="flex-1 accent-indigo-500 cursor-pointer"
          />
          <span className="font-mono text-slate-400 w-12 text-right">{formatTime(duration)}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => seekTo(currentTime - 10)}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Rewind 10s"
            >
              <Rewind className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => seekTo(currentTime - 1 / 24)}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Previous Frame"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => seekTo(currentTime + 1 / 24)}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Next Frame"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => seekTo(currentTime + 10)}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Forward 10s"
            >
              <FastForward className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* A-B Loop */}
            <button
              type="button"
              onClick={() => setLoopA(loopA === null ? currentTime : null)}
              className={`px-2 py-1 rounded ${loopA !== null ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800'}`}
              title="Set A-B Loop Start"
            >
              A{loopA !== null ? `:${loopA.toFixed(1)}s` : ''}
            </button>
            <button
              type="button"
              onClick={() => setLoopB(loopB === null ? currentTime : null)}
              className={`px-2 py-1 rounded ${loopB !== null ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800'}`}
              title="Set A-B Loop End"
            >
              B{loopB !== null ? `:${loopB.toFixed(1)}s` : ''}
            </button>
            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              className={`p-1.5 rounded ${loop ? 'bg-indigo-600 text-white' : 'bg-slate-800 hover:bg-slate-700'}`}
              title="Loop Video"
            >
              <Repeat className="w-4 h-4" />
            </button>

            <select
              value={speed}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              className="bg-slate-800 border border-slate-700 rounded px-2 py-1"
              title="Playback Speed"
            >
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((sp) => (
                <option key={sp} value={sp}>
                  {sp}x
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 bg-slate-800 rounded px-2 py-1">
              <button
                type="button"
                onClick={() => handleVolumeChange(muted ? 0.8 : 0)}
                className="text-slate-300 hover:text-white"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-16 accent-indigo-500"
              />
            </div>

            <button
              type="button"
              onClick={handleTogglePip}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Picture-in-Picture"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Fullscreen"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
