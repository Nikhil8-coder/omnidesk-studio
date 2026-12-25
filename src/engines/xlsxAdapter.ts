import * as XLSX from 'xlsx';
import type { SheetCell, SheetTab, SpreadsheetData } from '../types/workspace';
import { evaluateWorkbook, formatCellKey, parseCellKey } from './formulaEngine';

export async function importSpreadsheetFile(file: File): Promise<SpreadsheetData> {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array', cellFormula: true, cellDates: false });
  const sheets: SheetTab[] = workbook.SheetNames.map((name, idx) => {
    const ws = workbook.Sheets[name];
    const cells: Record<string, SheetCell> = {};
    for (const key of Object.keys(ws)) {
      if (key.startsWith('!')) continue;
      if (!parseCellKey(key)) continue;
      const rawObj = ws[key] as XLSX.CellObject;
      let raw = '';
      if (rawObj.f) {
        raw = rawObj.f.startsWith('=') ? rawObj.f : `=${rawObj.f}`;
      } else if (rawObj.v !== undefined && rawObj.v !== null) {
        raw = String(rawObj.v);
      }
      if (raw !== '') {
        cells[key.toUpperCase()] = { raw };
      }
    }
    return {
      id: `sheet-${Date.now()}-${idx}`,
      name,
      cells,
      colWidths: {},
      rowHeights: {},
      frozenRows: 1,
      charts: [],
    };
  });

  if (sheets.length === 0) {
    sheets.push({
      id: `sheet-${Date.now()}`,
      name: 'Sheet1',
      cells: {},
      colWidths: {},
      rowHeights: {},
      frozenRows: 1,
      charts: [],
    });
  }

  return {
    sheets,
    activeSheetId: sheets[0].id,
  };
}

export function exportSpreadsheetToXlsx(data: SpreadsheetData, filename: string): void {
  const wb = XLSX.utils.book_new();
  const evaluated = evaluateWorkbook(data.sheets);

  for (const sheet of data.sheets) {
    let maxR = 0;
    let maxC = 0;
    for (const k of Object.keys(sheet.cells)) {
      const parsed = parseCellKey(k);
      if (parsed) {
        maxR = Math.max(maxR, parsed.row);
        maxC = Math.max(maxC, parsed.col);
      }
    }

    const aoa: (string | number | boolean | null)[][] = [];
    for (let r = 0; r <= maxR; r++) {
      const row: (string | number | boolean | null)[] = [];
      for (let c = 0; c <= maxC; c++) {
        const key = formatCellKey(c, r);
        const evalCell = evaluated[sheet.id]?.[key];
        row.push(evalCell ? evalCell.value : null);
      }
      aoa.push(row);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Preserve formulas on cell objects
    for (const [k, cell] of Object.entries(sheet.cells)) {
      if (cell.raw.startsWith('=')) {
        const key = k.toUpperCase();
        const evalVal = evaluated[sheet.id]?.[key]?.value;
        ws[key] = {
          t: typeof evalVal === 'number' ? 'n' : typeof evalVal === 'boolean' ? 'b' : 's',
          v: evalVal ?? '',
          f: cell.raw.slice(1),
        };
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet');
  }

  const outName = filename.endsWith('.xlsx') ? filename : `${filename.replace(/\.[^.]+$/, '')}.xlsx`;
  XLSX.writeFile(wb, outName);
}

export function exportSheetToCsv(sheet: SheetTab, allSheets: SheetTab[], filename: string): void {
  const evaluated = evaluateWorkbook(allSheets)[sheet.id] ?? {};
  let maxR = 0;
  let maxC = 0;
  for (const k of Object.keys(sheet.cells)) {
    const parsed = parseCellKey(k);
    if (parsed) {
      maxR = Math.max(maxR, parsed.row);
      maxC = Math.max(maxC, parsed.col);
    }
  }
  const lines: string[] = [];
  for (let r = 0; r <= maxR; r++) {
    const cols: string[] = [];
    for (let c = 0; c <= maxC; c++) {
      const key = formatCellKey(c, r);
      const val = evaluated[key]?.display ?? '';
      const escaped = /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
      cols.push(escaped);
    }
    lines.push(cols.join(','));
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename.replace(/\.[^.]+$/, '')}.csv`);
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
