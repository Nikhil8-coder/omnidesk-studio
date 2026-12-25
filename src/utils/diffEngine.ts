export interface DiffLine {
  type: 'equal' | 'add' | 'remove';
  leftLineNo: number | null;
  rightLineNo: number | null;
  text: string;
}

/**
 * Computes a clean line-by-line diff using LCS dynamic programming.
 */
export function computeLineDiff(leftText: string, rightText: string): DiffLine[] {
  const a = leftText.split(/\r?\n/);
  const b = rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Guard huge inputs by falling back to simple prefix/suffix match
  if (m * n > 250000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ type: 'equal', leftLineNo: i + 1, rightLineNo: i + 1, text: a[i] });
      } else {
        if (i < m) out.push({ type: 'remove', leftLineNo: i + 1, rightLineNo: null, text: a[i] });
        if (i < n) out.push({ type: 'add', leftLineNo: null, rightLineNo: i + 1, text: b[i] });
      }
    }
    return out;
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'equal', leftLineNo: i + 1, rightLineNo: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'remove', leftLineNo: i + 1, rightLineNo: null, text: a[i] });
      i++;
    } else {
      result.push({ type: 'add', leftLineNo: null, rightLineNo: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: 'remove', leftLineNo: i + 1, rightLineNo: null, text: a[i] });
    i++;
  }
  while (j < n) {
    result.push({ type: 'add', leftLineNo: null, rightLineNo: j + 1, text: b[j] });
    j++;
  }
  return result;
}
