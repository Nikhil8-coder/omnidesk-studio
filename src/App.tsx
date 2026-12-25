import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CopyPlus,
  Download,
  Eye,
  FolderOpen,
  HelpCircle,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { FileModuleKind, WorkspaceFile, WorkspacePayload } from './types/workspace';
import {
  createSeedWorkspaceFiles,
  deleteWorkspaceFile,
  getAllWorkspaceFiles,
  getMediaBlob,
  putMediaBlob,
  saveWorkspaceFile,
} from './storage/workspaceDb';
import { detectFileModule } from './utils/fileDetector';
import { importSpreadsheetFile } from './engines/xlsxAdapter';
import { importPptxFile } from './engines/pptxAdapter';
import { importDocumentFile } from './engines/docxAdapter';
import { generateSampleVideoBlob } from './engines/mediaGenerator';
import {
  createBroadcastSync,
  decodeShareFromHash,
  exportWorkspaceBundleZip,
  fetchServerShare,
  importWorkspaceBundleZip,
} from './engines/shareEngine';
import { SpreadsheetEditor } from './components/spreadsheet/SpreadsheetEditor';
import { SlidesEditor } from './components/slides/SlidesEditor';
import { DocumentEditor } from './components/document/DocumentEditor';
import { CodeIDE } from './components/code/CodeIDE';
import { ImageStudio } from './components/media/ImageStudio';
import { VideoStudio } from './components/media/VideoStudio';
import { AudioStudio } from './components/media/AudioStudio';
import { ShareModal } from './components/layout/ShareModal';
import { CommandPalette, ModuleIcon } from './components/layout/CommandPalette';
import { NewFileModal } from './components/layout/NewFileModal';
import { HelpShortcutsModal } from './components/layout/HelpShortcutsModal';

import { Account } from './components/layout/Account';

