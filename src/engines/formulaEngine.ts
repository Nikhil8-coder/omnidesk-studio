import type { NumberFormatKind, SheetTab } from '../types/workspace';

export type CellScalar = string | number | boolean | null;

export interface EvaluatedCell {
  raw: string;
  value: CellScalar;
  display: string;
  error?: string;
}

export function colIndexToLetters(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function colLettersToIndex(letters: string): number {
  const clean = letters.toUpperCase();
  let acc = 0;
  for (let i = 0; i < clean.length; i++) {
    acc = acc * 26 + (clean.charCodeAt(i) - 64);
  }
  return acc - 1;
}

export function parseCellKey(key: string): { col: number; row: number } | null {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,5})$/.exec(key.trim());
  if (!m) return null;
  const col = colLettersToIndex(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (col < 0 || row < 0) return null;
  return { col, row };
}

export function formatCellKey(col: number, row: number): string {
  return `${colIndexToLetters(col)}${row + 1}`;
}

export function normalizeCellKey(key: string): string {
  return key.replace(/\$/g, '').toUpperCase();
}

export function expandRange(rangeStr: string): string[] {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) return [];
  const start = parseCellKey(parts[0]);
  const end = parseCellKey(parts[1]);
  if (!start || !end) return [];
  const minC = Math.min(start.col, end.col);
  const maxC = Math.max(start.col, end.col);
  const minR = Math.min(start.row, end.row);
  const maxR = Math.max(start.row, end.row);
  const keys: string[] = [];
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      keys.push(formatCellKey(c, r));
    }
  }
  return keys;
}

export function getRangeMatrix(rangeStr: string): string[][] {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) return [];
  const start = parseCellKey(parts[0]);
  const end = parseCellKey(parts[1]);
  if (!start || !end) return [];
  const minC = Math.min(start.col, end.col);
  const maxC = Math.max(start.col, end.col);
  const minR = Math.min(start.row, end.row);
  const maxR = Math.max(start.row, end.row);
  const matrix: string[][] = [];
  for (let r = minR; r <= maxR; r++) {
    const rowKeys: string[] = [];
    for (let c = minC; c <= maxC; c++) {
      rowKeys.push(formatCellKey(c, r));
    }
    matrix.push(rowKeys);
  }
  return matrix;
}

export function formatCellValue(value: CellScalar, fmt: NumberFormatKind = 'general'): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return '#NUM!';

  switch (fmt) {
    case 'currency':
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    case 'percent':
      return `${(value * 100).toFixed(1)}%`;
    case 'number':
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    case 'date': {
      // Excel serial date or JS timestamp fallback
      const d = value > 100000 ? new Date(value) : new Date(Date.UTC(1899, 11, 30) + value * 86400000);
      return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
    }
    case 'general':
    default: {
      const rounded = Math.round(value * 1e10) / 1e10;
      return String(rounded);
    }
  }
}

class FormulaError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type TokenType =
  | 'number'
  | 'string'
  | 'bool'
  | 'ident'
  | 'cell'
  | 'range'
  | 'sheetRef'
  | 'op'
  | 'paren'
  | 'comma'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

