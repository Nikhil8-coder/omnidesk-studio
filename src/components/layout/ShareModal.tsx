import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  Globe,
  Link2,
  Pencil,
  QrCode,
  Radio,
  Share2,
  X,
} from 'lucide-react';
import type { SharePermission, WorkspaceFile } from '../../types/workspace';
import {
  buildShareUrl,
  createServerShareLink,
  encodeSharePayload,
  generateQrSvg,
} from '../../engines/shareEngine';
import { triggerDownload } from '../../engines/xlsxAdapter';

interface ShareModalProps {
  file: WorkspaceFile;
  onClose: () => void;
  onResolveBlobDataUrl?: (file: WorkspaceFile) => Promise<string | undefined>;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  file,
  onClose,
  onResolveBlobDataUrl,
}) => {
  const [permission, setPermission] = useState<SharePermission>('view');
  const [author, setAuthor] = useState<string>('Workspace Lead');
  const [shareUrl, setShareUrl] = useState<string>('');
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');

  useEffect(() => {
    let active = true;
    (async () => {
      let embeddedDataUrl: string | undefined;
      if (
        (file.kind === 'image' || file.kind === 'audio' || file.kind === 'video') &&
        onResolveBlobDataUrl
      ) {
        embeddedDataUrl = await onResolveBlobDataUrl(file);
      }
      const encoded = encodeSharePayload(file, permission, author, embeddedDataUrl);
      const url = buildShareUrl(encoded);
      if (!active) return;
      setShareUrl(url);

      const svg = await generateQrSvg(url.length < 1800 ? url : window.location.href);
      if (active) setQrSvg(svg);
    })();
    return () => {
      active = false;
    };
  }, [file, permission, author, onResolveBlobDataUrl]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setStatusMsg('Copy manually from the input field.');
    }
  };

  const handlePublishServerLink = async () => {
    setStatusMsg('Publishing short share link to local/cloud share server...');
    const created = await createServerShareLink(file, permission, author);
    if (created) {
      setServerUrl(created.url);
      setStatusMsg('Short server share link generated!');
    } else {
      setStatusMsg('Share API server offline (static GitHub Pages mode active — use Instant URL Link above!).');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `OmniDesk Share: ${file.name}`,
          text: `Open "${file.name}" in OmniDesk Studio (${permission === 'view' ? 'View Only' : 'Editable'})`,
          url: serverUrl ?? shareUrl,
        });
      } catch {
        // user cancelled
      }
    }
  };

  const handleDownloadJsonSnapshot = () => {
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${file.name}.omnidesk.json`);
  };

  const urlTooLongForQr = shareUrl.length >= 1800;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Share &ldquo;{file.name}&rdquo;</h2>
              <p className="text-xs text-slate-400">Works on GitHub Pages, local browsers, and self-hosted servers</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-sm">
          {/* Access Mode & Author */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Link Access Mode</label>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setPermission('view')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                    permission === 'view'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> Read-Only
                </button>
                <button
                  type="button"
                  onClick={() => setPermission('edit')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                    permission === 'edit'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" /> Can Edit
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Shared By</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                placeholder="Your name"
              />
            </div>
          </div>

          {/* Instant Compressed URL Share (Zero Backend!) */}
          <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-300 flex items-center gap-1.5">
                <Globe className="w-4 h-4" /> Instant Zero-Backend Share Link (LZ-Compressed)
              </span>
              <span className="text-[11px] text-slate-500">{shareUrl.length.toLocaleString()} chars</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={shareUrl}
                className="flex-1 bg-slate-900 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'instant')}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                {copied === 'instant' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied === 'instant' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Optional Share Server Short Link + Multi-Tab Live Broadcast */}
          <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                <Radio className="w-4 h-4" /> Live Sync &amp; Short Server Link
              </span>
              <button
                type="button"
                onClick={handlePublishServerLink}
                className="px-2.5 py-1 rounded-md bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/35 text-xs font-medium flex items-center gap-1"
              >
                <Link2 className="w-3.5 h-3.5" /> Generate Short Link
              </button>
            </div>
            {serverUrl && (
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={serverUrl}
                  className="flex-1 bg-slate-900 border border-emerald-600/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-200"
                />
                <button
                  type="button"
                  onClick={() => copyText(serverUrl, 'server')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  {copied === 'server' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
            <p className="text-[11px] text-slate-400">
              Edits automatically sync across browser tabs via <code className="text-slate-300">BroadcastChannel</code>, and via WebSocket rooms when hosted with <code className="text-slate-300">npm start</code>.
            </p>
            {statusMsg && <p className="text-xs text-sky-300">{statusMsg}</p>}
          </div>

          {/* QR Code & Export Actions */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            {qrSvg && (
              <div className="p-2 bg-white rounded-xl shrink-0" title="Scan to open">
                <div className="w-28 h-28 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              </div>
            )}
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <QrCode className="w-4 h-4 text-indigo-400" />
                {urlTooLongForQr
                  ? 'QR points to app URL (payload too large for QR; use Copy link)'
                  : 'Scan QR code to open directly on mobile or tablet'}
              </div>
              <div className="flex flex-wrap gap-2">
                {typeof navigator !== 'undefined' && 'share' in navigator && (
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" /> System Share
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadJsonSnapshot}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export .omnidesk.json
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