export function App() {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [filterKind, setFilterKind] = useState<FileModuleKind | 'all'>('all');
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const zipImportRef = useRef<HTMLInputElement>(null);
  const broadcastRef = useRef<ReturnType<typeof createBroadcastSync> | null>(null);
  const blobUrlsRef = useRef<Record<string, string>>({});
  blobUrlsRef.current = blobUrls;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const ensureBlobUrl = useCallback(async (blobKey: string): Promise<string | null> => {
    if (blobUrlsRef.current[blobKey]) return blobUrlsRef.current[blobKey];
    const blob = await getMediaBlob(blobKey);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    setBlobUrls((prev) => ({ ...prev, [blobKey]: url }));
    return url;
  }, []);

  // Initialize workspace from IndexedDB + check URL Share payload
  useEffect(() => {
    let mounted = true;

    async function init() {
      let existing = await getAllWorkspaceFiles();
      if (existing.length === 0) {
        existing = createSeedWorkspaceFiles();
        for (const f of existing) {
          await saveWorkspaceFile(f);
        }
      }

      // Generate sample demo WebM video in IndexedDB if missing
      const sampleVideoKey = 'sample-video-reel-blob';
      const existingSampleVideo = await getMediaBlob(sampleVideoKey);
      if (!existingSampleVideo) {
        generateSampleVideoBlob(3600).then(async (generated) => {
          if (generated && mounted) {
            await putMediaBlob(sampleVideoKey, generated.blob);
            const url = URL.createObjectURL(generated.blob);
            setBlobUrls((prev) => ({ ...prev, [sampleVideoKey]: url }));
          }
        });
      }

      // Check URL hash (#share=...) or query (?s=id)
      let sharedFile: WorkspaceFile | null = null;
      const fromHash = decodeShareFromHash(window.location.hash);
      if (fromHash) {
        sharedFile = {
          ...fromHash.file,
          id: `shared-${fromHash.file.id}-${Date.now()}`,
          sharedMeta: {
            permission: fromHash.permission,
            originAuthor: fromHash.author,
          },
        };
        if (
          fromHash.embeddedDataUrl &&
          (sharedFile.payload.kind === 'image' ||
            sharedFile.payload.kind === 'video' ||
            sharedFile.payload.kind === 'audio')
        ) {
          sharedFile.payload.data.srcUrl = fromHash.embeddedDataUrl;
        }
      } else {
        const params = new URLSearchParams(window.location.search);
        const sid = params.get('s');
        if (sid) {
          const fromServer = await fetchServerShare(sid);
          if (fromServer) {
            sharedFile = {
              ...fromServer.file,
              id: `shared-${sid}`,
              sharedMeta: {
                permission: fromServer.permission,
                originAuthor: fromServer.author,
                roomId: sid,
              },
            };
          }
        }
      }

      if (!mounted) return;
      const allFiles = sharedFile ? [sharedFile, ...existing] : existing;
      setFiles(allFiles);

      const initialFocus = sharedFile ? sharedFile.id : allFiles[0]?.id ?? null;
      if (initialFocus) {
        setActiveFileId(initialFocus);
        setOpenTabIds([initialFocus]);
      }
      setLoading(false);
    }

    init();

    // Multi-tab real-time sync via BroadcastChannel
    broadcastRef.current = createBroadcastSync('omnidesk-live-sync', (incoming) => {
      setFiles((prev) => {
        const exists = prev.some((f) => f.id === incoming.id);
        if (!exists) return prev;
        return prev.map((f) => (f.id === incoming.id && incoming.updatedAt > f.updatedAt ? incoming : f));
      });
    });

    return () => {
      mounted = false;
      broadcastRef.current?.close();
      Object.values(blobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+S)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCmdPalette((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        notify('Saved to persistent IndexedDB workspace');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notify]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) ?? null,
    [files, activeFileId],
  );

  // Resolve active media file's IndexedDB blob URL if needed
  useEffect(() => {
    if (!activeFile) return;
    if (
      activeFile.payload.kind === 'image' ||
      activeFile.payload.kind === 'video' ||
      activeFile.payload.kind === 'audio'
    ) {
      const bk = activeFile.payload.data.blobKey;
      if (bk) ensureBlobUrl(bk);
    }
  }, [activeFile, ensureBlobUrl]);

  const openFile = useCallback((id: string) => {
    setActiveFileId(id);
    setOpenTabIds((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
  }, []);

  const closeTab = useCallback(
    (id: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setOpenTabIds((tabs) => {
        const next = tabs.filter((t) => t !== id);
        if (activeFileId === id) {
          setActiveFileId(next[next.length - 1] ?? null);
        }
        return next;
      });
    },
    [activeFileId],
  );

  const updateActivePayload = useCallback(
    (nextPayload: WorkspacePayload) => {
      if (!activeFile) return;
      if (activeFile.sharedMeta?.permission === 'view') return;
      const updated: WorkspaceFile = {
        ...activeFile,
        updatedAt: Date.now(),
        payload: nextPayload,
      };
      setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      saveWorkspaceFile(updated).catch(() => {});
      broadcastRef.current?.broadcast(updated);
    },
    [activeFile],
  );

  const addAndOpenFile = useCallback(
    async (file: WorkspaceFile) => {
      await saveWorkspaceFile(file);
      setFiles((prev) => [file, ...prev]);
      openFile(file.id);
    },
    [openFile],
  );

  const handleCreateNewFile = async (opts: {
    kind: FileModuleKind;
    name: string;
    folder: string;
    language?: string;
  }) => {
    const now = Date.now();
    const id = `file-${now}-${Math.random().toString(36).slice(2, 6)}`;
    let payload: WorkspacePayload;

    if (opts.kind === 'spreadsheet') {
      payload = {
        kind: 'spreadsheet',
        data: {
          activeSheetId: 'sheet-1',
          sheets: [
            {
              id: 'sheet-1',
              name: 'Sheet1',
              cells: {
                A1: { raw: 'Item', style: { bold: true, bg: '#1e293b', color: '#f8fafc' } },
                B1: { raw: 'Value', style: { bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' } },
              },
              colWidths: { 0: 180, 1: 140 },
              rowHeights: {},
              frozenRows: 1,
              charts: [],
            },
          ],
        },
      };
    } else if (opts.kind === 'slides') {
      payload = {
        kind: 'slides',
        data: {
          themeId: 'midnight',
          activeSlideId: 'slide-1',
          slides: [
            {
              id: 'slide-1',
              title: 'Title Slide',
              background: '#090d1a',
              transition: 'fade',
              notes: '',
              elements: [
                {
                  id: `el-${now}-1`,
                  kind: 'text',
                  x: 80,
                  y: 170,
                  w: 800,
                  h: 96,
                  zIndex: 1,
                  text: opts.name.replace(/\.[^.]+$/, ''),
                  fontSize: 44,
                  bold: true,
                  color: '#f8fafc',
                  align: 'center',
                },
                {
                  id: `el-${now}-2`,
                  kind: 'text',
                  x: 160,
                  y: 280,
                  w: 640,
                  h: 60,
                  zIndex: 2,
                  text: 'Created with OmniDesk Studio',
                  fontSize: 20,
                  color: '#94a3b8',
                  align: 'center',
                },
              ],
            },
          ],
        },
      };
    } else if (opts.kind === 'document') {
      payload = {
        kind: 'document',
        data: {
          pageView: true,
          html: `<h1>${opts.name.replace(/\.[^.]+$/, '')}</h1><p>Start writing your document here...</p>`,
        },
      };
    } else {
      const lang = opts.language ?? 'typescript';
      const starter =
        lang === 'html'
          ? '<!DOCTYPE html>\n<html>\n<body>\n  <h1>Hello OmniDesk</h1>\n</body>\n</html>'
          : lang === 'json'
            ? '{\n  "hello": "world"\n}'
            : lang === 'markdown'
              ? `# ${opts.name}\n\nStart writing markdown...`
              : `// ${opts.name}\nconsole.log("Hello from ${opts.name}");\n`;
      payload = {
        kind: 'code',
        data: { code: starter, language: lang, viewerMode: 'split' },
      };
    }

    await addAndOpenFile({
      id,
      name: opts.name,
      folder: opts.folder,
      kind: opts.kind,
      createdAt: now,
      updatedAt: now,
      payload,
    });
    notify(`Created ${opts.name}`);
  };

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      for (const rawFile of Array.from(fileList)) {
        const detected = detectFileModule(rawFile.name, rawFile.type);
        const now = Date.now();
        const id = `imp-${now}-${Math.random().toString(36).slice(2, 6)}`;

        try {
          if (detected.kind === 'spreadsheet') {
            const sheetData = await importSpreadsheetFile(rawFile);
            await addAndOpenFile({
              id,
              name: rawFile.name,
              folder: 'Imported',
              kind: 'spreadsheet',
              createdAt: now,
              updatedAt: now,
              payload: { kind: 'spreadsheet', data: sheetData },
            });
          } else if (detected.kind === 'slides') {
            const slidesData = await importPptxFile(rawFile);
            await addAndOpenFile({
              id,
              name: rawFile.name,
              folder: 'Imported',
              kind: 'slides',
              createdAt: now,
              updatedAt: now,
              payload: { kind: 'slides', data: slidesData },
            });
          } else if (detected.kind === 'document') {
            const docData = await importDocumentFile(rawFile);
            await addAndOpenFile({
              id,
              name: rawFile.name,
              folder: 'Imported',
              kind: 'document',
              createdAt: now,
              updatedAt: now,
              payload: { kind: 'document', data: docData },
            });
          } else if (detected.kind === 'image' || detected.kind === 'video' || detected.kind === 'audio') {
            const blobKey = `blob-${id}`;
            await putMediaBlob(blobKey, rawFile);
            const url = URL.createObjectURL(rawFile);
            setBlobUrls((prev) => ({ ...prev, [blobKey]: url }));
            await addAndOpenFile({
              id,
              name: rawFile.name,
              folder: 'Media Library',
              kind: detected.kind,
              createdAt: now,
              updatedAt: now,
              payload: {
                kind: detected.kind,
                data: {
                  fileName: rawFile.name,
                  mimeType: detected.mimeType,
                  blobKey,
                  sizeBytes: rawFile.size,
                },
              },
            });
          } else {
            const text = await rawFile.text();
            await addAndOpenFile({
              id,
              name: rawFile.name,
              folder: 'Code Lab',
              kind: 'code',
              createdAt: now,
              updatedAt: now,
              payload: {
                kind: 'code',
                data: {
                  code: text,
                  language: detected.language ?? 'plaintext',
                  viewerMode: 'split',
                },
              },
            });
          }
          notify(`Imported ${rawFile.name}`);
        } catch (err) {
          notify(`Failed to import ${rawFile.name}: ${err instanceof Error ? err.message : 'Error'}`);
        }
      }
    },
    [addAndOpenFile, notify],
  );

  const handleForkSharedCopy = async () => {
    if (!activeFile) return;
    const now = Date.now();
    const forked: WorkspaceFile = {
      ...JSON.parse(JSON.stringify(activeFile)),
      id: `fork-${now}`,
      name: activeFile.name.includes('(Copy)') ? activeFile.name : `${activeFile.name} (Copy)`,
      folder: 'Shared Copies',
      createdAt: now,
      updatedAt: now,
      sharedMeta: undefined,
    };
    await addAndOpenFile(forked);
    notify('Saved an editable copy to your workspace!');
  };

  const handleResetDemoWorkspace = async () => {
    if (!window.confirm('Restore default demo files into your workspace? Your uploaded files remain safe.')) {
      return;
    }
    const seeds = createSeedWorkspaceFiles();
    for (const s of seeds) {
      await saveWorkspaceFile(s);
    }
    const all = await getAllWorkspaceFiles();
    setFiles(all);
    if (all[0]) openFile(all[0].id);
    notify('Demo files restored!');
  };

  const handleDeleteFile = async (f: WorkspaceFile, e: React.MouseEvent) => {
    e.stopPropagation();
    const blobKey =
      f.payload.kind === 'image' || f.payload.kind === 'video' || f.payload.kind === 'audio'
        ? f.payload.data.blobKey
        : undefined;
    await deleteWorkspaceFile(f.id, blobKey);
    setFiles((prev) => prev.filter((item) => item.id !== f.id));
    closeTab(f.id);
    notify(`Deleted ${f.name}`);
  };

  const resolveBlobDataUrl = async (f: WorkspaceFile): Promise<string | undefined> => {
    if (f.payload.kind !== 'image' && f.payload.kind !== 'video' && f.payload.kind !== 'audio') {
      return undefined;
    }
    let blob: Blob | null = null;
    if (f.payload.data.blobKey) {
      blob = await getMediaBlob(f.payload.data.blobKey);
    } else if (f.payload.data.srcUrl) {
      try {
        const res = await fetch(f.payload.data.srcUrl);
        blob = await res.blob();
      } catch {
        blob = null;
      }
    }
    if (!blob || blob.size > 400_000) return undefined;
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob!);
    });
  };

  const filteredFiles = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    return files.filter((f) => {
      if (filterKind !== 'all' && f.kind !== filterKind) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.folder.toLowerCase().includes(q);
    });
  }, [files, filterKind, sidebarQuery]);

  const isReadOnly = activeFile?.sharedMeta?.permission === 'view';

  const resolvedMediaUrl = useMemo(() => {
    if (!activeFile) return '';
    if (
      activeFile.payload.kind === 'image' ||
      activeFile.payload.kind === 'video' ||
      activeFile.payload.kind === 'audio'
    ) {
      const bk = activeFile.payload.data.blobKey;
      if (bk && blobUrls[bk]) return blobUrls[bk];
      return activeFile.payload.data.srcUrl ?? '';
    }
    return '';
  }, [activeFile, blobUrls]);

  return (
    <div
      className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files?.length) {
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden File Pickers */}
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={zipImportRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const imported = await importWorkspaceBundleZip(f, putMediaBlob);
            for (const item of imported) await saveWorkspaceFile(item);
            const all = await getAllWorkspaceFiles();
            setFiles(all);
            if (imported[0]) openFile(imported[0].id);
            notify(`Imported ${imported.length} files from workspace bundle!`);
          } catch (err) {
            notify(err instanceof Error ? err.message : 'Invalid workspace ZIP');
          }
          e.target.value = '';
        }}
      />

      {/* Top Application Header */}
      <header className="h-12 px-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 no-print">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((s) => !s)}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300"
            title="Toggle Workspace Explorer"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4 hidden sm:block" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 hidden sm:block" />
            )}
            <Menu className="w-4 h-4 sm:hidden" />
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <img src="./favicon.svg" alt="OmniDesk" className="w-6 h-6" />
            <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent hidden sm:inline">
              OmniDesk Studio
            </span>
          </div>

          {activeFile && (
            <div className="flex items-center gap-2 pl-2 ml-1 border-l border-slate-800 min-w-0">
              <ModuleIcon kind={activeFile.kind} />
              {renamingId === activeFile.id ? (
                <input
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={() => {
                    const clean = renameText.trim() || activeFile.name;
                    const updated = { ...activeFile, name: clean, updatedAt: Date.now() };
                    setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
                    saveWorkspaceFile(updated).catch(() => {});
                    setRenamingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  className="bg-slate-950 border border-indigo-500 rounded px-2 py-0.5 text-xs text-white outline-none"
                />
              ) : (
                <span
                  onDoubleClick={() => {
                    if (isReadOnly) return;
                    setRenamingId(activeFile.id);
                    setRenameText(activeFile.name);
                  }}
                  className="text-xs font-semibold text-slate-200 truncate max-w-[200px] sm:max-w-xs cursor-text"
                  title="Double-click to rename"
                >
                  {activeFile.name}
                </span>
              )}

              {activeFile.sharedMeta && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 flex items-center gap-1 shrink-0">
                  {isReadOnly ? (
                    <>
                      <Eye className="w-3 h-3" /> Read-Only Share
                    </>
                  ) : (
                    'Shared Copy'
                  )}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isReadOnly && (
            <button
              type="button"
              onClick={handleForkSharedCopy}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <CopyPlus className="w-3.5 h-3.5" /> Save Editable Copy
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCmdPalette(true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1.5"
            title="Command Palette (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Search</span>
            <kbd className="hidden lg:inline px-1 py-0.2 bg-slate-900 rounded text-[10px] text-slate-400">
              Ctrl+K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">New</span>
          </button>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1"
            title="Open / Upload local file (Excel, PPTX, DOCX, Code, Image, Video, Audio)"
          >
            <Upload className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Open File</span>
          </button>
          {activeFile && (
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/35 text-xs font-semibold flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
          )}
          <Account
            file={activeFile}
            onSave={(text) => {
              const now = Date.now();
              const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
              addAndOpenFile({ id: `ai-${now}`, name: 'AI draft.docx', folder: 'AI', kind: 'document', createdAt: now, updatedAt: now,
                payload: { kind: 'document', data: { pageView: true, html: `<p>${esc.replace(/\n/g, '<br>')}</p>` } } });
            }}
          />
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
            title="Shortcuts & Help"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Explorer Sidebar */}
        {sidebarOpen && (
          <aside className="w-64 bg-slate-900/95 border-r border-slate-800 flex flex-col shrink-0 z-20 max-sm:absolute max-sm:inset-y-0 max-sm:left-0 no-print">
            <div className="p-2.5 space-y-2 border-b border-slate-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  value={sidebarQuery}
                  onChange={(e) => setSidebarQuery(e.target.value)}
                  placeholder="Filter files..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap gap-1 text-[10px]">
                {(
                  [
                    ['all', 'All'],
                    ['spreadsheet', 'Excel'],
                    ['slides', 'Slides'],
                    ['document', 'Docs'],
                    ['code', 'Code'],
                    ['image', 'Img'],
                    ['video', 'Video'],
                    ['audio', 'Audio'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterKind(k)}
                    className={`px-2 py-0.5 rounded-md border transition ${
                      filterKind === k
                        ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredFiles.length === 0 ? (
                <div className="text-center py-8 px-3 text-xs text-slate-500">
                  No matching files. Drag &amp; drop files here or click + New.
                </div>
              ) : (
                filteredFiles.map((f) => {
                  const isActive = f.id === activeFileId;
                  return (
                    <div
                      key={f.id}
                      onClick={() => openFile(f.id)}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition ${
                        isActive
                          ? 'bg-indigo-600/20 border border-indigo-500/40 text-white'
                          : 'hover:bg-slate-800/70 text-slate-300 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ModuleIcon kind={f.kind} className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{f.name}</div>
                          <div className="text-[10px] text-slate-500 truncate">{f.folder}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteFile(f, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                        title="Delete file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Bundle Export / Import / Restore */}
            <div className="p-2.5 border-t border-slate-800 space-y-1.5 text-[11px]">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => exportWorkspaceBundleZip(files, getMediaBlob)}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-1"
                  title="Export entire workspace as .zip"
                >
                  <Archive className="w-3.5 h-3.5 text-indigo-400" /> Backup .zip
                </button>
                <button
                  type="button"
                  onClick={() => zipImportRef.current?.click()}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-1"
                  title="Import OmniDesk .zip workspace"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-emerald-400" /> Load .zip
                </button>
              </div>
              <button
                type="button"
                onClick={handleResetDemoWorkspace}
                className="w-full px-2 py-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Restore Demo Samples
              </button>
            </div>
          </aside>
        )}

        {/* Right Editor Stage */}
        <main className="flex-1 flex flex-col min-w-0 bg-slate-950">
          {/* Open Tabs Strip */}
          {openTabIds.length > 0 && (
            <div className="flex items-center gap-1 px-2 py-1 bg-slate-900/60 border-b border-slate-800 overflow-x-auto shrink-0 no-print">
              {openTabIds.map((tid) => {
                const f = files.find((item) => item.id === tid);
                if (!f) return null;
                const isActive = tid === activeFileId;
                return (
                  <div
                    key={tid}
                    onClick={() => setActiveFileId(tid)}
                    className={`group flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs cursor-pointer shrink-0 max-w-[200px] border transition ${
                      isActive
                        ? 'bg-slate-950 border-slate-700 text-white font-medium'
                        : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                    }`}
                  >
                    <ModuleIcon kind={f.kind} className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{f.name}</span>
                    <button
                      type="button"
                      onClick={(e) => closeTab(tid, e)}
                      className="opacity-50 group-hover:opacity-100 hover:text-rose-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Module Surface */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {loading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                Initializing OmniDesk Studio Workspace...
              </div>
            ) : !activeFile ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-4">
                <img src="./favicon.svg" alt="OmniDesk" className="w-16 h-16 opacity-90" />
                <h1 className="text-xl font-bold text-white">Welcome to OmniDesk Studio</h1>
                <p className="text-sm text-slate-400 max-w-md">
                  Select any sample file on the left, create a new Spreadsheet, Presentation, Document, or Code file, or drag &amp; drop any file right into the window.
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  <button
                    type="button"
                    onClick={() => setShowNewModal(true)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Create New File
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4 rotate-180" /> Open Local File
                  </button>
                </div>
              </div>
            ) : activeFile.payload.kind === 'spreadsheet' ? (
              <SpreadsheetEditor
                key={activeFile.id}
                data={activeFile.payload.data}
                fileName={activeFile.name}
                readOnly={isReadOnly}
                onChange={(next) => updateActivePayload({ kind: 'spreadsheet', data: next })}
              />
            ) : activeFile.payload.kind === 'slides' ? (
              <SlidesEditor
                key={activeFile.id}
                data={activeFile.payload.data}
                fileName={activeFile.name}
                readOnly={isReadOnly}
                onChange={(next) => updateActivePayload({ kind: 'slides', data: next })}
              />
            ) : activeFile.payload.kind === 'document' ? (
              <DocumentEditor
                key={activeFile.id}
                data={activeFile.payload.data}
                fileName={activeFile.name}
                readOnly={isReadOnly}
                onChange={(next) => updateActivePayload({ kind: 'document', data: next })}
              />
            ) : activeFile.payload.kind === 'code' ? (
              <CodeIDE
                key={activeFile.id}
                data={activeFile.payload.data}
                fileName={activeFile.name}
                readOnly={isReadOnly}
                onChange={(next) => updateActivePayload({ kind: 'code', data: next })}
              />
            ) : activeFile.payload.kind === 'image' ? (
              <ImageStudio
                key={activeFile.id}
                data={activeFile.payload.data}
                resolvedUrl={resolvedMediaUrl}
                readOnly={isReadOnly}
                onChange={(next) => updateActivePayload({ kind: 'image', data: next })}
              />
            ) : activeFile.payload.kind === 'video' ? (
              <VideoStudio
                key={activeFile.id}
                data={activeFile.payload.data}
                resolvedUrl={resolvedMediaUrl}
                onCaptureFrameToWorkspace={async (dataUrl, snapName) => {
                  const res = await fetch(dataUrl);
                  const blob = await res.blob();
                  const now = Date.now();
                  const id = `snap-${now}`;
                  const blobKey = `blob-${id}`;
                  await putMediaBlob(blobKey, blob);
                  const objUrl = URL.createObjectURL(blob);
                  setBlobUrls((prev) => ({ ...prev, [blobKey]: objUrl }));
                  await addAndOpenFile({
                    id,
                    name: snapName,
                    folder: 'Media Library',
                    kind: 'image',
                    createdAt: now,
                    updatedAt: now,
                    payload: {
                      kind: 'image',
                      data: {
                        fileName: snapName,
                        mimeType: 'image/png',
                        blobKey,
                        sizeBytes: blob.size,
                      },
                    },
                  });
                }}
              />
            ) : (
              <AudioStudio
                key={activeFile.id}
                data={activeFile.payload.data}
                resolvedUrl={resolvedMediaUrl}
              />
            )}
          </div>
        </main>
      </div>

      {/* Drag & Drop Global Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-indigo-950/85 backdrop-blur-sm border-4 border-dashed border-indigo-400 flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-16 h-16 text-indigo-300 mb-3 animate-bounce" />
          <div className="text-xl font-bold text-white">Drop Files to Open in OmniDesk Studio</div>
          <p className="text-sm text-indigo-200 mt-1">
            Supports .xlsx, .csv, .pptx, .docx, .md, code files, images, videos, and audio
          </p>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-slate-900 border border-indigo-500/50 text-xs font-medium text-white shadow-2xl">
          {toast}
        </div>
      )}

      {/* Modals */}
      {showShareModal && activeFile && (
        <ShareModal
          file={activeFile}
          onClose={() => setShowShareModal(false)}
          onResolveBlobDataUrl={resolveBlobDataUrl}
        />
      )}
      {showCmdPalette && (
        <CommandPalette
          files={files}
          onSelectFile={openFile}
          onNewFile={() => setShowNewModal(true)}
          onShareActive={() => activeFile && setShowShareModal(true)}
          onClose={() => setShowCmdPalette(false)}
        />
      )}
      {showNewModal && (
        <NewFileModal
          onCreate={handleCreateNewFile}
          onUploadTrigger={() => uploadInputRef.current?.click()}
          onClose={() => setShowNewModal(false)}
        />
      )}
      {showHelpModal && <HelpShortcutsModal onClose={() => setShowHelpModal(false)} />}
    </div>
  );
}

export default App;
