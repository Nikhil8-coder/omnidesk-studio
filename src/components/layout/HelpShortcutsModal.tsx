import React from 'react';
import { Keyboard, X } from 'lucide-react';

export const HelpShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const sections = [
    {
      title: 'Workspace Navigation',
      items: [
        ['Ctrl / Cmd + K', 'Open Command Palette (jump to any file)'],
        ['Drag & Drop File', 'Import .xlsx, .csv, .pptx, .docx, code, images, videos, audio'],
      ],
    },
    {
      title: 'Spreadsheet (Excel)',
      items: [
        ['Arrow Keys / Tab / Enter', 'Navigate and commit cell values'],
        ['Shift + Click / Drag', 'Select cell range for SUM / AVG / Chart'],
        ['Ctrl + C / Ctrl + V', 'Copy / Paste multi-cell TSV (Excel compatible)'],
        ['Ctrl + Z / Ctrl + Y', 'Undo / Redo edits'],
        ['Ctrl + F', 'Find & Replace across cells'],
      ],
    },
    {
      title: 'Presentation (Slides)',
      items: [
        ['Double-Click Element', 'Edit text or code inline'],
        ['Drag Corner Handle', 'Resize selected slide element'],
        ['Space / Arrows (Present)', 'Next / Previous slide'],
        ['L / N (Present)', 'Toggle Laser Pointer / Speaker Notes'],
      ],
    },
    {
      title: 'Code IDE & Media',
      items: [
        ['Ctrl + F (Code)', 'Open CodeMirror search & replace'],
        ['Mouse Wheel (Image)', 'Zoom in / out smoothly'],
        ['Frame Snapshot (Video)', 'Capture current video frame as PNG to workspace'],
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Keyboard className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-bold text-white">OmniDesk Studio Guide &amp; Shortcuts</h2>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[75vh] overflow-y-auto text-xs">
          {sections.map((sec) => (
            <div key={sec.title} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <h3 className="font-semibold text-indigo-300">{sec.title}</h3>
              <div className="space-y-1.5">
                {sec.items.map(([key, desc]) => (
                  <div key={key} className="flex items-start justify-between gap-2">
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono text-[10px] shrink-0">
                      {key}
                    </kbd>
                    <span className="text-slate-400 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
