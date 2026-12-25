import LZString from 'lz-string';
import JSZip from 'jszip';
import QRCode from 'qrcode';
import type { SerializedShareBundle, SharePermission, WorkspaceFile } from '../types/workspace';
import { triggerDownload } from './xlsxAdapter';

const SHARE_HASH_PREFIX = '#share=';

export function encodeSharePayload(
  file: WorkspaceFile,
  permission: SharePermission,
  author = 'Workspace Owner',
  embeddedDataUrl?: string,
): string {
  const bundle: SerializedShareBundle = {
    version: 1,
    permission,
    author,
    sharedAt: Date.now(),
    file: {
      ...file,
      sharedMeta: {
        permission,
        originAuthor: author,
        roomId: file.sharedMeta?.roomId,
      },
    },
    embeddedDataUrl,
  };
  const json = JSON.stringify(bundle);
  return LZString.compressToEncodedURIComponent(json);
}

export function buildShareUrl(encoded: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${SHARE_HASH_PREFIX}${encoded}`;
}

export function decodeShareFromHash(hash: string): SerializedShareBundle | null {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  try {
    const compressed = hash.slice(SHARE_HASH_PREFIX.length);
    const json = LZString.decompressFromEncodedURIComponent(compressed);
    if (!json) return null;
    const parsed = JSON.parse(json) as SerializedShareBundle;
    if (parsed && parsed.version === 1 && parsed.file && parsed.file.payload) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function generateQrSvg(text: string): Promise<string> {
  try {
    return await QRCode.toString(text, {
      type: 'svg',
      margin: 2,
      width: 180,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
  } catch {
    return '';
  }
}

export async function createServerShareLink(
  file: WorkspaceFile,
  permission: SharePermission,
  author: string,
): Promise<{ id: string; url: string } | null> {
  try {
    const res = await fetch('/api/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, permission, author }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id: string };
    const url = `${window.location.origin}${window.location.pathname}?s=${encodeURIComponent(data.id)}`;
    return { id: data.id, url };
  } catch {
    return null;
  }
}

export async function fetchServerShare(shareId: string): Promise<SerializedShareBundle | null> {
  try {
    const res = await fetch(`/api/shares/${encodeURIComponent(shareId)}`);
    if (!res.ok) return null;
    return (await res.json()) as SerializedShareBundle;
  } catch {
    return null;
  }
}

export async function exportWorkspaceBundleZip(
  files: WorkspaceFile[],
  getBlob?: (blobKey: string) => Promise<Blob | null>,
): Promise<void> {
  const zip = new JSZip();
  zip.file(
    'workspace.omnidesk.json',
    JSON.stringify({ version: 1, exportedAt: Date.now(), files }, null, 2),
  );

  // Also include human-friendly files inside /files/
  const mediaFolder = zip.folder('media-blobs');
  for (const f of files) {
    if (f.payload.kind === 'code') {
      zip.file(`files/${f.name}`, f.payload.data.code);
    } else if (f.payload.kind === 'document') {
      zip.file(`files/${f.name}.html`, f.payload.data.html);
    } else if (
      (f.payload.kind === 'image' || f.payload.kind === 'video' || f.payload.kind === 'audio') &&
      f.payload.data.blobKey &&
      getBlob &&
      mediaFolder
    ) {
      const blob = await getBlob(f.payload.data.blobKey);
      if (blob) {
        mediaFolder.file(f.payload.data.blobKey, blob);
      }
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `omnidesk-workspace-${new Date().toISOString().slice(0, 10)}.zip`);
}

export async function importWorkspaceBundleZip(
  file: File,
  putBlob: (blobKey: string, blob: Blob) => Promise<void>,
): Promise<WorkspaceFile[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const manifest = zip.file('workspace.omnidesk.json');
  if (!manifest) {
    throw new Error('Not a valid OmniDesk workspace bundle (missing workspace.omnidesk.json)');
  }
  const parsed = JSON.parse(await manifest.async('string')) as { files: WorkspaceFile[] };
  for (const f of parsed.files) {
    if (
      (f.payload.kind === 'image' || f.payload.kind === 'video' || f.payload.kind === 'audio') &&
      f.payload.data.blobKey
    ) {
      const blobEntry = zip.file(`media-blobs/${f.payload.data.blobKey}`);
      if (blobEntry) {
        const ab = await blobEntry.async('arraybuffer');
        await putBlob(f.payload.data.blobKey, new Blob([ab], { type: f.payload.data.mimeType }));
      }
    }
  }
  return parsed.files;
}

export function createBroadcastSync(
  channelName: string,
  onReceiveFile: (file: WorkspaceFile) => void,
): { broadcast: (file: WorkspaceFile) => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') {
    return { broadcast: () => {}, close: () => {} };
  }
  const ch = new BroadcastChannel(channelName);
  ch.onmessage = (ev) => {
    if (ev.data?.type === 'FILE_SYNC' && ev.data?.file) {
      onReceiveFile(ev.data.file as WorkspaceFile);
    }
  };
  return {
    broadcast: (file: WorkspaceFile) => {
      try {
        ch.postMessage({ type: 'FILE_SYNC', file });
      } catch {
        // Ignore non-cloneable edge cases
      }
    },
    close: () => ch.close(),
  };
}
