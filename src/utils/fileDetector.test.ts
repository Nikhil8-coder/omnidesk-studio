import { describe, expect, it } from 'vitest';
import { detectFileModule } from './fileDetector';
import { computeLineDiff } from './diffEngine';

describe('fileDetector & diffEngine', () => {
  it('routes office, code, and media extensions to the right modules', () => {
    expect(detectFileModule('budget.xlsx').kind).toBe('spreadsheet');
    expect(detectFileModule('metrics.csv').kind).toBe('spreadsheet');
    expect(detectFileModule('pitch.pptx').kind).toBe('slides');
    expect(detectFileModule('contract.docx').kind).toBe('document');
    expect(detectFileModule('server.ts')).toMatchObject({ kind: 'code', language: 'typescript' });
    expect(detectFileModule('app.py')).toMatchObject({ kind: 'code', language: 'python' });
    expect(detectFileModule('Dockerfile')).toMatchObject({ kind: 'code', language: 'dockerfile' });
    expect(detectFileModule('photo.png').kind).toBe('image');
    expect(detectFileModule('clip.mp4').kind).toBe('video');
    expect(detectFileModule('track.wav').kind).toBe('audio');
  });

  it('computes accurate LCS line diffs', () => {
    const diff = computeLineDiff('a\nb\nc', 'a\nb2\nc\nd');
    expect(diff.some((l) => l.type === 'remove' && l.text === 'b')).toBe(true);
    expect(diff.some((l) => l.type === 'add' && l.text === 'b2')).toBe(true);
    expect(diff.some((l) => l.type === 'add' && l.text === 'd')).toBe(true);
  });
});