function tokenizeFormula(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = expr.length;

  while (i < len) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literal
    if (ch === '"') {
      i++;
      let str = '';
      while (i < len) {
        if (expr[i] === '"') {
          if (expr[i + 1] === '"') {
            str += '"';
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          str += expr[i];
          i++;
        }
      }
      tokens.push({ type: 'string', value: str });
      continue;
    }

    // Quoted sheet name e.g. 'Q4 Data'!A1 or 'Q4 Data'!A1:B5
    if (ch === "'") {
      const rest = expr.slice(i);
      const sm = /^'([^']+)'!(\$?[A-Za-z]{1,3}\$?\d{1,5}(?::\$?[A-Za-z]{1,3}\$?\d{1,5})?)/.exec(rest);
      if (sm) {
        tokens.push({ type: 'sheetRef', value: `${sm[1]}!${sm[2]}` });
        i += sm[0].length;
        continue;
      }
    }

    // Numbers
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] ?? ''))) {
      const rest = expr.slice(i);
      const nm = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(rest);
      if (nm) {
        tokens.push({ type: 'number', value: nm[0] });
        i += nm[0].length;
        continue;
      }
    }

    // Multi-char operators
    const two = expr.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>' || two === '!=') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    if ('+-*/^&=<>%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'comma', value: ',' });
      i++;
      continue;
    }

    // Sheet!Ref, Range, Cell, Bool, or Function Identifier
    if (/[A-Za-z_$]/.test(ch)) {
      const rest = expr.slice(i);
      const sheetMatch = /^([A-Za-z0-9_]+)!(\$?[A-Za-z]{1,3}\$?\d{1,5}(?::\$?[A-Za-z]{1,3}\$?\d{1,5})?)/.exec(rest);
      if (sheetMatch) {
        tokens.push({ type: 'sheetRef', value: `${sheetMatch[1]}!${sheetMatch[2]}` });
        i += sheetMatch[0].length;
        continue;
      }

      const rangeMatch = /^(\$?[A-Za-z]{1,3}\$?\d{1,5}:\$?[A-Za-z]{1,3}\$?\d{1,5})\b/.exec(rest);
      if (rangeMatch) {
        tokens.push({ type: 'range', value: rangeMatch[1] });
        i += rangeMatch[0].length;
        continue;
      }

      const cellMatch = /^(\$?[A-Za-z]{1,3}\$?\d{1,5})(?![A-Za-z0-9_(])/.exec(rest);
      if (cellMatch) {
        tokens.push({ type: 'cell', value: cellMatch[1] });
        i += cellMatch[0].length;
        continue;
      }

      const idMatch = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest);
      if (idMatch) {
        const up = idMatch[0].toUpperCase();
        if (up === 'TRUE' || up === 'FALSE') {
          tokens.push({ type: 'bool', value: up });
        } else {
          tokens.push({ type: 'ident', value: up });
        }
        i += idMatch[0].length;
        continue;
      }
    }

    throw new FormulaError('#NAME?');
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

type EvalValue = CellScalar | { isRange: true; sheetName?: string; ref: string };

function toNum(v: CellScalar): number {
  if (v === null || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(String(v).replace(/[$,%]/g, '').trim());
  if (Number.isNaN(n)) throw new FormulaError('#VALUE!');
  return n;
}

function toStr(v: CellScalar): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}

function toBool(v: CellScalar): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v === null) return false;
  const s = String(v).trim().toUpperCase();
  if (s === 'TRUE') return true;
  if (s === 'FALSE' || s === '') return false;
  const n = Number(s);
  if (!Number.isNaN(n)) return n !== 0;
  throw new FormulaError('#VALUE!');
}

