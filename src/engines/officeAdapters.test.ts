import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { importSpreadsheetFile } from './xlsxAdapter';

describe('officeAdapters', () => {
  it('parses an uploaded XLSX workbook preserving sheets and formulas', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Item', 'Qty', 'Price', 'Total'],
      ['Widget', 4, 25, { f: 'B2*C2', t: 'n', v: 100 }],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Orders');
    const arrBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const fakeFile = {
      name: 'orders.xlsx',
      arrayBuffer: async () => arrBuf,
    } as unknown as File;

    const parsed = await importSpreadsheetFile(fakeFile);
    expect(parsed.sheets).toHaveLength(1);
    expect(parsed.sheets[0].name).toBe('Orders');
    expect(parsed.sheets[0].cells['A2'].raw).toBe('Widget');
    expect(parsed.sheets[0].cells['D2'].raw).toBe('=B2*C2');
  });
});
