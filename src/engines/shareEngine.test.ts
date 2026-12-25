import { describe, expect, it } from 'vitest';
import { decodeShareFromHash, encodeSharePayload } from './shareEngine';
import type { WorkspaceFile } from '../types/workspace';

describe('shareEngine', () => {
  it('encodes and decodes a shared file payload losslessly with permissions', () => {
    const file: WorkspaceFile = {
      id: 'doc-1',
      name: 'Release_Notes.docx',
      folder: 'Docs',
      kind: 'document',
      createdAt: 1000,
      updatedAt: 2000,
      payload: {
        kind: 'document',
        data: {
          html: '<h1>Hello World</h1><p>Verified release</p>',
          pageView: true,
        },
      },
    };

    const encoded = encodeSharePayload(file, 'view', 'QA Lead');
    const decoded = decodeShareFromHash(`#share=${encoded}`);

    expect(decoded).not.toBeNull();
    expect(decoded?.permission).toBe('view');
    expect(decoded?.author).toBe('QA Lead');
    expect(decoded?.file.name).toBe('Release_Notes.docx');
    expect(decoded?.file.payload.kind).toBe('document');
    if (decoded?.file.payload.kind === 'document') {
      expect(decoded.file.payload.data.html).toContain('Verified release');
    }
  });

  it('returns null for invalid share hashes', () => {
    expect(decodeShareFromHash('')).toBeNull();
    expect(decodeShareFromHash('#share=invalid-corrupted-payload')).toBeNull();
  });
});
