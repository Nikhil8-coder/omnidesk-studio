import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Grid,
  StickyNote,
  X,
} from 'lucide-react';
import type { SlidePage } from '../../types/workspace';

interface PresenterViewProps {
  slides: SlidePage[];
  initialIndex?: number;
  onExit: () => void;
}

export const PresenterView: React.FC<PresenterViewProps> = ({
  slides,
  initialIndex = 0,
  onExit,
}) => {
  const [idx, setIdx] = useState(Math.max(0, Math.min(slides.length - 1, initialIndex)));
  const [showNotes, setShowNotes] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const slide = slides[idx] ?? slides[0];

  useEffect(() => {
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showGrid) setShowGrid(false);
        else onExit();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIdx((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'l') {
        setLaserEnabled((v) => !v);
      } else if (e.key.toLowerCase() === 'n') {
        setShowNotes((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length, showGrid, onExit]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col select-none"
      onMouseMove={(e) => {
        if (laserEnabled) setLaserPos({ x: e.clientX, y: e.clientY });
      }}
    >
      {/* Top Presenter HUD */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-950/90 border-b border-slate-800 text-xs text-slate-300">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-white">
            Slide {idx + 1} / {slides.length}
          </span>
          <span className="text-slate-400">{slide.title}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 font-mono flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-sky-400" /> {mins}:{secs}
          </span>
          <button
            type="button"
            onClick={() => setLaserEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded flex items-center gap-1 border ${
              laserEnabled
                ? 'bg-rose-600 border-rose-500 text-white'
                : 'bg-slate-900 border-slate-800 hover:bg-slate-800'
            }`}
            title="Toggle Laser Pointer (L)"
          >
            <Crosshair className="w-3.5 h-3.5" /> Laser
          </button>
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className={`px-2.5 py-1 rounded flex items-center gap-1 border ${
              showNotes
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'bg-slate-900 border-slate-800 hover:bg-slate-800'
            }`}
            title="Toggle Speaker Notes (N)"
          >
            <StickyNote className="w-3.5 h-3.5" /> Notes
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`px-2.5 py-1 rounded flex items-center gap-1 border ${
              showGrid
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'bg-slate-900 border-slate-800 hover:bg-slate-800'
            }`}
          >
            <Grid className="w-3.5 h-3.5" /> All Slides
          </button>
          <button
            type="button"
            onClick={onExit}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" /> Exit
          </button>
        </div>
      </div>

      {/* Stage */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden relative">
        {showGrid ? (
          <div className="w-full max-w-5xl max-h-full overflow-y-auto grid grid-cols-2 md:grid-cols-3 gap-4 p-2">
            {slides.map((s, sIdx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setIdx(sIdx);
                  setShowGrid(false);
                }}
                className={`text-left rounded-xl overflow-hidden border-2 transition ${
                  sIdx === idx ? 'border-indigo-500 ring-2 ring-indigo-500/40' : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <div
                  className="aspect-video relative overflow-hidden"
                  style={{ background: s.background }}
                >
                  <div className="origin-top-left scale-[0.28] w-[960px] h-[540px] pointer-events-none relative">
                    {s.elements.map((el) => (
                      <div
                        key={el.id}
                        style={{
                          position: 'absolute',
                          left: el.x,
                          top: el.y,
                          width: el.w,
                          height: el.h,
                          backgroundColor: el.bg,
                          color: el.color,
                          fontSize: el.fontSize,
                          fontWeight: el.bold ? 700 : 400,
                          borderRadius: el.shapeVariant === 'circle' ? '9999px' : el.borderRadius ?? 6,
                          padding: el.kind === 'shape' ? 8 : 6,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {el.text}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="px-2.5 py-1.5 bg-slate-900 text-xs text-slate-300">
                  {sIdx + 1}. {s.title}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div
            key={slide.id}
            className="relative w-full max-w-[1120px] aspect-video rounded-xl overflow-hidden shadow-2xl border border-slate-800"
            style={{
              background: slide.background,
              cursor: laserEnabled ? 'none' : 'default',
            }}
            onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
          >
            <svg viewBox="0 0 960 540" className="w-full h-full block">
              <foreignObject x={0} y={0} width={960} height={540}>
                <div className="w-[960px] h-[540px] relative">
                  {[...slide.elements]
                    .sort((a, b) => a.zIndex - b.zIndex)
                    .map((el) => (
                      <div
                        key={el.id}
                        style={{
                          position: 'absolute',
                          left: el.x,
                          top: el.y,
                          width: el.w,
                          height: el.h,
                          zIndex: el.zIndex,
                          opacity: el.opacity ?? 1,
                          backgroundColor: el.bg ?? 'transparent',
                          color: el.color ?? '#f8fafc',
                          fontSize: el.fontSize ?? 18,
                          fontFamily: el.kind === 'code' ? 'ui-monospace, monospace' : el.fontFamily ?? 'system-ui, sans-serif',
                          fontWeight: el.bold ? 700 : 400,
                          fontStyle: el.italic ? 'italic' : 'normal',
                          textDecoration: el.underline ? 'underline' : 'none',
                          textAlign: el.align ?? 'left',
                          border: el.borderColor ? `${el.borderWidth ?? 1}px solid ${el.borderColor}` : undefined,
                          borderRadius:
                            el.shapeVariant === 'circle'
                              ? '9999px'
                              : el.borderRadius ?? (el.kind === 'code' ? 10 : 4),
                          padding: el.kind === 'code' ? '14px 16px' : '8px 10px',
                          display: el.kind === 'shape' ? 'flex' : 'block',
                          alignItems: el.kind === 'shape' ? 'center' : undefined,
                          justifyContent: el.kind === 'shape' ? 'center' : undefined,
                          whiteSpace: 'pre-wrap',
                          overflow: 'hidden',
                        }}
                      >
                        {el.kind === 'image' && el.imageSrc ? (
                          <img src={el.imageSrc} alt="" className="w-full h-full object-contain" />
                        ) : (
                          el.text
                        )}
                      </div>
                    ))}
                </div>
              </foreignObject>
            </svg>
          </div>
        )}

        {/* Nav Arrows */}
        {!showGrid && (
          <>
            <button
              type="button"
              disabled={idx === 0}
              onClick={(e) => {
                e.stopPropagation();
                setIdx((i) => Math.max(0, i - 1));
              }}
              className="absolute left-6 top-1/2 -translate-y-1/2 p-3 rounded-full bg-slate-900/75 hover:bg-slate-800 text-white disabled:opacity-25 border border-slate-700"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              disabled={idx === slides.length - 1}
              onClick={(e) => {
                e.stopPropagation();
                setIdx((i) => Math.min(slides.length - 1, i + 1));
              }}
              className="absolute right-6 top-1/2 -translate-y-1/2 p-3 rounded-full bg-slate-900/75 hover:bg-slate-800 text-white disabled:opacity-25 border border-slate-700"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Speaker Notes Drawer */}
      {showNotes && (
        <div className="px-6 py-3 bg-slate-900 border-t border-slate-800 text-sm text-slate-200 max-h-36 overflow-y-auto">
          <div className="text-[11px] uppercase tracking-wider text-indigo-400 font-semibold mb-1">
            Speaker Notes
          </div>
          <p className="whitespace-pre-wrap">{slide.notes || 'No speaker notes for this slide.'}</p>
        </div>
      )}

      {/* Laser Pointer */}
      {laserEnabled && laserPos && (
        <div
          className="fixed pointer-events-none z-50 w-4 h-4 -ml-2 -mt-2 rounded-full bg-rose-500 shadow-[0_0_16px_6px_rgba(244,63,94,0.85)]"
          style={{ left: laserPos.x, top: laserPos.y }}
        />
      )}
    </div>
  );
};
