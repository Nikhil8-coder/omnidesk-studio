import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Circle,
  Code2,
  Copy,
  Download,
  Image as ImageIcon,
  Italic,
  Layers,
  Play,
  Plus,
  Printer,
  Square,
  Trash2,
  Type,
  Underline,
  Upload,
} from 'lucide-react';
import type {
  SlideElement,
  SlidePage,
  SlideShapeVariant,
  SlidesData,
  SlideTransition,
} from '../../types/workspace';
import { exportSlidesToPptx, importPptxFile } from '../../engines/pptxAdapter';
import { PresenterView } from './PresenterView';

interface SlidesEditorProps {
  data: SlidesData;
  fileName: string;
  readOnly?: boolean;
  onChange: (next: SlidesData) => void;
}

const SLIDE_THEMES = [
  { id: 'midnight', label: 'Midnight Navy', bg: '#090d1a', text: '#f8fafc' },
  { id: 'slate', label: 'Executive Slate', bg: '#0f172a', text: '#f8fafc' },
  { id: 'paper', label: 'Crisp Paper', bg: '#ffffff', text: '#0f172a' },
  { id: 'ocean', label: 'Ocean Depth', bg: 'linear-gradient(135deg, #0c4a6e 0%, #090d1a 100%)', text: '#f0f9ff' },
  { id: 'emerald', label: 'Emerald Tech', bg: 'linear-gradient(135deg, #064e3b 0%, #020617 100%)', text: '#ecfdf5' },
  { id: 'sunset', label: 'Violet Sunset', bg: 'linear-gradient(135deg, #3b0764 0%, #0f172a 100%)', text: '#faf5ff' },
];

