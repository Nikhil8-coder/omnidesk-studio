import React, { useState } from 'react';
import {
  FileCode2,
  FileSpreadsheet,
  FileText,
  Presentation,
  Upload,
  X,
} from 'lucide-react';
import type { FileModuleKind } from '../../types/workspace';
import { CODE_LANGUAGES } from '../../utils/codeLanguages';

interface NewFileModalProps {
  onCreate: (opts: { kind: FileModuleKind; name: string; folder: string; language?: string }) => void;
  onUploadTrigger: () => void;
  onClose: () => void;
}

export const NewFileModal: React.FC<NewFileModalProps> = ({
  onCreate,
  onUploadTrigger,
  onClose,
}) => {
  const [kind, setKind] = useState<'spreadsheet' | 'slides' | 'document' | 'code'>('spreadsheet');
  const [language, setLanguage] = useState('typescript');
  const [name, setName] = useState('Untitled_Budget.xlsx');
  const [folder, setFolder] = useState('Workspace');

  const selectTemplate = (nextKind: 'spreadsheet' | 'slides' | 'document' | 'code') => {
    setKind(nextKind);
    if (nextKind === 'spreadsheet') setName('Untitled_Workbook.xlsx');
    else if (nextKind === 'slides') setName('Untitled_Presentation.pptx');
    else if (nextKind === 'document') setName('Untitled_Document.docx');
    else setName(`script.${CODE_LANGUAGES.find((l) => l.id === language)?.ext ?? 'ts'}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || 'Untitled';
    onCreate({ kind, name: cleanName, folder: folder.trim() || 'Workspace', language });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-bold text-white">Create New Workspace File</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                ['spreadsheet', 'Excel Workbook', FileSpreadsheet, 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'],
                ['slides', 'PowerPoint Slides', Presentation, 'border-amber-500/50 bg-amber-500/10 text-amber-300'],
                ['document', 'Word Document', FileText, 'border-blue-500/50 bg-blue-500/10 text-blue-300'],
                ['code', 'Code File / App', FileCode2, 'border-violet-500/50 bg-violet-500/10 text-violet-300'],
              ] as const
            ).map(([k, label, Icon, activeCls]) => (
              <button
                key={k}
                type="button"
                onClick={() => selectTemplate(k)}
                className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                  kind === k ? activeCls : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="font-semibold">{label}</span>
              </button>
            ))}
          </div>

          {kind === 'code' && (
            <div>
              <label className="block text-slate-400 mb-1">Programming / Markup Language</label>
              <select
                value={language}
                onChange={(e) => {
                  const lang = e.target.value;
                  setLanguage(lang);
                  const ext = CODE_LANGUAGES.find((l) => l.id === lang)?.ext ?? 'txt';
                  const base = name.replace(/\.[^.]+$/, '') || 'main';
                  setName(`${base}.${ext}`);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
              >
                {CODE_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} (.{l.ext})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-slate-400 mb-1">File Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Folder</label>
            <input
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                onUploadTrigger();
              }}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Import / Media File
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
            >
              Create File
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
