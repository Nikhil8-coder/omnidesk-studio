import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { oneDark } from '@codemirror/theme-one-dark';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { transform as sucraseTransform } from 'sucrase';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Columns,
  Copy,
  Download,
  Eye,
  FileCode2,
  GitCompare,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  WrapText,
} from 'lucide-react';
import type { CodeData, CodeViewerMode } from '../../types/workspace';
import { CODE_LANGUAGES, getLanguageSpec } from '../../utils/codeLanguages';
import { computeLineDiff } from '../../utils/diffEngine';
import { triggerDownload } from '../../engines/xlsxAdapter';

interface CodeIDEProps {
  data: CodeData;
  fileName: string;
  readOnly?: boolean;
  onChange: (next: CodeData) => void;
}

interface ConsoleEntry {
  level: 'log' | 'warn' | 'error' | 'info';
  text: string;
}

const JsonTreeNode: React.FC<{ label?: string; value: unknown; depth?: number }> = ({
  label,
  value,
  depth = 0,
}) => {
  const [open, setOpen] = useState(depth < 2);
  const isObj = value !== null && typeof value === 'object';
  const isArr = Array.isArray(value);

  if (!isObj) {
    const valColor =
      typeof value === 'string'
        ? 'text-emerald-300'
        : typeof value === 'number'
          ? 'text-amber-300'
          : typeof value === 'boolean'
            ? 'text-sky-300'
            : 'text-slate-400';
    return (
      <div className="pl-4 py-0.5 font-mono text-xs flex items-start gap-1.5">
        {label !== undefined && <span className="text-indigo-300">&quot;{label}&quot;:</span>}
        <span className={valColor}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  const entries = isArr
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div className="pl-3 font-mono text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 py-0.5 hover:bg-slate-800/60 rounded px-1 text-left"
      >
        {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
        {label !== undefined && <span className="text-indigo-300">&quot;{label}&quot;:</span>}
        <span className="text-slate-400">
          {isArr ? `Array(${entries.length})` : `Object{${entries.length}}`}
        </span>
      </button>
      {open && (
        <div className="border-l border-slate-800 ml-2 pl-1">
          {entries.map(([k, v]) => (
            <JsonTreeNode key={k} label={isArr ? undefined : k} value={v} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

export const CodeIDE: React.FC<CodeIDEProps> = ({
  data,
  fileName,
  readOnly = false,
  onChange,
}) => {
  const editorHostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompRef = useRef(new Compartment());
  const themeCompRef = useRef(new Compartment());
  const wrapCompRef = useRef(new Compartment());
  const roCompRef = useRef(new Compartment());
  const latestDataRef = useRef(data);
  latestDataRef.current = data;

  const [darkTheme, setDarkTheme] = useState(true);
  const [wordWrap, setWordWrap] = useState(true);
  const [fontSize, setFontSize] = useState(14);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [copied, setCopied] = useState(false);
  const [diffMode, setDiffMode] = useState(false);
  const [baselineCode, setBaselineCode] = useState<string>(() => data.compareCode ?? data.code);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);

  const langSpec = useMemo(() => getLanguageSpec(data.language), [data.language]);
  const viewerMode: CodeViewerMode = data.viewerMode ?? (langSpec.supportsPreview ? 'split' : 'editor');

  const setViewerMode = (mode: CodeViewerMode) => {
    setDiffMode(false);
    onChange({ ...data, viewerMode: mode });
  };

  // Initialize CodeMirror 6 instance once per mount
  useEffect(() => {
    if (!editorHostRef.current) return;

    const state = EditorState.create({
      doc: data.code,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        langCompRef.current.of(langSpec.loadExtension()),
        themeCompRef.current.of(darkTheme ? oneDark : []),
        wrapCompRef.current.of(wordWrap ? EditorView.lineWrapping : []),
        roCompRef.current.of(EditorState.readOnly.of(readOnly)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const nextCode = update.state.doc.toString();
            onChange({ ...latestDataRef.current, code: nextCode });
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const lineObj = update.state.doc.lineAt(head);
            setCursorPos({ line: lineObj.number, col: head - lineObj.from + 1 });
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: editorHostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally mount/unmount cleanly per editor mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external code updates (e.g. file switch or formatting)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== data.code) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: data.code },
      });
    }
  }, [data.code]);

  // Reconfigure compartments dynamically
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: langCompRef.current.reconfigure(langSpec.loadExtension()),
    });
  }, [langSpec]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompRef.current.reconfigure(darkTheme ? oneDark : []),
    });
  }, [darkTheme]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: wrapCompRef.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
    });
  }, [wordWrap]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: roCompRef.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  // Run JS / TS / JSX inside an isolated Blob Worker
  const handleRunJsTs = useCallback(() => {
    setRunning(true);
    setConsoleLogs([]);
    if (viewerMode === 'editor') {
      onChange({ ...data, viewerMode: 'split' });
    }

    try {
      const transformed = sucraseTransform(data.code, {
        transforms: ['typescript', 'jsx'],
        jsxPragma: 'React.createElement',
      }).code;

      const workerCode = `
        const serialize = (val) => {
          if (typeof val === 'string') return val;
          try { return JSON.stringify(val, null, 2); } catch { return String(val); }
        };
        const emit = (level, args) => {
          self.postMessage({ type: 'log', level, text: args.map(serialize).join(' ') });
        };
        const console = {
          log: (...a) => emit('log', a),
          info: (...a) => emit('info', a),
          warn: (...a) => emit('warn', a),
          error: (...a) => emit('error', a),
          table: (d) => emit('log', [d]),
        };
        self.onmessage = () => {
          const t0 = performance.now();
          try {
            const fn = new Function('console', ${JSON.stringify(transformed)});
            const res = fn(console);
            if (res !== undefined) emit('info', ['Return =>', res]);
            self.postMessage({ type: 'done', ms: (performance.now() - t0).toFixed(2) });
          } catch (err) {
            emit('error', [err && err.stack ? err.stack : String(err)]);
            self.postMessage({ type: 'done', ms: (performance.now() - t0).toFixed(2) });
          }
        };
      `;

      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      const worker = new Worker(workerUrl);

      const timer = setTimeout(() => {
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        setConsoleLogs((prev) => [
          ...prev,
          { level: 'error', text: 'Execution timed out after 5000ms.' },
        ]);
        setRunning(false);
      }, 5000);

      worker.onmessage = (e) => {
        if (e.data.type === 'log') {
          setConsoleLogs((prev) => [...prev, { level: e.data.level, text: e.data.text }]);
        } else if (e.data.type === 'done') {
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(workerUrl);
          setConsoleLogs((prev) => [
            ...prev,
            { level: 'info', text: `✓ Finished in ${e.data.ms} ms` },
          ]);
          setRunning(false);
        }
      };

      worker.onerror = (err) => {
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        setConsoleLogs((prev) => [...prev, { level: 'error', text: err.message }]);
        setRunning(false);
      };

      worker.postMessage('run');
    } catch (err) {
      setConsoleLogs([
        {
          level: 'error',
          text: `Transpile error: ${err instanceof Error ? err.message : String(err)}`,
        },
      ]);
      setRunning(false);
    }
  }, [data, onChange, viewerMode]);

  // Listen to sandboxed HTML iframe console posts
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.source === 'omnidesk-html-sandbox') {
        setConsoleLogs((prev) => [
          ...prev.slice(-100),
          { level: e.data.level ?? 'log', text: String(e.data.text ?? '') },
        ]);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const sandboxedHtmlDoc = useMemo(() => {
    if (langSpec.previewKind !== 'html') return '';
    const bridge = `<script>
      (function(){
        const send = (level, args) => {
          try {
            window.parent.postMessage({
              source: 'omnidesk-html-sandbox',
              level,
              text: Array.from(args).map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')
            }, '*');
          } catch {}
        };
        ['log','warn','error','info'].forEach(l => {
          const orig = console[l];
          console[l] = function(){ send(l, arguments); orig && orig.apply(console, arguments); };
        });
        window.onerror = function(msg, url, line){ send('error', [msg + ' (line ' + line + ')']); };
      })();
    </script>`;
    if (/<head[^>]*>/i.test(data.code)) {
      return data.code.replace(/<head([^>]*)>/i, `<head$1>${bridge}`);
    }
    return `${bridge}${data.code}`;
  }, [data.code, langSpec.previewKind]);

  const parsedMarkdownHtml = useMemo(() => {
    if (langSpec.previewKind !== 'markdown') return '';
    return DOMPurify.sanitize(marked.parse(data.code, { async: false }) as string);
  }, [data.code, langSpec.previewKind]);

  const parsedJson = useMemo(() => {
    if (langSpec.previewKind !== 'json') return null;
    try {
      return { ok: true as const, value: JSON.parse(data.code) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [data.code, langSpec.previewKind]);

  const diffLines = useMemo(() => {
    if (!diffMode) return [];
    return computeLineDiff(baselineCode, data.code);
  }, [diffMode, baselineCode, data.code]);

  const lineCount = useMemo(() => data.code.split('\n').length, [data.code]);

  const formatJson = (pretty: boolean) => {
    if (readOnly || !parsedJson?.ok) return;
    onChange({
      ...data,
      code: pretty ? JSON.stringify(parsedJson.value, null, 2) : JSON.stringify(parsedJson.value),
    });
  };

  const renderPreviewPane = () => {
    if (diffMode) {
      return (
        <div className="h-full flex flex-col bg-slate-950">
          <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <GitCompare className="w-4 h-4" /> Diff Comparison vs Snapshot
            </span>
            <button
              type="button"
              onClick={() => setBaselineCode(data.code)}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              Reset Baseline to Current
            </button>
          </div>
          <div className="flex-1 overflow-auto font-mono text-xs p-2">
            {diffLines.map((line, idx) => (
              <div
                key={idx}
                className={`flex items-start px-2 py-0.5 whitespace-pre-wrap ${
                  line.type === 'add'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : line.type === 'remove'
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'text-slate-400'
                }`}
              >
                <span className="w-8 shrink-0 text-slate-500 select-none">
                  {line.leftLineNo ?? ''}
                </span>
                <span className="w-8 shrink-0 text-slate-500 select-none">
                  {line.rightLineNo ?? ''}
                </span>
                <span className="w-4 shrink-0 select-none">
                  {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                </span>
                <span className="flex-1">{line.text}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (langSpec.previewKind === 'html') {
      return (
        <div className="h-full flex flex-col bg-slate-950">
          <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-orange-300">Sandboxed Live HTML Preview</span>
            <button
              type="button"
              onClick={() => {
                setConsoleLogs([]);
                setPreviewNonce((n) => n + 1);
              }}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Reload
            </button>
          </div>
          <iframe
            key={previewNonce}
            title="HTML Sandbox Preview"
            sandbox="allow-scripts"
            srcDoc={sandboxedHtmlDoc}
            className="flex-1 w-full bg-white border-0"
          />
          <div className="h-32 bg-slate-950 border-t border-slate-800 flex flex-col">
            <div className="px-3 py-1 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <Terminal className="w-3.5 h-3.5" /> Console ({consoleLogs.length})
              </span>
              <button
                type="button"
                onClick={() => setConsoleLogs([])}
                className="hover:text-white flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 font-mono text-xs space-y-1">
              {consoleLogs.length === 0 ? (
                <div className="text-slate-500">Console output from the preview appears here.</div>
              ) : (
                consoleLogs.map((log, i) => (
                  <div
                    key={i}
                    className={
                      log.level === 'error'
                        ? 'text-rose-400'
                        : log.level === 'warn'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }
                  >
                    &gt; {log.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      );
    }

    if (langSpec.previewKind === 'js') {
      return (
        <div className="h-full flex flex-col bg-slate-950">
          <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-300 flex items-center gap-1.5">
              <Terminal className="w-4 h-4" /> Isolated Worker Output ({langSpec.label})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRunJsTs}
                disabled={running}
                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
              >
                <Play className="w-3 h-3" /> {running ? 'Running...' : 'Run'}
              </button>
              <button
                type="button"
                onClick={() => setConsoleLogs([])}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1.5">
            {consoleLogs.length === 0 ? (
              <div className="text-slate-500">
                Click <strong className="text-emerald-400">Run JS/TS</strong> to transpile and execute in a sandboxed Web Worker.
              </div>
            ) : (
              consoleLogs.map((log, i) => (
                <pre
                  key={i}
                  className={`whitespace-pre-wrap p-2 rounded border ${
                    log.level === 'error'
                      ? 'bg-rose-950/40 border-rose-800/50 text-rose-300'
                      : log.level === 'info'
                        ? 'bg-indigo-950/40 border-indigo-800/50 text-sky-300'
                        : 'bg-slate-900/70 border-slate-800 text-slate-200'
                  }`}
                >
                  {log.text}
                </pre>
              ))
            )}
          </div>
        </div>
      );
    }

    if (langSpec.previewKind === 'json') {
      return (
        <div className="h-full flex flex-col bg-slate-950">
          <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-lime-300">
              JSON Tree Inspector {parsedJson?.ok ? '• Valid JSON' : '• Syntax Error'}
            </span>
            {!readOnly && parsedJson?.ok && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => formatJson(true)}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
                >
                  Prettify
                </button>
                <button
                  type="button"
                  onClick={() => formatJson(false)}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
                >
                  Minify
                </button>
              </div>
            )}
          </div>
          <div className="flex-1 overflow-auto p-3">
            {parsedJson?.ok ? (
              <JsonTreeNode value={parsedJson.value} />
            ) : (
              <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-700/50 text-rose-300 text-xs font-mono">
                {parsedJson?.error}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (langSpec.previewKind === 'markdown') {
      return (
        <div className="h-full flex flex-col bg-slate-950">
          <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 text-xs font-semibold text-indigo-300">
            Rendered Markdown Preview
          </div>
          <div
            className="flex-1 overflow-y-auto p-6 omnidesk-prose text-slate-200 max-w-none"
            dangerouslySetInnerHTML={{ __html: parsedMarkdownHtml }}
          />
        </div>
      );
    }

    if (langSpec.previewKind === 'svg') {
      const hasSvg = /<svg[\s\S]*<\/svg>/i.test(data.code);
      const safeSvg = hasSvg ? DOMPurify.sanitize(data.code, { USE_PROFILES: { svg: true } }) : '';
      return (
        <div className="h-full flex flex-col bg-slate-950">
          <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 text-xs font-semibold text-teal-300">
            Live SVG Vector Preview
          </div>
          <div className="flex-1 checkerboard-bg flex items-center justify-center p-6 overflow-auto">
            {hasSvg ? (
              <div
                className="max-w-full max-h-full [&>svg]:max-w-full [&>svg]:max-h-[420px]"
                dangerouslySetInnerHTML={{ __html: safeSvg }}
              />
            ) : (
              <p className="text-xs text-slate-400">Add valid &lt;svg&gt;...&lt;/svg&gt; markup to render live vector preview.</p>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex items-center justify-center p-6 text-xs text-slate-400 bg-slate-950">
        Code Viewer ready. Switch to Diff Compare to inspect changes, or change language to HTML / JS / TS / JSON / Markdown / SVG for live execution &amp; preview.
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      {/* Top IDE Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800">
          <FileCode2 className={`w-4 h-4 ${langSpec.badgeColor}`} />
          <select
            disabled={readOnly}
            value={data.language}
            onChange={(e) => onChange({ ...data, language: e.target.value })}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:border-indigo-500"
            title="Syntax Language"
          >
            {CODE_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* View Modes */}
        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          <button
            type="button"
            onClick={() => setViewerMode('editor')}
            className={`px-2 py-1 rounded ${
              !diffMode && viewerMode === 'editor' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'
            }`}
          >
            Code
          </button>
          <button
            type="button"
            onClick={() => setViewerMode('split')}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              !diffMode && viewerMode === 'split' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'
            }`}
          >
            <Columns className="w-3.5 h-3.5" /> Split
          </button>
          <button
            type="button"
            onClick={() => setViewerMode('preview')}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              !diffMode && viewerMode === 'preview' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Viewer
          </button>
          <button
            type="button"
            onClick={() => setDiffMode((v) => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              diffMode ? 'bg-emerald-600 text-white' : 'hover:bg-slate-800'
            }`}
            title="Compare changes against initial baseline"
          >
            <GitCompare className="w-3.5 h-3.5" /> Diff
          </button>
        </div>

        {/* Runner & Format Tools */}
        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          {langSpec.previewKind === 'js' && (
            <button
              type="button"
              onClick={handleRunJsTs}
              disabled={running}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5" /> Run {langSpec.label}
            </button>
          )}
          {langSpec.previewKind === 'json' && !readOnly && (
            <button
              type="button"
              onClick={() => formatJson(true)}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Format
            </button>
          )}
          <button
            type="button"
            onClick={() => viewRef.current && openSearchPanel(viewRef.current)}
            className="p-1.5 rounded hover:bg-slate-800"
            title="Find & Replace (Ctrl+F)"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWordWrap((w) => !w)}
            className={`p-1.5 rounded ${wordWrap ? 'bg-slate-800 text-indigo-300' : 'hover:bg-slate-800'}`}
            title="Toggle Word Wrap"
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <select
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-xs"
            title="Font Size"
          >
            {[12, 13, 14, 15, 16, 18].map((sz) => (
              <option key={sz} value={sz}>
                {sz}px
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setDarkTheme((d) => !d)}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
          >
            {darkTheme ? 'Dark' : 'Light'}
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(data.code).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            Copy
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(new Blob([data.code], { type: 'text/plain;charset=utf-8' }), fileName)
            }
            className="px-2.5 py-1 rounded bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 hover:bg-indigo-600/35 flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Save File
          </button>
        </div>
      </div>

      {/* Main Split Code / Viewer Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div
          className={`${
            diffMode || viewerMode === 'split'
              ? 'w-1/2 border-r border-slate-800'
              : viewerMode === 'preview'
                ? 'hidden'
                : 'w-full'
          } h-full overflow-auto ${darkTheme ? 'bg-[#282c34]' : 'bg-white text-slate-900'}`}
          style={{ fontSize }}
        >
          <div ref={editorHostRef} className="h-full [&_.cm-editor]:h-full [&_.cm-scroller]:font-mono" />
        </div>

        {(diffMode || viewerMode === 'split' || viewerMode === 'preview') && (
          <div className={viewerMode === 'preview' && !diffMode ? 'w-full h-full' : 'w-1/2 h-full'}>
            {renderPreviewPane()}
          </div>
        )}
      </div>

      {/* Bottom IDE Status Bar */}
      <div className="px-3 py-1 bg-slate-900 border-t border-slate-800 text-[11px] font-mono text-slate-400 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className={langSpec.badgeColor}>{langSpec.label}</span>
          <span>UTF-8</span>
          <span>{lineCount} lines</span>
          <span>{data.code.length} chars</span>
        </div>
        <div>
          Ln {cursorPos.line}, Col {cursorPos.col}
        </div>
      </div>
    </div>
  );
};