export const SlidesEditor: React.FC<SlidesEditorProps> = ({
  data,
  fileName,
  readOnly = false,
  onChange,
}) => {
  const activeIndex = Math.max(
    0,
    data.slides.findIndex((s) => s.id === data.activeSlideId),
  );
  const activeSlide = data.slides[activeIndex] ?? data.slides[0];

  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [editingElId, setEditingElId] = useState<string | null>(null);
  const [isPresenting, setIsPresenting] = useState<boolean>(false);
  const [canvasScale, setCanvasScale] = useState<number>(0.85);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const pptxImportRef = useRef<HTMLInputElement>(null);

  const selectedElement = useMemo(
    () => activeSlide.elements.find((e) => e.id === selectedElId) ?? null,
    [activeSlide.elements, selectedElId],
  );

  const updateActiveSlide = (updater: (slide: SlidePage) => SlidePage) => {
    if (readOnly) return;
    onChange({
      ...data,
      slides: data.slides.map((s) => (s.id === activeSlide.id ? updater(s) : s)),
    });
  };

  const updateElement = (elId: string, patch: Partial<SlideElement>) => {
    updateActiveSlide((s) => ({
      ...s,
      elements: s.elements.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
    }));
  };

  const addElement = (el: Omit<SlideElement, 'id' | 'zIndex'>) => {
    if (readOnly) return;
    const maxZ = activeSlide.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const created: SlideElement = {
      ...el,
      id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      zIndex: maxZ + 1,
    };
    updateActiveSlide((s) => ({ ...s, elements: [...s.elements, created] }));
    setSelectedElId(created.id);
  };

  const addSlide = () => {
    if (readOnly) return;
    const newSlide: SlidePage = {
      id: `slide-${Date.now()}`,
      title: `Slide ${data.slides.length + 1}`,
      background: activeSlide.background,
      transition: 'fade',
      notes: '',
      elements: [
        {
          id: `el-${Date.now()}-t`,
          kind: 'text',
          x: 64,
          y: 48,
          w: 820,
          h: 64,
          zIndex: 1,
          text: 'Section Headline',
          fontSize: 34,
          bold: true,
          color: activeSlide.background === '#ffffff' ? '#0f172a' : '#f8fafc',
          bg: 'transparent',
        },
        {
          id: `el-${Date.now()}-b`,
          kind: 'text',
          x: 64,
          y: 132,
          w: 820,
          h: 280,
          zIndex: 2,
          text: '• Double-click any box to edit text\n• Drag elements anywhere on the 16:9 canvas\n• Export cleanly to real PowerPoint (.pptx)',
          fontSize: 20,
          color: activeSlide.background === '#ffffff' ? '#334155' : '#cbd5e1',
          bg: 'transparent',
        },
      ],
    };
    const nextSlides = [...data.slides];
    nextSlides.splice(activeIndex + 1, 0, newSlide);
    onChange({ ...data, slides: nextSlides, activeSlideId: newSlide.id });
    setSelectedElId(null);
  };

  const duplicateSlide = () => {
    if (readOnly) return;
    const copy: SlidePage = {
      ...JSON.parse(JSON.stringify(activeSlide)),
      id: `slide-${Date.now()}`,
      title: `${activeSlide.title} (Copy)`,
    };
    const nextSlides = [...data.slides];
    nextSlides.splice(activeIndex + 1, 0, copy);
    onChange({ ...data, slides: nextSlides, activeSlideId: copy.id });
  };

  const moveSlide = (dir: -1 | 1) => {
    if (readOnly) return;
    const targetIdx = activeIndex + dir;
    if (targetIdx < 0 || targetIdx >= data.slides.length) return;
    const copy = [...data.slides];
    const [removed] = copy.splice(activeIndex, 1);
    copy.splice(targetIdx, 0, removed);
    onChange({ ...data, slides: copy });
  };

  const startDragElement = (el: SlideElement, e: React.MouseEvent) => {
    if (readOnly || editingElId === el.id) return;
    e.stopPropagation();
    setSelectedElId(el.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = el.x;
    const origY = el.y;

    const onMove = (me: MouseEvent) => {
      const dx = (me.clientX - startX) / canvasScale;
      const dy = (me.clientY - startY) / canvasScale;
      // Subtle 8px grid snap
      const nx = Math.round((origX + dx) / 8) * 8;
      const ny = Math.round((origY + dy) / 8) * 8;
      updateElement(el.id, {
        x: Math.max(-40, Math.min(920, nx)),
        y: Math.max(-40, Math.min(500, ny)),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeElement = (el: SlideElement, e: React.MouseEvent) => {
    if (readOnly) return;
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = el.w;
    const origH = el.h;

    const onMove = (me: MouseEvent) => {
      const dw = (me.clientX - startX) / canvasScale;
      const dh = (me.clientY - startY) / canvasScale;
      updateElement(el.id, {
        w: Math.max(48, Math.round((origW + dw) / 8) * 8),
        h: Math.max(32, Math.round((origH + dh) / 8) * 8),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || readOnly) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        addElement({
          kind: 'image',
          x: 160,
          y: 100,
          w: 420,
          h: 260,
          imageSrc: reader.result,
        });
      }
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  };

  const handleImportPptx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || readOnly) return;
    const imported = await importPptxFile(f);
    onChange(imported);
    e.target.value = '';
  };

  const addShape = (variant: SlideShapeVariant) => {
    addElement({
      kind: 'shape',
      shapeVariant: variant,
      x: 240,
      y: 160,
      w: variant === 'circle' ? 160 : 240,
      h: variant === 'circle' ? 160 : 120,
      bg: '#4f46e5',
      borderColor: '#818cf8',
      borderWidth: 1,
      borderRadius: variant === 'rounded' || variant === 'badge' ? 16 : 4,
      color: '#ffffff',
      fontSize: 16,
      bold: true,
      align: 'center',
      text: variant === 'badge' ? 'KEY HIGHLIGHT' : '',
    });
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      {isPresenting && (
        <PresenterView
          slides={data.slides}
          initialIndex={activeIndex}
          onExit={() => setIsPresenting(false)}
        />
      )}

      {/* Ribbon Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-slate-900/90 border-b border-slate-800 text-xs no-print">
        {!readOnly && (
          <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
            <button
              type="button"
              onClick={addSlide}
              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> New Slide
            </button>
            <button
              type="button"
              onClick={() =>
                addElement({
                  kind: 'text',
                  x: 120,
                  y: 140,
                  w: 440,
                  h: 96,
                  text: 'Double-click to edit text',
                  fontSize: 22,
                  color: activeSlide.background === '#ffffff' ? '#0f172a' : '#f8fafc',
                  bg: 'transparent',
                })
              }
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
              title="Add Text Box"
            >
              <Type className="w-3.5 h-3.5" /> Text
            </button>
            <button
              type="button"
              onClick={() => addShape('rounded')}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
              title="Add Rectangle Shape"
            >
              <Square className="w-3.5 h-3.5" /> Box
            </button>
            <button
              type="button"
              onClick={() => addShape('circle')}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
              title="Add Circle Shape"
            >
              <Circle className="w-3.5 h-3.5" /> Circle
            </button>
            <button
              type="button"
              onClick={() =>
                addElement({
                  kind: 'code',
                  x: 120,
                  y: 160,
                  w: 520,
                  h: 150,
                  text: 'function deploy() {\n  return "OmniDesk Studio Live";\n}',
                  fontSize: 15,
                  color: '#a5f3fc',
                  bg: '#020617',
                  borderColor: '#334155',
                  borderWidth: 1,
                })
              }
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
              title="Add Code Block"
            >
              <Code2 className="w-3.5 h-3.5" /> Code
            </button>
            <input
              ref={imageUploadRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageFile}
            />
            <button
              type="button"
              onClick={() => imageUploadRef.current?.click()}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
              title="Insert Image"
            >
              <ImageIcon className="w-3.5 h-3.5" /> Image
            </button>
          </div>
        )}

        {/* Selected Element Formatting */}
        {selectedElement && !readOnly && (
          <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
            <button
              type="button"
              onClick={() => updateElement(selectedElement.id, { bold: !selectedElement.bold })}
              className={`p-1.5 rounded ${selectedElement.bold ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateElement(selectedElement.id, { italic: !selectedElement.italic })}
              className={`p-1.5 rounded ${selectedElement.italic ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateElement(selectedElement.id, { underline: !selectedElement.underline })}
              className={`p-1.5 rounded ${selectedElement.underline ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateElement(selectedElement.id, { align: 'left' })}
              className="p-1.5 rounded hover:bg-slate-800"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateElement(selectedElement.id, { align: 'center' })}
              className="p-1.5 rounded hover:bg-slate-800"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateElement(selectedElement.id, { align: 'right' })}
              className="p-1.5 rounded hover:bg-slate-800"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              min={10}
              max={96}
              value={selectedElement.fontSize ?? 18}
              onChange={(e) => updateElement(selectedElement.id, { fontSize: Number(e.target.value) || 18 })}
              className="w-12 bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5 text-center"
              title="Font size"
            />
            <input
              type="color"
              value={selectedElement.color ?? '#ffffff'}
              onChange={(e) => updateElement(selectedElement.id, { color: e.target.value })}
              className="w-6 h-6 bg-transparent border-0 cursor-pointer"
              title="Text Color"
            />
            <input
              type="color"
              value={
                selectedElement.bg && selectedElement.bg.startsWith('#')
                  ? selectedElement.bg
                  : '#1e293b'
              }
              onChange={(e) => updateElement(selectedElement.id, { bg: e.target.value })}
              className="w-6 h-6 bg-transparent border-0 cursor-pointer"
              title="Fill Color"
            />
            <button
              type="button"
              onClick={() => {
                const maxZ = activeSlide.elements.reduce((m, el) => Math.max(m, el.zIndex), 0);
                updateElement(selectedElement.id, { zIndex: maxZ + 1 });
              }}
              className="p-1.5 rounded hover:bg-slate-800"
              title="Bring to Front"
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                updateActiveSlide((s) => ({
                  ...s,
                  elements: s.elements.filter((el) => el.id !== selectedElement.id),
                }));
                setSelectedElId(null);
              }}
              className="p-1.5 rounded text-rose-400 hover:bg-rose-500/20"
              title="Delete element"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Theme, Transition, Present, Export */}
        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          {!readOnly && (
            <>
              <select
                value={
                  SLIDE_THEMES.find((t) => t.bg === activeSlide.background)?.id ?? 'custom'
                }
                onChange={(e) => {
                  const found = SLIDE_THEMES.find((t) => t.id === e.target.value);
                  if (found) updateActiveSlide((s) => ({ ...s, background: found.bg }));
                }}
                className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs"
                title="Slide Background Theme"
              >
                {SLIDE_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
                <option value="custom">Custom Theme</option>
              </select>
              <select
                value={activeSlide.transition}
                onChange={(e) =>
                  updateActiveSlide((s) => ({
                    ...s,
                    transition: e.target.value as SlideTransition,
                  }))
                }
                className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs"
                title="Transition"
              >
                <option value="none">No Transition</option>
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
                <option value="zoom">Zoom</option>
              </select>
              <input
                ref={pptxImportRef}
                type="file"
                accept=".pptx"
                className="hidden"
                onChange={handleImportPptx}
              />
              <button
                type="button"
                onClick={() => pptxImportRef.current?.click()}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
                title="Import PowerPoint .pptx"
              >
                <Upload className="w-3.5 h-3.5" /> Import .pptx
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => exportSlidesToPptx(data, fileName)}
            className="px-2.5 py-1 rounded bg-amber-600/20 border border-amber-500/40 text-amber-300 hover:bg-amber-600/35 flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> .pptx
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
            title="Print / Save PDF"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsPresenting(true)}
            className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
          >
            <Play className="w-3.5 h-3.5" /> Present
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Slide Sorter */}
        <div className="w-52 bg-slate-900/70 border-r border-slate-800 overflow-y-auto p-2.5 space-y-2.5 no-print">
          {data.slides.map((s, idx) => {
            const isActive = s.id === activeSlide.id;
            return (
              <div
                key={s.id}
                onClick={() => {
                  onChange({ ...data, activeSlideId: s.id });
                  setSelectedElId(null);
                  setEditingElId(null);
                }}
                className={`group rounded-lg overflow-hidden border-2 cursor-pointer transition ${
                  isActive
                    ? 'border-amber-400 ring-2 ring-amber-400/25'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <div
                  className="aspect-video relative overflow-hidden"
                  style={{ background: s.background }}
                >
                  <div className="origin-top-left scale-[0.19] w-[960px] h-[540px] pointer-events-none relative">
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
                          borderRadius: el.shapeVariant === 'circle' ? '9999px' : el.borderRadius ?? 4,
                          padding: 6,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {el.text}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between px-2 py-1 bg-slate-950/90 text-[11px]">
                  <span className="truncate text-slate-300 font-medium">
                    {idx + 1}. {s.title}
                  </span>
                  {!readOnly && isActive && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlide(-1);
                        }}
                        className="p-0.5 hover:text-white text-slate-400"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlide(1);
                        }}
                        className="p-0.5 hover:text-white text-slate-400"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateSlide();
                        }}
                        className="p-0.5 hover:text-white text-slate-400"
                        title="Duplicate Slide"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {data.slides.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const remaining = data.slides.filter((sl) => sl.id !== s.id);
                            onChange({
                              ...data,
                              slides: remaining,
                              activeSlideId: remaining[Math.max(0, idx - 1)].id,
                            });
                          }}
                          className="p-0.5 hover:text-rose-400 text-slate-400"
                          title="Delete Slide"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center 16:9 Stage + Speaker Notes */}
        <div className="flex-1 flex flex-col min-w-0 bg-slate-950">
          <div
            ref={stageRef}
            onClick={() => {
              setSelectedElId(null);
              setEditingElId(null);
            }}
            className="flex-1 overflow-auto flex items-center justify-center p-6"
          >
            <div
              className="relative shadow-2xl border border-slate-700/80 rounded-lg overflow-hidden shrink-0"
              style={{
                width: 960 * canvasScale,
                height: 540 * canvasScale,
              }}
            >
              <div
                className="origin-top-left w-[960px] h-[540px] relative"
                style={{
                  transform: `scale(${canvasScale})`,
                  background: activeSlide.background,
                }}
              >
                {[...activeSlide.elements]
                  .sort((a, b) => a.zIndex - b.zIndex)
                  .map((el) => {
                    const isSelected = el.id === selectedElId;
                    const isEditing = el.id === editingElId;
                    return (
                      <div
                        key={el.id}
                        onMouseDown={(e) => startDragElement(el, e)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (!readOnly && el.kind !== 'image') {
                            setSelectedElId(el.id);
                            setEditingElId(el.id);
                          }
                        }}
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
                          fontFamily:
                            el.kind === 'code'
                              ? 'ui-monospace, monospace'
                              : el.fontFamily ?? 'system-ui, sans-serif',
                          fontWeight: el.bold ? 700 : 400,
                          fontStyle: el.italic ? 'italic' : 'normal',
                          textDecoration: el.underline ? 'underline' : 'none',
                          textAlign: el.align ?? 'left',
                          border: el.borderColor
                            ? `${el.borderWidth ?? 1}px solid ${el.borderColor}`
                            : undefined,
                          borderRadius:
                            el.shapeVariant === 'circle'
                              ? '9999px'
                              : el.borderRadius ?? (el.kind === 'code' ? 10 : 4),
                          padding: el.kind === 'code' ? '14px 16px' : '8px 10px',
                          cursor: readOnly ? 'default' : isEditing ? 'text' : 'move',
                        }}
                        className={`group select-none ${
                          isSelected ? 'ring-2 ring-indigo-400 ring-offset-1 ring-offset-transparent' : ''
                        }`}
                      >
                        {el.kind === 'image' && el.imageSrc ? (
                          <img
                            src={el.imageSrc}
                            alt=""
                            draggable={false}
                            className="w-full h-full object-contain pointer-events-none"
                          />
                        ) : isEditing ? (
                          <textarea
                            autoFocus
                            value={el.text ?? ''}
                            onChange={(e) => updateElement(el.id, { text: e.target.value })}
                            onBlur={() => setEditingElId(null)}
                            onMouseDown={(e) => e.stopPropagation()}
                            className="w-full h-full bg-transparent text-inherit resize-none outline-none leading-snug"
                            style={{ textAlign: el.align ?? 'left' }}
                          />
                        ) : (
                          <div
                            className={`w-full h-full whitespace-pre-wrap overflow-hidden ${
                              el.kind === 'shape' ? 'flex items-center justify-center' : ''
                            }`}
                          >
                            {el.text}
                          </div>
                        )}

                        {isSelected && !readOnly && (
                          <div
                            onMouseDown={(e) => startResizeElement(el, e)}
                            className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-indigo-500 border-2 border-white rounded-sm cursor-nwse-resize"
                            title="Drag to resize"
                          />
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Bottom Speaker Notes & Zoom */}
          <div className="border-t border-slate-800 bg-slate-900/80 px-4 py-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 no-print">
            <div className="flex-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Speaker Notes — {activeSlide.title}</span>
                <span>Zoom: {Math.round(canvasScale * 100)}%</span>
              </div>
              <textarea
                readOnly={readOnly}
                rows={2}
                value={activeSlide.notes}
                onChange={(e) => updateActiveSlide((s) => ({ ...s, notes: e.target.value }))}
                placeholder="Click to add speaker notes..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="range"
                min={0.45}
                max={1.2}
                step={0.05}
                value={canvasScale}
                onChange={(e) => setCanvasScale(Number(e.target.value))}
                className="w-24 accent-amber-400"
                title="Canvas Zoom"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
