import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  FlipHorizontal,
  FlipVertical,
  Grid,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ImageFilters, MediaData } from '../../types/workspace';
import { formatBytes } from '../../utils/fileDetector';
import { triggerDownload } from '../../engines/xlsxAdapter';

interface ImageStudioProps {
  data: MediaData;
  resolvedUrl: string;
  readOnly?: boolean;
  onChange: (next: MediaData) => void;
}

const DEFAULT_FILTERS: ImageFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  rotate: 0,
  flipH: false,
  flipV: false,
};

export const ImageStudio: React.FC<ImageStudioProps> = ({
  data,
  resolvedUrl,
  readOnly = false,
  onChange,
}) => {
  const filters: ImageFilters = data.filters ?? DEFAULT_FILTERS;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showChecker, setShowChecker] = useState(true);
  const [showAdjust, setShowAdjust] = useState(true);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number }>({
    w: data.width ?? 0,
    h: data.height ?? 0,
  });
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [resolvedUrl]);

  const updateFilter = (patch: Partial<ImageFilters>) => {
    if (readOnly) return;
    onChange({
      ...data,
      filters: { ...filters, ...patch },
    });
  };

  const cssFilterStr = useMemo(
    () =>
      `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturation}%) blur(${filters.blur}px) grayscale(${filters.grayscale}%) sepia(${filters.sepia}%)`,
    [filters],
  );

  const handleExportRendered = () => {
    const img = imgRef.current;
    if (!img) return;
    const nw = img.naturalWidth || naturalDims.w || 640;
    const nh = img.naturalHeight || naturalDims.h || 360;
    const rotated = filters.rotate % 180 !== 0;
    const cw = rotated ? nh : nw;
    const ch = rotated ? nw : nh;

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.filter = cssFilterStr;
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((filters.rotate * Math.PI) / 180);
    ctx.scale(filters.flipH ? -1 : 1, filters.flipV ? -1 : 1);
    ctx.drawImage(img, -nw / 2, -nh / 2, nw, nh);

    const ext = exportFormat.split('/')[1];
    const baseName = data.fileName.replace(/\.[^.]+$/, '');
    canvas.toBlob(
      (blob) => {
        if (blob) triggerDownload(blob, `${baseName}-edited.${ext}`);
      },
      exportFormat,
      0.92,
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.2, +(z - 0.15).toFixed(2)))}
            className="p-1.5 rounded hover:bg-slate-800"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="w-12 text-center font-mono">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(5, +(z + 0.15).toFixed(2)))}
            className="p-1.5 rounded hover:bg-slate-800"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
            title="Reset Zoom & Pan"
          >
            Fit
          </button>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
            <button
              type="button"
              onClick={() => updateFilter({ rotate: (filters.rotate + 270) % 360 })}
              className="p-1.5 rounded hover:bg-slate-800"
              title="Rotate Left 90°"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => updateFilter({ rotate: (filters.rotate + 90) % 360 })}
              className="p-1.5 rounded hover:bg-slate-800"
              title="Rotate Right 90°"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => updateFilter({ flipH: !filters.flipH })}
              className={`p-1.5 rounded ${filters.flipH ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
              title="Flip Horizontal"
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => updateFilter({ flipV: !filters.flipV })}
              className={`p-1.5 rounded ${filters.flipV ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
              title="Flip Vertical"
            >
              <FlipVertical className="w-4 h-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowChecker((v) => !v)}
          className={`px-2 py-1 rounded flex items-center gap-1 ${showChecker ? 'bg-slate-800 text-indigo-300' : 'hover:bg-slate-800'}`}
          title="Toggle Transparency Grid"
        >
          <Grid className="w-3.5 h-3.5" /> Grid
        </button>

        <button
          type="button"
          onClick={() => setShowAdjust((v) => !v)}
          className={`px-2 py-1 rounded flex items-center gap-1 ${showAdjust ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" /> Adjustments
        </button>

        <div className="flex items-center gap-1.5 ml-auto">
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as 'image/png' | 'image/jpeg' | 'image/webp')}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs"
          >
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPG</option>
            <option value="image/webp">WEBP</option>
          </select>
          <button
            type="button"
            onClick={handleExportRendered}
            className="px-2.5 py-1 rounded bg-pink-600/20 border border-pink-500/40 text-pink-300 hover:bg-pink-600/35 flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export Edited
          </button>
        </div>
      </div>

      {/* Main Viewer + Adjustments */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div
          className={`flex-1 relative overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing ${
            showChecker ? 'checkerboard-bg' : 'bg-slate-950'
          }`}
          onWheel={(e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.1 : 0.1;
            setZoom((z) => Math.max(0.2, Math.min(5, +(z + delta).toFixed(2))));
          }}
          onMouseDown={(e) => {
            draggingRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
          }}
          onMouseMove={(e) => {
            const d = draggingRef.current;
            if (!d) return;
            setPan({ x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) });
          }}
          onMouseUp={() => {
            draggingRef.current = null;
          }}
          onMouseLeave={() => {
            draggingRef.current = null;
          }}
        >
          {resolvedUrl ? (
            <img
              ref={imgRef}
              src={resolvedUrl}
              alt={data.fileName}
              crossOrigin="anonymous"
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
              }}
              style={{
                filter: cssFilterStr,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${filters.rotate}deg) scaleX(${
                  filters.flipH ? -1 : 1
                }) scaleY(${filters.flipV ? -1 : 1})`,
              }}
              className="max-w-[90%] max-h-[90%] object-contain transition-transform duration-75 shadow-2xl"
            />
          ) : (
            <div className="text-sm text-slate-400">Loading image...</div>
          )}
        </div>

        {showAdjust && (
          <aside className="w-64 bg-slate-900/90 border-l border-slate-800 p-4 space-y-4 overflow-y-auto text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Color &amp; Tone Filters</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onChange({ ...data, filters: DEFAULT_FILTERS })}
                  className="text-indigo-400 hover:text-indigo-300"
                >
                  Reset
                </button>
              )}
            </div>

            {(
              [
                ['brightness', 'Brightness', 20, 200, '%'],
                ['contrast', 'Contrast', 20, 200, '%'],
                ['saturation', 'Saturation', 0, 250, '%'],
                ['blur', 'Blur', 0, 12, 'px'],
                ['grayscale', 'Grayscale', 0, 100, '%'],
                ['sepia', 'Sepia', 0, 100, '%'],
              ] as const
            ).map(([key, label, min, max, unit]) => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>{label}</span>
                  <span className="font-mono text-slate-200">
                    {filters[key]}
                    {unit}
                  </span>
                </div>
                <input
                  type="range"
                  disabled={readOnly}
                  min={min}
                  max={max}
                  value={filters[key]}
                  onChange={(e) => updateFilter({ [key]: Number(e.target.value) })}
                  className="w-full accent-pink-500"
                />
              </div>
            ))}

            <div className="pt-3 border-t border-slate-800 space-y-1.5 text-[11px] text-slate-400">
              <div className="font-semibold text-slate-300">File Inspector</div>
              <div>Name: {data.fileName}</div>
              <div>MIME: {data.mimeType}</div>
              <div>
                Dimensions: {naturalDims.w} × {naturalDims.h} px
              </div>
              {data.sizeBytes && <div>Size: {formatBytes(data.sizeBytes)}</div>}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
