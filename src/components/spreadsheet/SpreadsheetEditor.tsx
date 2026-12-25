import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  Bold,
  Download,
  FileSpreadsheet,
  Italic,
  Plus,
  Redo2,
  Search,
  Snowflake,
  Trash2,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  CellStyle,
  NumberFormatKind,
  SheetCell,
  SheetChartConfig,
  SheetTab,
  SpreadsheetData,
} from '../../types/workspace';
import {
  colIndexToLetters,
  evaluateWorkbook,
  expandRange,
  formatCellKey,
  parseCellKey,
} from '../../engines/formulaEngine';
import {
  exportSheetToCsv,
  exportSpreadsheetToXlsx,
  importSpreadsheetFile,
} from '../../engines/xlsxAdapter';
import { ChartPanel } from './ChartModal';

interface SpreadsheetEditorProps {
  data: SpreadsheetData;
  fileName: string;
  readOnly?: boolean;
  onChange: (next: SpreadsheetData) => void;
}

const DEFAULT_ROWS = 45;
const DEFAULT_COLS = 20;

export const SpreadsheetEditor: React.FC<SpreadsheetEditorProps> = ({
  data,
  fileName,
  readOnly = false,
  onChange,
}) => {
  const activeSheet = useMemo(
    () => data.sheets.find((s) => s.id === data.activeSheetId) ?? data.sheets[0],
    [data],
  );

  const [selectedCell, setSelectedCell] = useState<string>('A1');
  const [selectionEnd, setSelectionEnd] = useState<string>('A1');
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [showCharts, setShowCharts] = useState<boolean>(
    () => (activeSheet?.charts?.length ?? 0) > 0,
  );
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState<string>('');
  const [history, setHistory] = useState<SpreadsheetData[]>([]);
  const [future, setFuture] = useState<SpreadsheetData[]>([]);
  const [extraRows, setExtraRows] = useState<number>(0);
  const [extraCols, setExtraCols] = useState<number>(0);
  const isDraggingRef = useRef(false);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const rowCount = useMemo(() => {
    let maxR = DEFAULT_ROWS;
    for (const k of Object.keys(activeSheet.cells)) {
      const p = parseCellKey(k);
      if (p) maxR = Math.max(maxR, p.row + 10);
    }
    return maxR + extraRows;
  }, [activeSheet.cells, extraRows]);

  const colCount = useMemo(() => {
    let maxC = DEFAULT_COLS;
    for (const k of Object.keys(activeSheet.cells)) {
      const p = parseCellKey(k);
      if (p) maxC = Math.max(maxC, p.col + 4);
    }
    return maxC + extraCols;
  }, [activeSheet.cells, extraCols]);

  const evaluatedWorkbook = useMemo(() => evaluateWorkbook(data.sheets), [data.sheets]);
  const evaluatedSheet = evaluatedWorkbook[activeSheet.id] ?? {};

  const commitData = useCallback(
    (updater: (prev: SpreadsheetData) => SpreadsheetData) => {
      if (readOnly) return;
      setHistory((h) => [...h.slice(-30), data]);
      setFuture([]);
      onChange(updater(data));
    },
    [data, onChange, readOnly],
  );

  const handleUndo = useCallback(() => {
    if (readOnly || history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [data, ...f]);
    onChange(prev);
  }, [data, history, onChange, readOnly]);

  const handleRedo = useCallback(() => {
    if (readOnly || future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, data]);
    onChange(next);
  }, [data, future, onChange, readOnly]);

  const selectionRangeStr = useMemo(() => {
    if (selectedCell === selectionEnd) return selectedCell;
    return `${selectedCell}:${selectionEnd}`;
  }, [selectedCell, selectionEnd]);

  const selectedKeys = useMemo(() => {
    if (selectedCell === selectionEnd) return [selectedCell];
    return expandRange(`${selectedCell}:${selectionEnd}`);
  }, [selectedCell, selectionEnd]);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const selectionStats = useMemo(() => {
    const nums: number[] = [];
    for (const k of selectedKeys) {
      const v = evaluatedSheet[k]?.value;
      if (typeof v === 'number' && Number.isFinite(v)) nums.push(v);
    }
    if (nums.length === 0) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      count: nums.length,
      sum,
      avg: sum / nums.length,
      min: Math.min(...nums),
      max: Math.max(...nums),
    };
  }, [selectedKeys, evaluatedSheet]);

  const activeCellObj: SheetCell | undefined = activeSheet.cells[selectedCell];
  const formulaBarDisplay =
    editingCell === selectedCell ? editValue : activeCellObj?.raw ?? '';

  const updateCells = useCallback(
    (patch: Record<string, SheetCell | null>) => {
      commitData((prev) => ({
        ...prev,
        sheets: prev.sheets.map((s) => {
          if (s.id !== activeSheet.id) return s;
          const nextCells = { ...s.cells };
          for (const [k, val] of Object.entries(patch)) {
            if (val === null || (val.raw === '' && !val.style)) {
              delete nextCells[k];
            } else {
              nextCells[k] = val;
            }
          }
          return { ...s, cells: nextCells };
        }),
      }));
    },
    [activeSheet.id, commitData],
  );

  const commitCellEdit = useCallback(
    (cellKey: string, rawText: string) => {
      if (readOnly) {
        setEditingCell(null);
        return;
      }
      const existing = activeSheet.cells[cellKey];
      if (rawText === '' && !existing?.style) {
        updateCells({ [cellKey]: null });
      } else {
        updateCells({
          [cellKey]: {
            ...existing,
            raw: rawText,
          },
        });
      }
      setEditingCell(null);
    },
    [activeSheet.cells, readOnly, updateCells],
  );

  const startEditing = useCallback(
    (cellKey: string, initialText?: string) => {
      if (readOnly) return;
      setSelectedCell(cellKey);
      setSelectionEnd(cellKey);
      setEditingCell(cellKey);
      setEditValue(initialText ?? activeSheet.cells[cellKey]?.raw ?? '');
      setTimeout(() => inlineInputRef.current?.focus(), 0);
    },
    [activeSheet.cells, readOnly],
  );

  const moveSelection = useCallback(
    (dc: number, dr: number, extend = false) => {
      const base = parseCellKey(extend ? selectionEnd : selectedCell);
      if (!base) return;
      const nc = Math.max(0, Math.min(colCount - 1, base.col + dc));
      const nr = Math.max(0, Math.min(rowCount - 1, base.row + dr));
      const nextKey = formatCellKey(nc, nr);
      if (extend) {
        setSelectionEnd(nextKey);
      } else {
        setSelectedCell(nextKey);
        setSelectionEnd(nextKey);
      }
    },
    [colCount, rowCount, selectedCell, selectionEnd],
  );

  useEffect(() => {
    const onMouseUp = () => {
      isDraggingRef.current = false;
    };
    window.addEventListener('mouseup', onMouseUp);
    return () => window.removeEventListener('mouseup', onMouseUp);
  }, []);

  const applyStyleToSelection = (stylePatch: Partial<CellStyle>) => {
    if (readOnly) return;
    const patch: Record<string, SheetCell> = {};
    for (const k of selectedKeys) {
      const existing = activeSheet.cells[k] ?? { raw: '' };
      patch[k] = {
        ...existing,
        style: { ...(existing.style ?? {}), ...stylePatch },
      };
    }
    updateCells(patch);
  };

  const toggleStyleFlag = (flag: 'bold' | 'italic' | 'underline') => {
    const current = Boolean(activeCellObj?.style?.[flag]);
    applyStyleToSelection({ [flag]: !current });
  };

  const handleSortColumn = (dir: 'asc' | 'desc') => {
    if (readOnly) return;
    const colPos = parseCellKey(selectedCell)?.col ?? 0;
    const startRow = activeSheet.frozenRows ? activeSheet.frozenRows : 0;

    // Collect non-empty rows from startRow onwards
    const rowIndices = new Set<number>();
    let maxCol = colPos;
    for (const k of Object.keys(activeSheet.cells)) {
      const p = parseCellKey(k);
      if (p) {
        maxCol = Math.max(maxCol, p.col);
        if (p.row >= startRow && activeSheet.cells[k]?.raw !== '') {
          rowIndices.add(p.row);
        }
      }
    }
    const sortedIndices = Array.from(rowIndices).sort((a, b) => a - b);
    if (sortedIndices.length < 2) return;

    const rowsData = sortedIndices.map((r) => {
      const rowCells: Record<number, SheetCell> = {};
      for (let c = 0; c <= maxCol; c++) {
        const cell = activeSheet.cells[formatCellKey(c, r)];
        if (cell) rowCells[c] = cell;
      }
      const sortKeyEval = evaluatedSheet[formatCellKey(colPos, r)]?.value ?? '';
      return { rowCells, sortKeyEval };
    });

    rowsData.sort((a, b) => {
      const va = a.sortKeyEval;
      const vb = b.sortKeyEval;
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
      else cmp = String(va ?? '').localeCompare(String(vb ?? ''), undefined, { numeric: true });
      return dir === 'asc' ? cmp : -cmp;
    });

    const patch: Record<string, SheetCell | null> = {};
    sortedIndices.forEach((targetRow, idx) => {
      for (let c = 0; c <= maxCol; c++) {
        patch[formatCellKey(c, targetRow)] = rowsData[idx].rowCells[c] ?? null;
      }
    });
    updateCells(patch);
  };

  const handleReplaceAll = () => {
    if (readOnly || !findQuery) return;
    const patch: Record<string, SheetCell> = {};
    for (const [k, cell] of Object.entries(activeSheet.cells)) {
      if (cell.raw.includes(findQuery)) {
        patch[k] = { ...cell, raw: cell.raw.split(findQuery).join(replaceQuery) };
      }
    }
    if (Object.keys(patch).length > 0) updateCells(patch);
  };

  const handleAddChart = () => {
    if (readOnly) return;
    const range = selectedKeys.length > 1 ? selectionRangeStr : 'A1:D5';
    const newChart: SheetChartConfig = {
      id: `chart-${Date.now()}`,
      title: `${activeSheet.name} Chart`,
      type: 'bar',
      range,
    };
    commitData((prev) => ({
      ...prev,
      sheets: prev.sheets.map((s) =>
        s.id === activeSheet.id ? { ...s, charts: [...(s.charts ?? []), newChart] } : s,
      ),
    }));
    setShowCharts(true);
  };

  const handleColumnResizeStart = (colIdx: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = activeSheet.colWidths[colIdx] ?? 116;

    const onMove = (me: MouseEvent) => {
      const nextW = Math.max(54, Math.min(480, startWidth + (me.clientX - startX)));
      onChange({
        ...data,
        sheets: data.sheets.map((s) =>
          s.id === activeSheet.id ? { ...s, colWidths: { ...s.colWidths, [colIdx]: nextW } } : s,
        ),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingCell) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setShowSearch((v) => !v);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      // Copy TSV
      const start = parseCellKey(selectedCell);
      const end = parseCellKey(selectionEnd);
      if (start && end && navigator.clipboard) {
        const minC = Math.min(start.col, end.col);
        const maxC = Math.max(start.col, end.col);
        const minR = Math.min(start.row, end.row);
        const maxR = Math.max(start.row, end.row);
        const rows: string[] = [];
        for (let r = minR; r <= maxR; r++) {
          const cols: string[] = [];
          for (let c = minC; c <= maxC; c++) {
            const k = formatCellKey(c, r);
            cols.push(activeSheet.cells[k]?.raw ?? '');
          }
          rows.push(cols.join('\t'));
        }
        navigator.clipboard.writeText(rows.join('\n')).catch(() => {});
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !readOnly) {
      navigator.clipboard
        ?.readText()
        .then((text) => {
          if (!text) return;
          const anchor = parseCellKey(selectedCell);
          if (!anchor) return;
          const lines = text.replace(/\r\n/g, '\n').split('\n');
          const patch: Record<string, SheetCell> = {};
          lines.forEach((line, rOff) => {
            line.split('\t').forEach((val, cOff) => {
              const key = formatCellKey(anchor.col + cOff, anchor.row + rOff);
              patch[key] = { ...(activeSheet.cells[key] ?? {}), raw: val };
            });
          });
          updateCells(patch);
        })
        .catch(() => {});
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(0, -1, e.shiftKey);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(0, 1, e.shiftKey);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      moveSelection(-1, 0, e.shiftKey);
    } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      moveSelection(e.shiftKey && e.key === 'Tab' ? -1 : 1, 0, e.shiftKey && e.key !== 'Tab');
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      startEditing(selectedCell);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly) {
      e.preventDefault();
      const patch: Record<string, SheetCell | null> = {};
      for (const k of selectedKeys) {
        const existing = activeSheet.cells[k];
        patch[k] = existing?.style ? { ...existing, raw: '' } : null;
      }
      updateCells(patch);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !readOnly) {
      e.preventDefault();
      startEditing(selectedCell, e.key);
    }
  };

  const handleImportXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || readOnly) return;
    const imported = await importSpreadsheetFile(file);
    commitData(() => imported);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 select-none">
      {/* Spreadsheet Ribbon Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          <button
            type="button"
            onClick={handleUndo}
            disabled={readOnly || history.length === 0}
            className="p-1.5 rounded hover:bg-slate-800 disabled:opacity-35"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={readOnly || future.length === 0}
            className="p-1.5 rounded hover:bg-slate-800 disabled:opacity-35"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => toggleStyleFlag('bold')}
            className={`p-1.5 rounded ${activeCellObj?.style?.bold ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            title="Bold"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => toggleStyleFlag('italic')}
            className={`p-1.5 rounded ${activeCellObj?.style?.italic ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            title="Italic"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => toggleStyleFlag('underline')}
            className={`p-1.5 rounded ${activeCellObj?.style?.underline ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            title="Underline"
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => applyStyleToSelection({ align: 'left' })}
            className={`p-1.5 rounded ${activeCellObj?.style?.align === 'left' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            title="Align Left"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => applyStyleToSelection({ align: 'center' })}
            className={`p-1.5 rounded ${activeCellObj?.style?.align === 'center' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            title="Align Center"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => applyStyleToSelection({ align: 'right' })}
            className={`p-1.5 rounded ${activeCellObj?.style?.align === 'right' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            title="Align Right"
          >
            <AlignRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800">
          <select
            disabled={readOnly}
            value={activeCellObj?.style?.numberFormat ?? 'general'}
            onChange={(e) => applyStyleToSelection({ numberFormat: e.target.value as NumberFormatKind })}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:border-indigo-500"
            title="Number Format"
          >
            <option value="general">General</option>
            <option value="currency">$ Currency</option>
            <option value="percent">% Percent</option>
            <option value="number">0.00 Number</option>
            <option value="date">Date</option>
          </select>

          <label className="flex items-center gap-1 cursor-pointer bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5" title="Text Color">
            <span className="text-[11px] font-bold">A</span>
            <input
              type="color"
              disabled={readOnly}
              value={activeCellObj?.style?.color ?? '#f8fafc'}
              onChange={(e) => applyStyleToSelection({ color: e.target.value })}
              className="w-4 h-4 bg-transparent border-0 cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-1 cursor-pointer bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5" title="Cell Fill">
            <span className="text-[11px]">Fill</span>
            <input
              type="color"
              disabled={readOnly}
              value={activeCellObj?.style?.bg ?? '#0f172a'}
              onChange={(e) => applyStyleToSelection({ bg: e.target.value })}
              className="w-4 h-4 bg-transparent border-0 cursor-pointer"
            />
          </label>
        </div>

        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => handleSortColumn('asc')}
            className="px-2 py-1 rounded hover:bg-slate-800 flex items-center gap-1"
            title="Sort Column A-Z"
          >
            <ArrowDownAZ className="w-3.5 h-3.5" /> Sort
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => handleSortColumn('desc')}
            className="px-2 py-1 rounded hover:bg-slate-800 flex items-center gap-1"
            title="Sort Column Z-A"
          >
            <ArrowUpZA className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() =>
              commitData((prev) => ({
                ...prev,
                sheets: prev.sheets.map((s) =>
                  s.id === activeSheet.id ? { ...s, frozenRows: s.frozenRows ? 0 : 1 } : s,
                ),
              }))
            }
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              activeSheet.frozenRows ? 'bg-sky-600/25 text-sky-300 border border-sky-500/40' : 'hover:bg-slate-800'
            }`}
            title="Freeze Header Row"
          >
            <Snowflake className="w-3.5 h-3.5" /> Freeze
          </button>
          <button
            type="button"
            onClick={() => setShowSearch((v) => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 ${showSearch ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
          >
            <Search className="w-3.5 h-3.5" /> Find
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={readOnly}
            onClick={handleAddChart}
            className="px-2.5 py-1 rounded bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 hover:bg-indigo-600/35 flex items-center gap-1"
          >
            <BarChart3 className="w-3.5 h-3.5" /> Add Chart
          </button>
          {(activeSheet.charts?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setShowCharts((v) => !v)}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              {showCharts ? 'Hide Charts' : `Charts (${activeSheet.charts?.length})`}
            </button>
          )}
          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.ods"
            className="hidden"
            onChange={handleImportXlsx}
          />
          {!readOnly && (
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
              title="Import .xlsx / .csv"
            >
              <Upload className="w-3.5 h-3.5" /> Import
            </button>
          )}
          <button
            type="button"
            onClick={() => exportSpreadsheetToXlsx(data, fileName)}
            className="px-2 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/35 flex items-center gap-1"
            title="Export real Excel .xlsx"
          >
            <Download className="w-3.5 h-3.5" /> .xlsx
          </button>
          <button
            type="button"
            onClick={() => exportSheetToCsv(activeSheet, data.sheets, `${fileName}-${activeSheet.name}`)}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1"
            title="Export current sheet as .csv"
          >
            .csv
          </button>
        </div>
      </div>

      {/* Find & Replace Drawer */}
      {showSearch && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-xs">
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text or formula..."
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-100 w-44 focus:outline-none focus:border-indigo-500"
          />
          {!readOnly && (
            <>
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Replace with..."
                className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-100 w-40 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleReplaceAll}
                className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                Replace All
              </button>
            </>
          )}
        </div>
      )}

      {/* Formula Bar */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-900/60 border-b border-slate-800 text-xs">
        <div className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 font-mono font-semibold text-indigo-300 min-w-[76px] text-center">
          {selectionRangeStr}
        </div>
        <span className="font-serif italic font-bold text-slate-400 text-sm px-1">fx</span>
        <input
          type="text"
          readOnly={readOnly}
          value={formulaBarDisplay}
          onChange={(e) => {
            if (readOnly) return;
            if (editingCell !== selectedCell) {
              setEditingCell(selectedCell);
            }
            setEditValue(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitCellEdit(selectedCell, editValue);
              gridContainerRef.current?.focus();
            } else if (e.key === 'Escape') {
              setEditingCell(null);
              gridContainerRef.current?.focus();
            }
          }}
          onBlur={() => {
            if (editingCell === selectedCell) {
              commitCellEdit(selectedCell, editValue);
            }
          }}
          placeholder={
            readOnly
              ? 'Read-only cell viewer'
              : 'Enter value or Excel formula e.g. =SUM(B2:D2), =IF(E6>100,"OK","LOW")'
          }
          className="flex-1 bg-slate-950/90 border border-slate-700/80 rounded px-2.5 py-1 font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
        />
      </div>

      {/* Charts Drawer */}
      {showCharts && (activeSheet.charts?.length ?? 0) > 0 && (
        <div className="p-3 bg-slate-950 border-b border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
          {activeSheet.charts!.map((ch) => (
            <ChartPanel
              key={ch.id}
              chart={ch}
              sheet={activeSheet}
              evaluated={evaluatedSheet}
              readOnly={readOnly}
              onUpdate={(updated) =>
                commitData((prev) => ({
                  ...prev,
                  sheets: prev.sheets.map((s) =>
                    s.id === activeSheet.id
                      ? { ...s, charts: s.charts?.map((c) => (c.id === updated.id ? updated : c)) }
                      : s,
                  ),
                }))
              }
              onDelete={() =>
                commitData((prev) => ({
                  ...prev,
                  sheets: prev.sheets.map((s) =>
                    s.id === activeSheet.id
                      ? { ...s, charts: s.charts?.filter((c) => c.id !== ch.id) }
                      : s,
                  ),
                }))
              }
              onClose={() => setShowCharts(false)}
            />
          ))}
        </div>
      )}

      {/* Main Spreadsheet Grid */}
      <div
        ref={gridContainerRef}
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
        className="flex-1 overflow-auto relative focus:outline-none bg-slate-950"
      >
        <table className="border-collapse table-fixed text-xs">
          <thead className="sticky top-0 z-20 bg-slate-900">
            <tr>
              <th className="sticky left-0 z-30 w-12 min-w-[48px] h-7 bg-slate-900 border border-slate-800 text-slate-400 font-medium">
                <FileSpreadsheet className="w-3.5 h-3.5 mx-auto text-emerald-400" />
              </th>
              {Array.from({ length: colCount }, (_, c) => {
                const w = activeSheet.colWidths[c] ?? 116;
                const letter = colIndexToLetters(c);
                return (
                  <th
                    key={c}
                    style={{ width: w, minWidth: w, maxWidth: w }}
                    className="relative h-7 bg-slate-900 border border-slate-800 text-slate-300 font-semibold text-center"
                  >
                    {letter}
                    <span
                      onMouseDown={(e) => handleColumnResizeStart(c, e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rowCount }, (_, r) => {
              const isFrozen = Boolean(activeSheet.frozenRows && r < activeSheet.frozenRows);
              return (
                <tr key={r} className={isFrozen ? 'sticky top-7 z-10' : undefined}>
                  <td className="sticky left-0 z-10 w-12 bg-slate-900 border border-slate-800 text-center text-slate-400 font-medium h-7">
                    {r + 1}
                  </td>
                  {Array.from({ length: colCount }, (_, c) => {
                    const key = formatCellKey(c, r);
                    const cell = activeSheet.cells[key];
                    const evalInfo = evaluatedSheet[key];
                    const isPrimary = selectedCell === key;
                    const isSelected = selectedSet.has(key);
                    const isEditing = editingCell === key;
                    const isMatch =
                      findQuery &&
                      (cell?.raw?.toLowerCase().includes(findQuery.toLowerCase()) ||
                        evalInfo?.display?.toLowerCase().includes(findQuery.toLowerCase()));
                    const style = cell?.style;
                    const displayVal = evalInfo?.display ?? '';
                    const isNumeric = typeof evalInfo?.value === 'number';
                    const w = activeSheet.colWidths[c] ?? 116;

                    return (
                      <td
                        key={key}
                        style={{
                          width: w,
                          minWidth: w,
                          maxWidth: w,
                          backgroundColor: isMatch
                            ? 'rgba(245, 158, 11, 0.22)'
                            : style?.bg ?? (isFrozen ? '#111827' : undefined),
                          color: evalInfo?.error ? '#f87171' : style?.color,
                        }}
                        onMouseDown={() => {
                          if (editingCell && editingCell !== key) {
                            commitCellEdit(editingCell, editValue);
                          }
                          isDraggingRef.current = true;
                          setSelectedCell(key);
                          setSelectionEnd(key);
                        }}
                        onMouseEnter={() => {
                          if (isDraggingRef.current) setSelectionEnd(key);
                        }}
                        onDoubleClick={() => startEditing(key)}
                        className={`h-7 px-2 border border-slate-800/90 truncate cursor-cell relative ${
                          isPrimary
                            ? 'ring-2 ring-inset ring-indigo-500 z-10'
                            : isSelected
                              ? 'bg-indigo-500/15'
                              : ''
                        } ${style?.bold ? 'font-bold' : ''} ${style?.italic ? 'italic' : ''} ${
                          style?.underline ? 'underline' : ''
                        }`}
                      >
                        {isEditing ? (
                          <input
                            ref={inlineInputRef}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                commitCellEdit(key, editValue);
                                moveSelection(0, 1);
                                gridContainerRef.current?.focus();
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitCellEdit(key, editValue);
                                moveSelection(e.shiftKey ? -1 : 1, 0);
                                gridContainerRef.current?.focus();
                              } else if (e.key === 'Escape') {
                                setEditingCell(null);
                                gridContainerRef.current?.focus();
                              }
                            }}
                            onBlur={() => commitCellEdit(key, editValue)}
                            className="w-full h-full bg-slate-900 text-white px-1 outline-none font-mono text-xs"
                          />
                        ) : (
                          <div
                            className={`truncate ${
                              style?.align === 'center'
                                ? 'text-center'
                                : style?.align === 'right' || (!style?.align && isNumeric)
                                  ? 'text-right'
                                  : 'text-left'
                            }`}
                          >
                            {displayVal}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!readOnly && (
          <div className="flex items-center gap-2 p-2 bg-slate-900/50 border-t border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setExtraRows((n) => n + 20)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              + 20 Rows
            </button>
            <button
              type="button"
              onClick={() => setExtraCols((n) => n + 5)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              + 5 Columns
            </button>
          </div>
        )}
      </div>

      {/* Bottom Sheet Tabs + Live Aggregation Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 border-t border-slate-800 text-xs">
        <div className="flex items-center gap-1 overflow-x-auto">
          {data.sheets.map((s) => {
            const isActive = s.id === activeSheet.id;
            return (
              <div
                key={s.id}
                className={`group flex items-center gap-1 px-2.5 py-1 rounded-md border cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 font-semibold'
                    : 'bg-slate-800/70 border-slate-700/70 text-slate-400 hover:text-slate-200'
                }`}
                onClick={() => onChange({ ...data, activeSheetId: s.id })}
                onDoubleClick={() => {
                  if (readOnly) return;
                  setRenamingSheetId(s.id);
                  setRenameText(s.name);
                }}
              >
                {renamingSheetId === s.id ? (
                  <input
                    autoFocus
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={() => {
                      const clean = renameText.trim() || s.name;
                      commitData((prev) => ({
                        ...prev,
                        sheets: prev.sheets.map((sh) => (sh.id === s.id ? { ...sh, name: clean } : sh)),
                      }));
                      setRenamingSheetId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className="bg-slate-950 text-white px-1 rounded w-24 outline-none"
                  />
                ) : (
                  <span>{s.name}</span>
                )}
                {!readOnly && data.sheets.length > 1 && isActive && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rest = data.sheets.filter((sh) => sh.id !== s.id);
                      commitData((prev) => ({
                        ...prev,
                        sheets: rest,
                        activeSheetId: rest[0].id,
                      }));
                    }}
                    className="opacity-60 hover:opacity-100 text-rose-400"
                    title="Delete sheet"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                const newSheet: SheetTab = {
                  id: `sheet-${Date.now()}`,
                  name: `Sheet${data.sheets.length + 1}`,
                  cells: {},
                  colWidths: {},
                  rowHeights: {},
                  frozenRows: 1,
                  charts: [],
                };
                commitData((prev) => ({
                  ...prev,
                  sheets: [...prev.sheets, newSheet],
                  activeSheetId: newSheet.id,
                }));
              }}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
              title="Add new sheet"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 text-slate-400 font-mono text-[11px]">
          {selectionStats ? (
            <>
              <span>Count: <strong className="text-slate-200">{selectionStats.count}</strong></span>
              <span>Sum: <strong className="text-emerald-300">{selectionStats.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></span>
              <span>Avg: <strong className="text-sky-300">{selectionStats.avg.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></span>
              <span>Min: <strong className="text-slate-200">{selectionStats.min.toLocaleString()}</strong></span>
              <span>Max: <strong className="text-slate-200">{selectionStats.max.toLocaleString()}</strong></span>
            </>
          ) : (
            <span>Double-click cell or start typing • Supports 50+ Excel formulas</span>
          )}
        </div>
      </div>
    </div>
  );
};
