import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Plus,
  Presentation,
  Search,
  Share2,
  X,
} from 'lucide-react';
import type { FileModuleKind, WorkspaceFile } from '../../types/workspace';

interface CommandPaletteProps {
  files: WorkspaceFile[];
  onSelectFile: (id: string) => void;
  onNewFile: () => void;
  onShareActive: () => void;
  onClose: () => void;
}

export function ModuleIcon({ kind, className = 'w-4 h-4' }: { kind: FileModuleKind; className?: string }) {
  switch (kind) {
    case 'spreadsheet':
      return <FileSpreadsheet className={`${className} text-emerald-400`} />;
    case 'slides':
      return <Presentation className={`${className} text-amber-400`} />;
    case 'document':
      return <FileText className={`${className} text-blue-400`} />;
    case 'code':
      return <FileCode2 className={`${className} text-violet-400`} />;
    case 'image':
      return <ImageIcon className={`${className} text-pink-400`} />;
    case 'video':
      return <Film className={`${className} text-cyan-400`} />;
    case 'audio':
      return <Music className={`${className} text-rose-400`} />;
  }
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  files,
  onSelectFile,
  onNewFile,
  onShareActive,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.folder.toLowerCase().includes(q) ||
        f.kind.toLowerCase().includes(q),
    );
  }, [files, query]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-800">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any spreadsheet, deck, doc, code file, or media..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
            Quick Actions
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNewFile();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-800 text-xs text-slate-200"
          >
            <Plus className="w-4 h-4 text-indigo-400" /> Create New File (Excel, Slides, Doc, Code)
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onShareActive();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-800 text-xs text-slate-200"
          >
            <Share2 className="w-4 h-4 text-emerald-400" /> Share Active File Link / QR Code
          </button>

          <div className="px-2 pt-2 pb-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
            Workspace Files ({filtered.length})
          </div>
          {filtered.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                onSelectFile(f.id);
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-800 text-left text-xs"
            >
              <span className="flex items-center gap-2.5 text-slate-100 truncate">
                <ModuleIcon kind={f.kind} />
                <span className="truncate">{f.name}</span>
              </span>
              <span className="text-[11px] text-slate-500 shrink-0 ml-2">{f.folder}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
