import { describe, expect, it } from 'vitest';
import {
  colIndexToLetters,
  colLettersToIndex,
  evaluateWorkbook,
  expandRange,
} from './formulaEngine';
import type { SheetTab } from '../types/workspace';

describe('formulaEngine', () => {
  it('converts column letters and indices bidirectionally', () => {
    expect(colIndexToLetters(0)).toBe('A');
    expect(colIndexToLetters(25)).toBe('Z');
    expect(colIndexToLetters(26)).toBe('AA');
    expect(colLettersToIndex('A')).toBe(0);
    expect(colLettersToIndex('AA')).toBe(26);
  });

  it('expands ranges cleanly', () => {
    expect(expandRange('A1:B2')).toEqual(['A1', 'B1', 'A2', 'B2']);
  });

  it('evaluates arithmetic, aggregations, conditionals, lookups, and cross-sheet refs', () => {
    const sheets: SheetTab[] = [
      {
        id: 's1',
        name: 'Sales',
        colWidths: {},
        rowHeights: {},
        cells: {
          A1: { raw: 'Product' },
          B1: { raw: 'Units' },
          C1: { raw: 'Price' },
          D1: { raw: 'Total' },
          A2: { raw: 'Alpha' },
          B2: { raw: '10' },
          C2: { raw: '25' },
          D2: { raw: '=B2*C2' },
          A3: { raw: 'Beta' },
          B3: { raw: '5' },
          C3: { raw: '40' },
          D3: { raw: '=B3*C3' },
          A4: { raw: 'Gamma' },
          B4: { raw: '8' },
          C4: { raw: '15' },
          D4: { raw: '=B4*C4' },
          E1: { raw: '=SUM(D2:D4)' },
          E2: { raw: '=AVERAGE(D2:D4)' },
          E3: { raw: '=IF(E1>500,"HIGH","LOW")' },
          E4: { raw: '=INDEX(A2:A4,MATCH(MAX(D2:D4),D2:D4,0))' },
          E5: { raw: '=VLOOKUP("Beta",A2:D4,4,FALSE)' },
          E6: { raw: '=SUMIF(B2:B4,">=8",D2:D4)' },
          E7: { raw: '=COUNTIF(D2:D4,">150")' },
          E8: { raw: '=IFERROR(10/0,"SAFE")' },
          E9: { raw: '=10/0' },
          F1: { raw: '=F2' },
          F2: { raw: '=F1' },
        },
      },
      {
        id: 's2',
        name: 'Summary',
        colWidths: {},
        rowHeights: {},
        cells: {
          A1: { raw: '=Sales!E1+100' },
          A2: { raw: '="Top: "&Sales!E4' },
        },
      },
    ];

    const res = evaluateWorkbook(sheets);
    const s1 = res['s1'];
    const s2 = res['s2'];

    expect(s1['D2'].value).toBe(250);
    expect(s1['D3'].value).toBe(200);
    expect(s1['D4'].value).toBe(120);
    expect(s1['E1'].value).toBe(570);
    expect(s1['E2'].value).toBe(190);
    expect(s1['E3'].value).toBe('HIGH');
    expect(s1['E4'].value).toBe('Alpha');
    expect(s1['E5'].value).toBe(200);
    expect(s1['E6'].value).toBe(370);
    expect(s1['E7'].value).toBe(2);
    expect(s1['E8'].value).toBe('SAFE');
    expect(s1['E9'].error).toBe('#DIV/0!');
    expect(s1['F1'].error).toBe('#CYCLE!');
    expect(s2['A1'].value).toBe(670);
    expect(s2['A2'].value).toBe('Top: Alpha');
  });
});