function matchesCriteria(val: CellScalar, criteriaRaw: CellScalar): boolean {
  if (criteriaRaw === null) return val === null || val === '';
  const critStr = String(criteriaRaw);
  const m = /^(<=|>=|<>|!=|=|<|>)(.*)$/.exec(critStr);
  if (m) {
    const op = m[1];
    const rhsRaw = m[2].trim();
    const rhsNum = Number(rhsRaw);
    const lhsNum = typeof val === 'number' ? val : Number(val);
    const bothNum = rhsRaw !== '' && !Number.isNaN(rhsNum) && val !== null && val !== '' && !Number.isNaN(lhsNum);

    if (bothNum) {
      if (op === '=') return lhsNum === rhsNum;
      if (op === '<>' || op === '!=') return lhsNum !== rhsNum;
      if (op === '<') return lhsNum < rhsNum;
      if (op === '<=') return lhsNum <= rhsNum;
      if (op === '>') return lhsNum > rhsNum;
      if (op === '>=') return lhsNum >= rhsNum;
    } else {
      const l = toStr(val).toLowerCase();
      const r = rhsRaw.toLowerCase();
      if (op === '=') return l === r;
      if (op === '<>' || op === '!=') return l !== r;
      if (op === '<') return l < r;
      if (op === '<=') return l <= r;
      if (op === '>') return l > r;
      if (op === '>=') return l >= r;
    }
  }
  if (typeof criteriaRaw === 'number' && typeof val === 'number') {
    return val === criteriaRaw;
  }
  // Wildcard support (* and ?)
  if (critStr.includes('*') || critStr.includes('?')) {
    const escaped = critStr.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`, 'i').test(toStr(val));
  }
  return toStr(val).toLowerCase() === critStr.toLowerCase();
}

export function evaluateWorkbook(sheets: SheetTab[]): Record<string, Record<string, EvaluatedCell>> {
  const sheetById = new Map<string, SheetTab>();
  const sheetByName = new Map<string, SheetTab>();
  for (const s of sheets) {
    sheetById.set(s.id, s);
    sheetByName.set(s.name.toLowerCase(), s);
  }

  const cache = new Map<string, EvaluatedCell>();
  const visiting = new Set<string>();

  const evalCell = (sheet: SheetTab, rawKey: string): EvaluatedCell => {
    const key = normalizeCellKey(rawKey);
    const cacheKey = `${sheet.id}!${key}`;
    const existing = cache.get(cacheKey);
    if (existing) return existing;

    const cell = sheet.cells[key];
    if (!cell || cell.raw === '') {
      const empty: EvaluatedCell = { raw: '', value: null, display: '' };
      cache.set(cacheKey, empty);
      return empty;
    }

    const raw = cell.raw;
    if (!raw.startsWith('=')) {
      const trimmed = raw.trim();
      let val: CellScalar = raw;
      if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
        val = Number(trimmed);
      } else if (trimmed.toUpperCase() === 'TRUE') {
        val = true;
      } else if (trimmed.toUpperCase() === 'FALSE') {
        val = false;
      }
      const res: EvaluatedCell = {
        raw,
        value: val,
        display: formatCellValue(val, cell.style?.numberFormat),
      };
      cache.set(cacheKey, res);
      return res;
    }

    if (visiting.has(cacheKey)) {
      return { raw, value: '#CYCLE!', display: '#CYCLE!', error: '#CYCLE!' };
    }

    visiting.add(cacheKey);
    try {
      const expr = raw.slice(1);
      const tokens = tokenizeFormula(expr);
      const val = parseAndEval(tokens, sheet);
      const res: EvaluatedCell = {
        raw,
        value: val,
        display: formatCellValue(val, cell.style?.numberFormat),
      };
      cache.set(cacheKey, res);
      return res;
    } catch (err) {
      const code = err instanceof FormulaError ? err.code : '#ERROR!';
      const res: EvaluatedCell = { raw, value: code, display: code, error: code };
      cache.set(cacheKey, res);
      return res;
    } finally {
      visiting.delete(cacheKey);
    }
  };

  const resolveSheet = (currentSheet: SheetTab, name?: string): SheetTab => {
    if (!name) return currentSheet;
    const found = sheetByName.get(name.toLowerCase());
    if (!found) throw new FormulaError('#REF!');
    return found;
  };

  const resolveRangeScalars = (currentSheet: SheetTab, arg: EvalValue): CellScalar[] => {
    if (arg !== null && typeof arg === 'object' && 'isRange' in arg) {
      const target = resolveSheet(currentSheet, arg.sheetName);
      const keys = expandRange(arg.ref);
      return keys.map((k) => {
        const res = evalCell(target, k);
        if (res.error) throw new FormulaError(res.error);
        return res.value;
      });
    }
    return [arg];
  };

  const resolveRangeMatrixValues = (currentSheet: SheetTab, arg: EvalValue): CellScalar[][] => {
    if (arg !== null && typeof arg === 'object' && 'isRange' in arg) {
      const target = resolveSheet(currentSheet, arg.sheetName);
      const matrix = getRangeMatrix(arg.ref);
      return matrix.map((row) =>
        row.map((k) => {
          const res = evalCell(target, k);
          if (res.error) throw new FormulaError(res.error);
          return res.value;
        }),
      );
    }
    return [[arg]];
  };

  const parseAndEval = (tokens: Token[], currentSheet: SheetTab): CellScalar => {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const asScalar = (v: EvalValue): CellScalar => {
      if (v !== null && typeof v === 'object' && 'isRange' in v) {
        const target = resolveSheet(currentSheet, v.sheetName);
        const firstKey = v.ref.split(':')[0];
        const res = evalCell(target, firstKey);
        if (res.error) throw new FormulaError(res.error);
        return res.value;
      }
      return v;
    };

    const parseComparison = (): EvalValue => {
      let left = parseConcat();
      while (
        peek().type === 'op' &&
        ['=', '<>', '!=', '<', '<=', '>', '>='].includes(peek().value)
      ) {
        const op = consume().value;
        const right = parseConcat();
        const l = asScalar(left);
        const r = asScalar(right);
        if (typeof l === 'number' && typeof r === 'number') {
          if (op === '=') left = l === r;
          else if (op === '<>' || op === '!=') left = l !== r;
          else if (op === '<') left = l < r;
          else if (op === '<=') left = l <= r;
          else if (op === '>') left = l > r;
          else left = l >= r;
        } else {
          const ls = toStr(l).toLowerCase();
          const rs = toStr(r).toLowerCase();
          if (op === '=') left = ls === rs;
          else if (op === '<>' || op === '!=') left = ls !== rs;
          else if (op === '<') left = ls < rs;
          else if (op === '<=') left = ls <= rs;
          else if (op === '>') left = ls > rs;
          else left = ls >= rs;
        }
      }
      return left;
    };

    const parseConcat = (): EvalValue => {
      let left = parseAddSub();
      while (peek().type === 'op' && peek().value === '&') {
        consume();
        const right = parseAddSub();
        left = toStr(asScalar(left)) + toStr(asScalar(right));
      }
      return left;
    };

    const parseAddSub = (): EvalValue => {
      let left = parseMulDiv();
      while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        const l = toNum(asScalar(left));
        const r = toNum(asScalar(right));
        left = op === '+' ? l + r : l - r;
      }
      return left;
    };

    const parseMulDiv = (): EvalValue => {
      let left = parsePow();
      while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePow();
        const l = toNum(asScalar(left));
        const r = toNum(asScalar(right));
        if (op === '/') {
          if (r === 0) throw new FormulaError('#DIV/0!');
          left = l / r;
        } else {
          left = l * r;
        }
      }
      return left;
    };

    const parsePow = (): EvalValue => {
      const base = parseUnary();
      if (peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parsePow();
        return Math.pow(toNum(asScalar(base)), toNum(asScalar(exp)));
      }
      return base;
    };

    const parseUnary = (): EvalValue => {
      if (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = toNum(asScalar(parseUnary()));
        return op === '-' ? -val : val;
      }
      return parsePostfix();
    };

    const parsePostfix = (): EvalValue => {
      let val = parsePrimary();
      while (peek().type === 'op' && peek().value === '%') {
        consume();
        val = toNum(asScalar(val)) / 100;
      }
      return val;
    };

    const callFunction = (name: string, args: EvalValue[]): CellScalar => {
      const numsFromArgs = (skipNonNumbers = true): number[] => {
        const out: number[] = [];
        for (const a of args) {
          for (const item of resolveRangeScalars(currentSheet, a)) {
            if (typeof item === 'number') out.push(item);
            else if (!skipNonNumbers && item !== null && item !== '') out.push(toNum(item));
          }
        }
        return out;
      };

      const allScalars = (): CellScalar[] => {
        const out: CellScalar[] = [];
        for (const a of args) {
          out.push(...resolveRangeScalars(currentSheet, a));
        }
        return out;
      };

      switch (name) {
        case 'SUM': {
          return numsFromArgs().reduce((a, b) => a + b, 0);
        }
        case 'AVERAGE':
        case 'AVG': {
          const nums = numsFromArgs();
          if (nums.length === 0) throw new FormulaError('#DIV/0!');
          return nums.reduce((a, b) => a + b, 0) / nums.length;
        }
        case 'MIN': {
          const nums = numsFromArgs();
          return nums.length === 0 ? 0 : Math.min(...nums);
        }
        case 'MAX': {
          const nums = numsFromArgs();
          return nums.length === 0 ? 0 : Math.max(...nums);
        }
        case 'COUNT': {
          return numsFromArgs().length;
        }
        case 'COUNTA': {
          return allScalars().filter((v) => v !== null && v !== '').length;
        }
        case 'COUNTBLANK': {
          return allScalars().filter((v) => v === null || v === '').length;
        }
        case 'MEDIAN': {
          const nums = numsFromArgs().sort((a, b) => a - b);
          if (nums.length === 0) throw new FormulaError('#NUM!');
          const mid = Math.floor(nums.length / 2);
          return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
        }
        case 'STDEV':
        case 'STDEV.S': {
          const nums = numsFromArgs();
          if (nums.length < 2) throw new FormulaError('#DIV/0!');
          const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
          const variance = nums.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0) / (nums.length - 1);
          return Math.sqrt(variance);
        }
        case 'PRODUCT': {
          const nums = numsFromArgs();
          return nums.length === 0 ? 0 : nums.reduce((a, b) => a * b, 1);
        }
        case 'SUMPRODUCT': {
          if (args.length < 1) throw new FormulaError('#VALUE!');
          const cols = args.map((a) => resolveRangeScalars(currentSheet, a));
          const len = cols[0].length;
          let total = 0;
          for (let i = 0; i < len; i++) {
            let prod = 1;
            for (const c of cols) {
              const v = c[i];
              prod *= typeof v === 'number' ? v : 0;
            }
            total += prod;
          }
          return total;
        }
        case 'IF': {
          const cond = toBool(asScalar(args[0] ?? null));
          if (cond) return args[1] !== undefined ? asScalar(args[1]) : true;
          return args[2] !== undefined ? asScalar(args[2]) : false;
        }
        case 'IFS': {
          for (let i = 0; i + 1 < args.length; i += 2) {
            if (toBool(asScalar(args[i]))) return asScalar(args[i + 1]);
          }
          throw new FormulaError('#N/A');
        }
        case 'AND': {
          return allScalars().every((v) => toBool(v));
        }
        case 'OR': {
          return allScalars().some((v) => toBool(v));
        }
        case 'NOT': {
          return !toBool(asScalar(args[0] ?? false));
        }
        case 'XOR': {
          const trues = allScalars().filter((v) => toBool(v)).length;
          return trues % 2 === 1;
        }
        case 'ABS':
          return Math.abs(toNum(asScalar(args[0] ?? 0)));
        case 'SQRT': {
          const n = toNum(asScalar(args[0] ?? 0));
          if (n < 0) throw new FormulaError('#NUM!');
          return Math.sqrt(n);
        }
        case 'POWER':
          return Math.pow(toNum(asScalar(args[0] ?? 0)), toNum(asScalar(args[1] ?? 1)));
        case 'MOD': {
          const a = toNum(asScalar(args[0] ?? 0));
          const b = toNum(asScalar(args[1] ?? 1));
          if (b === 0) throw new FormulaError('#DIV/0!');
          return a % b;
        }
        case 'ROUND': {
          const n = toNum(asScalar(args[0] ?? 0));
          const d = args[1] !== undefined ? Math.trunc(toNum(asScalar(args[1]))) : 0;
          const factor = Math.pow(10, d);
          return Math.round(n * factor) / factor;
        }
        case 'ROUNDUP': {
          const n = toNum(asScalar(args[0] ?? 0));
          const d = args[1] !== undefined ? Math.trunc(toNum(asScalar(args[1]))) : 0;
          const factor = Math.pow(10, d);
          return (n >= 0 ? Math.ceil(n * factor) : Math.floor(n * factor)) / factor;
        }
        case 'ROUNDDOWN':
        case 'INT': {
          const n = toNum(asScalar(args[0] ?? 0));
          if (name === 'INT') return Math.floor(n);
          const d = args[1] !== undefined ? Math.trunc(toNum(asScalar(args[1]))) : 0;
          const factor = Math.pow(10, d);
          return Math.trunc(n * factor) / factor;
        }
        case 'FLOOR': {
          const n = toNum(asScalar(args[0] ?? 0));
          const sig = args[1] !== undefined ? toNum(asScalar(args[1])) : 1;
          if (sig === 0) throw new FormulaError('#DIV/0!');
          return Math.floor(n / sig) * sig;
        }
        case 'CEILING': {
          const n = toNum(asScalar(args[0] ?? 0));
          const sig = args[1] !== undefined ? toNum(asScalar(args[1])) : 1;
          if (sig === 0) throw new FormulaError('#DIV/0!');
          return Math.ceil(n / sig) * sig;
        }
        case 'LOG': {
          const n = toNum(asScalar(args[0] ?? 1));
          const base = args[1] !== undefined ? toNum(asScalar(args[1])) : 10;
          if (n <= 0 || base <= 0 || base === 1) throw new FormulaError('#NUM!');
          return Math.log(n) / Math.log(base);
        }
        case 'LN': {
          const n = toNum(asScalar(args[0] ?? 1));
          if (n <= 0) throw new FormulaError('#NUM!');
          return Math.log(n);
        }
        case 'EXP':
          return Math.exp(toNum(asScalar(args[0] ?? 0)));
        case 'PI':
          return Math.PI;
        case 'SIN':
          return Math.sin(toNum(asScalar(args[0] ?? 0)));
        case 'COS':
          return Math.cos(toNum(asScalar(args[0] ?? 0)));
        case 'TAN':
          return Math.tan(toNum(asScalar(args[0] ?? 0)));
        case 'RAND':
          return Math.random();
        case 'RANDBETWEEN': {
          const low = Math.ceil(toNum(asScalar(args[0] ?? 0)));
          const high = Math.floor(toNum(asScalar(args[1] ?? 100)));
          return Math.floor(Math.random() * (high - low + 1)) + low;
        }
        case 'CONCAT':
        case 'CONCATENATE':
          return allScalars().map(toStr).join('');
        case 'TEXTJOIN': {
          const delim = toStr(asScalar(args[0] ?? ''));
          const ignoreEmpty = toBool(asScalar(args[1] ?? true));
          const rest = args.slice(2).flatMap((a) => resolveRangeScalars(currentSheet, a)).map(toStr);
          return (ignoreEmpty ? rest.filter((s) => s !== '') : rest).join(delim);
        }
        case 'LEFT': {
          const s = toStr(asScalar(args[0] ?? ''));
          const n = args[1] !== undefined ? toNum(asScalar(args[1])) : 1;
          return s.slice(0, Math.max(0, n));
        }
        case 'RIGHT': {
          const s = toStr(asScalar(args[0] ?? ''));
          const n = args[1] !== undefined ? toNum(asScalar(args[1])) : 1;
          return n <= 0 ? '' : s.slice(-n);
        }
        case 'MID': {
          const s = toStr(asScalar(args[0] ?? ''));
          const start = Math.max(1, Math.trunc(toNum(asScalar(args[1] ?? 1))));
          const count = Math.max(0, Math.trunc(toNum(asScalar(args[2] ?? 0))));
          return s.slice(start - 1, start - 1 + count);
        }
        case 'LEN':
          return toStr(asScalar(args[0] ?? '')).length;
        case 'UPPER':
          return toStr(asScalar(args[0] ?? '')).toUpperCase();
        case 'LOWER':
          return toStr(asScalar(args[0] ?? '')).toLowerCase();
        case 'PROPER':
          return toStr(asScalar(args[0] ?? '')).replace(/\b\w/g, (c) => c.toUpperCase());
        case 'TRIM':
          return toStr(asScalar(args[0] ?? '')).trim().replace(/\s+/g, ' ');
        case 'SUBSTITUTE': {
          const text = toStr(asScalar(args[0] ?? ''));
          const oldText = toStr(asScalar(args[1] ?? ''));
          const newText = toStr(asScalar(args[2] ?? ''));
          return oldText ? text.split(oldText).join(newText) : text;
        }
        case 'FIND':
        case 'SEARCH': {
          const needle = toStr(asScalar(args[0] ?? ''));
          const hay = toStr(asScalar(args[1] ?? ''));
          const start = args[2] !== undefined ? Math.max(1, toNum(asScalar(args[2]))) - 1 : 0;
          const idx =
            name === 'SEARCH'
              ? hay.toLowerCase().indexOf(needle.toLowerCase(), start)
              : hay.indexOf(needle, start);
          if (idx === -1) throw new FormulaError('#VALUE!');
          return idx + 1;
        }
        case 'VALUE':
          return toNum(asScalar(args[0] ?? 0));
        case 'TEXT': {
          const val = asScalar(args[0] ?? '');
          const fmt = toStr(asScalar(args[1] ?? '')).toLowerCase();
          if (fmt.includes('$')) return formatCellValue(toNum(val), 'currency');
          if (fmt.includes('%')) return formatCellValue(toNum(val), 'percent');
          return toStr(val);
        }
        case 'COUNTIF': {
          const rangeVals = resolveRangeScalars(currentSheet, args[0] ?? null);
          const crit = asScalar(args[1] ?? null);
          return rangeVals.filter((v) => matchesCriteria(v, crit)).length;
        }
        case 'SUMIF': {
          const rangeVals = resolveRangeScalars(currentSheet, args[0] ?? null);
          const crit = asScalar(args[1] ?? null);
          const sumVals = args[2] !== undefined ? resolveRangeScalars(currentSheet, args[2]) : rangeVals;
          let sum = 0;
          for (let i = 0; i < rangeVals.length; i++) {
            if (matchesCriteria(rangeVals[i], crit) && typeof sumVals[i] === 'number') {
              sum += sumVals[i] as number;
            }
          }
          return sum;
        }
        case 'AVERAGEIF': {
          const rangeVals = resolveRangeScalars(currentSheet, args[0] ?? null);
          const crit = asScalar(args[1] ?? null);
          const avgVals = args[2] !== undefined ? resolveRangeScalars(currentSheet, args[2]) : rangeVals;
          let sum = 0;
          let count = 0;
          for (let i = 0; i < rangeVals.length; i++) {
            if (matchesCriteria(rangeVals[i], crit) && typeof avgVals[i] === 'number') {
              sum += avgVals[i] as number;
              count++;
            }
          }
          if (count === 0) throw new FormulaError('#DIV/0!');
          return sum / count;
        }
        case 'VLOOKUP': {
          const needle = asScalar(args[0] ?? null);
          const matrix = resolveRangeMatrixValues(currentSheet, args[1] ?? null);
          const colIdx = Math.trunc(toNum(asScalar(args[2] ?? 1))) - 1;
          const approx = args[3] !== undefined ? toBool(asScalar(args[3])) : true;
          if (colIdx < 0 || matrix.length === 0 || colIdx >= matrix[0].length) throw new FormulaError('#REF!');
          for (const row of matrix) {
            const first = row[0];
            if (!approx) {
              if (toStr(first).toLowerCase() === toStr(needle).toLowerCase()) return row[colIdx];
            } else if (typeof first === 'number' && typeof needle === 'number') {
              if (first === needle) return row[colIdx];
            }
          }
          if (approx && typeof needle === 'number') {
            let best: CellScalar[] | null = null;
            for (const row of matrix) {
              if (typeof row[0] === 'number' && row[0] <= needle) best = row;
            }
            if (best) return best[colIdx];
          }
          throw new FormulaError('#N/A');
        }
        case 'HLOOKUP': {
          const needle = asScalar(args[0] ?? null);
          const matrix = resolveRangeMatrixValues(currentSheet, args[1] ?? null);
          const rowIdx = Math.trunc(toNum(asScalar(args[2] ?? 1))) - 1;
          if (rowIdx < 0 || rowIdx >= matrix.length) throw new FormulaError('#REF!');
          const colFound = matrix[0].findIndex((v) => toStr(v).toLowerCase() === toStr(needle).toLowerCase());
          if (colFound === -1) throw new FormulaError('#N/A');
          return matrix[rowIdx][colFound];
        }
        case 'INDEX': {
          const matrix = resolveRangeMatrixValues(currentSheet, args[0] ?? null);
          const r = Math.max(1, Math.trunc(toNum(asScalar(args[1] ?? 1)))) - 1;
          const c = args[2] !== undefined ? Math.max(1, Math.trunc(toNum(asScalar(args[2])))) - 1 : 0;
          if (!matrix[r] || matrix[r][c] === undefined) throw new FormulaError('#REF!');
          return matrix[r][c];
        }
        case 'MATCH': {
          const needle = asScalar(args[0] ?? null);
          const list = resolveRangeScalars(currentSheet, args[1] ?? null);
          const idx = list.findIndex((v) => toStr(v).toLowerCase() === toStr(needle).toLowerCase());
          if (idx === -1) throw new FormulaError('#N/A');
          return idx + 1;
        }
        case 'TODAY': {
          const now = new Date();
          return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        }
        case 'NOW':
          return new Date().toISOString().replace('T', ' ').slice(0, 19);
        case 'YEAR':
          return new Date(toStr(asScalar(args[0] ?? ''))).getFullYear();
        case 'MONTH':
          return new Date(toStr(asScalar(args[0] ?? ''))).getMonth() + 1;
        case 'DAY':
          return new Date(toStr(asScalar(args[0] ?? ''))).getDate();
        default:
          throw new FormulaError('#NAME?');
      }
    };

    const parsePrimary = (): EvalValue => {
      const tok = peek();
      if (tok.type === 'number') {
        consume();
        return Number(tok.value);
      }
      if (tok.type === 'string') {
        consume();
        return tok.value;
      }
      if (tok.type === 'bool') {
        consume();
        return tok.value === 'TRUE';
      }
      if (tok.type === 'cell') {
        consume();
        const res = evalCell(currentSheet, tok.value);
        if (res.error) throw new FormulaError(res.error);
        return res.value;
      }
      if (tok.type === 'range') {
        consume();
        return { isRange: true, ref: tok.value };
      }
      if (tok.type === 'sheetRef') {
        consume();
        const [sheetName, ref] = tok.value.split('!');
        if (ref.includes(':')) {
          return { isRange: true, sheetName, ref };
        }
        const target = resolveSheet(currentSheet, sheetName);
        const res = evalCell(target, ref);
        if (res.error) throw new FormulaError(res.error);
        return res.value;
      }
      if (tok.type === 'ident') {
        consume();
        if (peek().type === 'paren' && peek().value === '(') {
          consume(); // '('
          // Special lazy handling for IFERROR(expr, fallback)
          if (tok.value === 'IFERROR') {
            const firstStart = pos;
            let depth = 0;
            let splitPos = -1;
            while (pos < tokens.length && tokens[pos].type !== 'eof') {
              if (tokens[pos].type === 'paren' && tokens[pos].value === '(') depth++;
              else if (tokens[pos].type === 'paren' && tokens[pos].value === ')') {
                if (depth === 0) break;
                depth--;
              } else if (tokens[pos].type === 'comma' && depth === 0 && splitPos === -1) {
                splitPos = pos;
              }
              pos++;
            }
            if (peek().type !== 'paren' || peek().value !== ')') throw new FormulaError('#SYNTAX!');
            const endPos = pos;
            consume(); // ')'
            if (splitPos === -1) throw new FormulaError('#VALUE!');
            const firstTokens = [...tokens.slice(firstStart, splitPos), { type: 'eof' as const, value: '' }];
            const secondTokens = [...tokens.slice(splitPos + 1, endPos), { type: 'eof' as const, value: '' }];
            try {
              return parseAndEval(firstTokens, currentSheet);
            } catch {
              return parseAndEval(secondTokens, currentSheet);
            }
          }

          const args: EvalValue[] = [];
          if (!(peek().type === 'paren' && peek().value === ')')) {
            while (true) {
              args.push(parseComparison());
              if (peek().type === 'comma') {
                consume();
              } else {
                break;
              }
            }
          }
          if (peek().type !== 'paren' || peek().value !== ')') throw new FormulaError('#SYNTAX!');
          consume(); // ')'
          return callFunction(tok.value, args);
        }
        throw new FormulaError('#NAME?');
      }
      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const inner = parseComparison();
        if (peek().type !== 'paren' || peek().value !== ')') throw new FormulaError('#SYNTAX!');
        consume();
        return inner;
      }
      throw new FormulaError('#SYNTAX!');
    };

    const result = asScalar(parseComparison());
    if (peek().type !== 'eof') throw new FormulaError('#SYNTAX!');
    return result;
  };

  const out: Record<string, Record<string, EvaluatedCell>> = {};
  for (const sheet of sheets) {
    const map: Record<string, EvaluatedCell> = {};
    for (const key of Object.keys(sheet.cells)) {
      map[normalizeCellKey(key)] = evalCell(sheet, key);
    }
    out[sheet.id] = map;
  }
  return out;
}
