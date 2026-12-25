import type { WorkspaceFile } from '../types/workspace';

const DB_NAME = 'omnidesk-studio-db';
const DB_VERSION = 1;
const FILES_STORE = 'files';
const BLOBS_STORE = 'blobs';
const LOCAL_FALLBACK_KEY = 'omnidesk-studio-files-v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOBS_STORE)) {
        db.createObjectStore(BLOBS_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open DB'));
  });
}

export async function getAllWorkspaceFiles(): Promise<WorkspaceFile[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(FILES_STORE, 'readonly');
      const store = tx.objectStore(FILES_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as WorkspaceFile[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as WorkspaceFile[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveWorkspaceFile(file: WorkspaceFile): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FILES_STORE, 'readwrite');
      tx.objectStore(FILES_STORE).put(file);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const all = await getAllWorkspaceFiles();
    const idx = all.findIndex((f) => f.id === file.id);
    if (idx >= 0) all[idx] = file;
    else all.push(file);
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(all));
  }
}

export async function deleteWorkspaceFile(id: string, blobKey?: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([FILES_STORE, BLOBS_STORE], 'readwrite');
      tx.objectStore(FILES_STORE).delete(id);
      if (blobKey) tx.objectStore(BLOBS_STORE).delete(blobKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const all = (await getAllWorkspaceFiles()).filter((f) => f.id !== id);
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(all));
  }
}

export async function putMediaBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOBS_STORE, 'readwrite');
      tx.objectStore(BLOBS_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback ignored for very large blobs when IDB unavailable
  }
}

export async function getMediaBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(BLOBS_STORE, 'readonly');
      const req = tx.objectStore(BLOBS_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function createSeedWorkspaceFiles(): WorkspaceFile[] {
  const now = Date.now();

  const sampleSheet: WorkspaceFile = {
    id: 'sample-sheet-q4',
    name: 'Q4_Revenue_Forecast.xlsx',
    folder: 'Finance',
    kind: 'spreadsheet',
    createdAt: now - 500000,
    updatedAt: now - 100000,
    payload: {
      kind: 'spreadsheet',
      data: {
        activeSheetId: 'sheet-summary',
        sheets: [
          {
            id: 'sheet-summary',
            name: 'Revenue',
            frozenRows: 1,
            colWidths: { 0: 180, 1: 120, 2: 120, 3: 120, 4: 130, 5: 120 },
            rowHeights: {},
            charts: [
              {
                id: 'chart-1',
                title: 'Regional Revenue Breakdown ($)',
                type: 'bar',
                range: 'A1:D5',
              },
            ],
            cells: {
              A1: { raw: 'Product Line', style: { bold: true, bg: '#1e293b', color: '#f8fafc' } },
              B1: { raw: 'Q1 Actual', style: { bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' } },
              C1: { raw: 'Q2 Actual', style: { bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' } },
              D1: { raw: 'Q3 Forecast', style: { bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' } },
              E1: { raw: 'Annual Total', style: { bold: true, bg: '#1e293b', color: '#38bdf8', align: 'right' } },
              F1: { raw: 'Growth %', style: { bold: true, bg: '#1e293b', color: '#34d399', align: 'right' } },

              A2: { raw: 'Cloud Workspace Pro' },
              B2: { raw: '145000', style: { numberFormat: 'currency', align: 'right' } },
              C2: { raw: '168000', style: { numberFormat: 'currency', align: 'right' } },
              D2: { raw: '194000', style: { numberFormat: 'currency', align: 'right' } },
              E2: { raw: '=SUM(B2:D2)', style: { bold: true, numberFormat: 'currency', align: 'right' } },
              F2: { raw: '=(D2-B2)/B2', style: { numberFormat: 'percent', align: 'right', color: '#34d399' } },

              A3: { raw: 'Enterprise AI API' },
              B3: { raw: '98000', style: { numberFormat: 'currency', align: 'right' } },
              C3: { raw: '124500', style: { numberFormat: 'currency', align: 'right' } },
              D3: { raw: '158000', style: { numberFormat: 'currency', align: 'right' } },
              E3: { raw: '=SUM(B3:D3)', style: { bold: true, numberFormat: 'currency', align: 'right' } },
              F3: { raw: '=(D3-B3)/B3', style: { numberFormat: 'percent', align: 'right', color: '#34d399' } },

              A4: { raw: 'Media Streaming SDK' },
              B4: { raw: '62000', style: { numberFormat: 'currency', align: 'right' } },
              C4: { raw: '71000', style: { numberFormat: 'currency', align: 'right' } },
              D4: { raw: '84500', style: { numberFormat: 'currency', align: 'right' } },
              E4: { raw: '=SUM(B4:D4)', style: { bold: true, numberFormat: 'currency', align: 'right' } },
              F4: { raw: '=(D4-B4)/B4', style: { numberFormat: 'percent', align: 'right', color: '#34d399' } },

              A5: { raw: 'Security Compliance' },
              B5: { raw: '54000', style: { numberFormat: 'currency', align: 'right' } },
              C5: { raw: '59500', style: { numberFormat: 'currency', align: 'right' } },
              D5: { raw: '69000', style: { numberFormat: 'currency', align: 'right' } },
              E5: { raw: '=SUM(B5:D5)', style: { bold: true, numberFormat: 'currency', align: 'right' } },
              F5: { raw: '=(D5-B5)/B5', style: { numberFormat: 'percent', align: 'right', color: '#34d399' } },

              A6: { raw: 'Grand Total', style: { bold: true, bg: '#0f172a', color: '#e2e8f0' } },
              B6: { raw: '=SUM(B2:B5)', style: { bold: true, bg: '#0f172a', numberFormat: 'currency', align: 'right' } },
              C6: { raw: '=SUM(C2:C5)', style: { bold: true, bg: '#0f172a', numberFormat: 'currency', align: 'right' } },
              D6: { raw: '=SUM(D2:D5)', style: { bold: true, bg: '#0f172a', numberFormat: 'currency', align: 'right' } },
              E6: { raw: '=SUM(E2:E5)', style: { bold: true, bg: '#0f172a', color: '#38bdf8', numberFormat: 'currency', align: 'right' } },
              F6: { raw: '=AVERAGE(F2:F5)', style: { bold: true, bg: '#0f172a', color: '#34d399', numberFormat: 'percent', align: 'right' } },

              A8: { raw: 'KPI Summary', style: { bold: true, color: '#a5b4fc' } },
              A9: { raw: 'Top Line Item' },
              B9: { raw: '=INDEX(A2:A5,MATCH(MAX(E2:E5),E2:E5,0))', style: { bold: true } },
              A10: { raw: 'Target Status' },
              B10: { raw: '=IF(E6>1200000,"EXCEEDS TARGET","ON TRACK")', style: { bold: true, color: '#34d399' } },
            },
          },
          {
            id: 'sheet-costs',
            name: 'Expenses',
            frozenRows: 1,
            colWidths: { 0: 190, 1: 140, 2: 140 },
            rowHeights: {},
            charts: [],
            cells: {
              A1: { raw: 'Department', style: { bold: true, bg: '#1e293b', color: '#f8fafc' } },
              B1: { raw: 'Budget', style: { bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' } },
              C1: { raw: 'Net Margin vs Rev', style: { bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' } },
              A2: { raw: 'Cloud Infrastructure' },
              B2: { raw: '185000', style: { numberFormat: 'currency', align: 'right' } },
              C2: { raw: '=Revenue!E6-B2', style: { numberFormat: 'currency', align: 'right' } },
              A3: { raw: 'R&D Engineering' },
              B3: { raw: '320000', style: { numberFormat: 'currency', align: 'right' } },
              C3: { raw: '=C2-B3', style: { numberFormat: 'currency', align: 'right' } },
            },
          },
        ],
      },
    },
  };

  const sampleSlides: WorkspaceFile = {
    id: 'sample-slides-launch',
    name: 'OmniDesk_Launch_Deck.pptx',
    folder: 'Presentations',
    kind: 'slides',
    createdAt: now - 450000,
    updatedAt: now - 90000,
    payload: {
      kind: 'slides',
      data: {
        themeId: 'midnight',
        activeSlideId: 'slide-1',
        slides: [
          {
            id: 'slide-1',
            title: 'Hero Intro',
            background: '#090d1a',
            transition: 'fade',
            notes: 'Welcome stakeholders! Highlight that OmniDesk Studio unifies Spreadsheets, Slides, Documents, Code IDE, and Media Studio in a single shareable web workspace.',
            elements: [
              {
                id: 's1-badge',
                kind: 'shape',
                shapeVariant: 'badge',
                x: 68,
                y: 74,
                w: 220,
                h: 36,
                zIndex: 1,
                bg: '#312e81',
                borderColor: '#6366f1',
                borderWidth: 1,
                borderRadius: 18,
                text: 'ENTERPRISE SUITE v1.0',
                fontSize: 13,
                bold: true,
                color: '#c7d2fe',
                align: 'center',
              },
              {
                id: 's1-title',
                kind: 'text',
                x: 68,
                y: 135,
                w: 820,
                h: 120,
                zIndex: 2,
                text: 'OmniDesk Studio\nUnified Office, Code & Media Suite',
                fontSize: 42,
                bold: true,
                color: '#f8fafc',
                bg: 'transparent',
                align: 'left',
              },
              {
                id: 's1-sub',
                kind: 'text',
                x: 68,
                y: 280,
                w: 740,
                h: 72,
                zIndex: 3,
                text: 'Spreadsheets with live Excel formulas, PowerPoint decks, Word documents, 25+ language Code IDE, and Image/Video/Audio studios — all instantly shareable.',
                fontSize: 19,
                color: '#94a3b8',
                bg: 'transparent',
                align: 'left',
              },
              {
                id: 's1-accent',
                kind: 'shape',
                shapeVariant: 'rounded',
                x: 68,
                y: 390,
                w: 824,
                h: 88,
                zIndex: 4,
                bg: '#0f172a',
                borderColor: '#334155',
                borderWidth: 1,
                borderRadius: 14,
                text: 'Excel (.xlsx)   •   PowerPoint (.pptx)   •   Word (.docx)   •   Code IDE   •   Media Studio',
                fontSize: 17,
                bold: true,
                color: '#38bdf8',
                align: 'center',
              },
            ],
          },
          {
            id: 'slide-2',
            title: 'Architecture & Capabilities',
            background: '#0f172a',
            transition: 'slide',
            notes: 'Walk through the native export formats and zero-backend compressed URL sharing plus WebSocket relay support.',
            elements: [
              {
                id: 's2-h1',
                kind: 'text',
                x: 60,
                y: 42,
                w: 840,
                h: 56,
                zIndex: 1,
                text: 'Built for Every Environment & Instant Sharing',
                fontSize: 32,
                bold: true,
                color: '#f8fafc',
                bg: 'transparent',
              },
              {
                id: 's2-card1',
                kind: 'shape',
                shapeVariant: 'rounded',
                x: 60,
                y: 125,
                w: 400,
                h: 170,
                zIndex: 2,
                bg: '#064e3b',
                borderColor: '#10b981',
                borderWidth: 1,
                borderRadius: 14,
                text: '50+ Excel Formulas & Charts\nNative .xlsx & .csv Import / Export',
                fontSize: 18,
                bold: true,
                color: '#ecfdf5',
                align: 'center',
              },
              {
                id: 's2-card2',
                kind: 'shape',
                shapeVariant: 'rounded',
                x: 500,
                y: 125,
                w: 400,
                h: 170,
                zIndex: 3,
                bg: '#1e3a8a',
                borderColor: '#3b82f6',
                borderWidth: 1,
                borderRadius: 14,
                text: 'TipTap Word Docs & Code IDE\n25+ Languages + Live HTML/JS Sandbox',
                fontSize: 18,
                bold: true,
                color: '#eff6ff',
                align: 'center',
              },
              {
                id: 's2-code',
                kind: 'code',
                x: 60,
                y: 325,
                w: 840,
                h: 155,
                zIndex: 4,
                bg: '#020617',
                borderColor: '#475569',
                borderWidth: 1,
                text: '// Share any file with one click — works on GitHub Pages & self-hosted Node\nconst url = buildShareUrl(encodeSharePayload(file, "view", "Lead Engineer"));',
                fontSize: 15,
                color: '#a5f3fc',
              },
            ],
          },
        ],
      },
    },
  };

  const sampleDoc: WorkspaceFile = {
    id: 'sample-doc-spec',
    name: 'Engineering_Design_Spec.docx',
    folder: 'Documents',
    kind: 'document',
    createdAt: now - 400000,
    updatedAt: now - 80000,
    payload: {
      kind: 'document',
      data: {
        pageView: true,
        headerText: 'CONFIDENTIAL • OMNIDESK ENGINEERING SPEC',
        footerText: 'OmniDesk Studio Workspace • Cross-Environment Release',
        html: `
          <h1>OmniDesk Studio — Product &amp; Technical Specification</h1>
          <p><strong>Version:</strong> 1.0.0 &nbsp;|&nbsp; <strong>Status:</strong> Production Ready &nbsp;|&nbsp; <strong>Compatibility:</strong> Web, PWA, GitHub Pages, Docker, Node.js</p>
          <h2>1. Executive Summary</h2>
          <p>OmniDesk Studio brings together <strong>Spreadsheets</strong>, <strong>Presentations</strong>, <strong>Rich Text Documents</strong>, a <strong>25+ Language Code IDE &amp; Live Viewer</strong>, and an <strong>Image / Video / Audio Media Studio</strong> inside a unified cross-platform workspace.</p>
          <h2>2. Core Module Capabilities</h2>
          <table>
            <thead>
              <tr><th>Module</th><th>Engine</th><th>Native Formats</th></tr>
            </thead>
            <tbody>
              <tr><td>Spreadsheet</td><td>Custom Recursive Formula Engine + SheetJS</td><td><code>.xlsx</code>, <code>.csv</code></td></tr>
              <tr><td>Slides</td><td>16:9 Vector Canvas + PptxGenJS + JSZip XML</td><td><code>.pptx</code>, Presenter Mode</td></tr>
              <tr><td>Documents</td><td>TipTap ProseMirror + Mammoth + Docx Packer</td><td><code>.docx</code>, <code>.md</code>, <code>.html</code>, PDF Print</td></tr>
              <tr><td>Code IDE</td><td>CodeMirror 6 + Sucrase Worker + Viewers</td><td>25+ Languages, Live HTML/JS/JSON/MD/SVG</td></tr>
              <tr><td>Media Studio</td><td>Canvas Filters + HTML5 Video + WebAudio EQ</td><td>PNG/JPG/SVG, MP4/WebM, WAV/MP3</td></tr>
            </tbody>
          </table>
          <h2>3. Verification Checklist</h2>
          <ul data-type="taskList">
            <li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>IndexedDB persistence for offline reliability and large media blobs</p></div></li>
            <li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Zero-backend LZ-compressed URL sharing + QR code + Read-Only viewer mode</p></div></li>
            <li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Optional Express + WebSocket live room relay server for multi-device collaboration</p></div></li>
          </ul>
          <blockquote>Tip: Click <strong>Share</strong> in the top toolbar to copy an instant compressed URL link, scan a QR code, or export this file directly as a Microsoft Word <code>.docx</code>!</blockquote>
        `,
      },
    },
  };

  const sampleHtmlCode: WorkspaceFile = {
    id: 'sample-code-html',
    name: 'interactive-dashboard.html',
    folder: 'Code Lab',
    kind: 'code',
    createdAt: now - 350000,
    updatedAt: now - 70000,
    payload: {
      kind: 'code',
      data: {
        language: 'html',
        viewerMode: 'split',
        code: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; font-family: system-ui, sans-serif; }
    body {
      margin: 0; padding: 24px; min-height: 100vh;
      background: linear-gradient(135deg, #090d1a 0%, #1e1b4b 100%);
      color: #f8fafc;
    }
    .card {
      max-width: 480px; margin: 0 auto; padding: 24px; border-radius: 16px;
      background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(99, 102, 241, 0.4);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.4);
    }
    button {
      background: #6366f1; color: white; border: none; padding: 10px 16px;
      border-radius: 8px; font-weight: 600; cursor: pointer;
    }
    button:hover { background: #4f46e5; }
    .metric { font-size: 2.4rem; font-weight: 800; color: #38bdf8; margin: 12px 0; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin-top:0">Live HTML + JS Sandbox</h2>
    <p style="color:#94a3b8">Edit HTML, CSS, or JavaScript on the left and watch the sandboxed preview update live.</p>
    <div class="metric" id="counter">0</div>
    <button onclick="bump()">Increment Counter</button>
  </div>
  <script>
    let count = 0;
    function bump() {
      count += 1;
      document.getElementById('counter').textContent = count;
      console.log('Counter updated to:', count);
    }
  </script>
</body>
</html>`,
      },
    },
  };

  const sampleTsCode: WorkspaceFile = {
    id: 'sample-code-ts',
    name: 'metricsEngine.ts',
    folder: 'Code Lab',
    kind: 'code',
    createdAt: now - 300000,
    updatedAt: now - 60000,
    payload: {
      kind: 'code',
      data: {
        language: 'typescript',
        viewerMode: 'split',
        code: `// TypeScript Sandbox Runner — Click "Run JS/TS" to execute in an isolated Worker!
interface RevenueMetric {
  quarter: string;
  revenue: number;
  growthPct: number;
}

const metrics: RevenueMetric[] = [
  { quarter: 'Q1', revenue: 359000, growthPct: 12.4 },
  { quarter: 'Q2', revenue: 423000, growthPct: 17.8 },
  { quarter: 'Q3', revenue: 505500, growthPct: 19.5 },
  { quarter: 'Q4', revenue: 598000, growthPct: 18.3 },
];

const totalRevenue = metrics.reduce((sum, item) => sum + item.revenue, 0);
const avgGrowth = metrics.reduce((sum, item) => sum + item.growthPct, 0) / metrics.length;

console.log('Quarterly Breakdown:');
console.table(metrics);
console.log(\`Total Annual Revenue: $\${totalRevenue.toLocaleString()}\`);
console.log(\`Average Quarterly Growth: \${avgGrowth.toFixed(2)}%\`);
`,
      },
    },
  };

  const samplePyCode: WorkspaceFile = {
    id: 'sample-code-py',
    name: 'pipeline_analyzer.py',
    folder: 'Code Lab',
    kind: 'code',
    createdAt: now - 280000,
    updatedAt: now - 55000,
    payload: {
      kind: 'code',
      data: {
        language: 'python',
        viewerMode: 'editor',
        code: `from dataclasses import dataclass
from statistics import mean


@dataclass
class ServiceHealth:
    service: str
    latency_ms: float
    uptime_pct: float


def summarize(nodes: list[ServiceHealth]) -> dict[str, float]:
    return {
        "avg_latency_ms": round(mean(n.latency_ms for n in nodes), 2),
        "min_uptime_pct": min(n.uptime_pct for n in nodes),
    }


if __name__ == "__main__":
    cluster = [
        ServiceHealth("spreadsheet-engine", 14.2, 99.99),
        ServiceHealth("slides-renderer", 18.6, 99.97),
        ServiceHealth("media-transcoder", 24.1, 99.95),
    ]
    print("Cluster Report:", summarize(cluster))
`,
      },
    },
  };

  const sampleJsonCode: WorkspaceFile = {
    id: 'sample-code-json',
    name: 'workspace-config.json',
    folder: 'Code Lab',
    kind: 'code',
    createdAt: now - 250000,
    updatedAt: now - 50000,
    payload: {
      kind: 'code',
      data: {
        language: 'json',
        viewerMode: 'split',
        code: JSON.stringify(
          {
            application: 'OmniDesk Studio',
            version: '1.0.0',
            modules: {
              spreadsheet: { formulasSupported: 55, exportFormats: ['xlsx', 'csv'] },
              slides: { aspect: '16:9', exportFormats: ['pptx', 'pdf'] },
              document: { engine: 'TipTap', exportFormats: ['docx', 'html', 'md'] },
              codeIDE: { languages: 29, liveRunners: ['html', 'javascript', 'typescript', 'json', 'markdown', 'svg', 'diff'] },
              mediaStudio: { imageFilters: true, videoFrameCapture: true, webAudioEQ: true },
            },
            deployment: { githubPages: true, docker: true, websocketSync: true },
          },
          null,
          2,
        ),
      },
    },
  };

  const sampleMdCode: WorkspaceFile = {
    id: 'sample-code-md',
    name: 'README_GUIDE.md',
    folder: 'Code Lab',
    kind: 'code',
    createdAt: now - 230000,
    updatedAt: now - 45000,
    payload: {
      kind: 'code',
      data: {
        language: 'markdown',
        viewerMode: 'split',
        code: `# OmniDesk Studio Quick Guide

Welcome to the unified **Code, Office & Media Workspace**!

## Keyboard Shortcuts
- \`Ctrl / Cmd + K\` — Open Command Palette
- \`Ctrl / Cmd + S\` — Force save to IndexedDB
- \`F5\` (in Slides) — Launch Fullscreen Presenter Mode

## Supported Workflows
1. **Excel Spreadsheets**: Write formulas like \`=SUM(B2:B5)\`, \`=VLOOKUP(...)\`, generate charts, and export \`.xlsx\`.
2. **PowerPoint Slides**: Drag & resize elements on a 16:9 canvas and export \`.pptx\`.
3. **Word Documents**: Format rich text, checklists, tables, and export \`.docx\`.
4. **Code IDE & Viewers**: Edit 25+ languages, run JS/TS, preview HTML/SVG/Markdown, or inspect JSON trees.
5. **Media Studio**: Edit images, play videos with frame capture, and visualize audio with Web Audio EQ.
`,
      },
    },
  };

  const samplePngImage: WorkspaceFile = {
    id: 'sample-img-gradient',
    name: 'studio-gradient.png',
    folder: 'Media Library',
    kind: 'image',
    createdAt: now - 200000,
    updatedAt: now - 40000,
    payload: {
      kind: 'image',
      data: {
        fileName: 'studio-gradient.png',
        mimeType: 'image/png',
        srcUrl: './samples/studio-gradient.png',
        width: 640,
        height: 360,
        filters: {
          brightness: 100,
          contrast: 100,
          saturation: 100,
          blur: 0,
          grayscale: 0,
          sepia: 0,
          rotate: 0,
          flipH: false,
          flipV: false,
        },
      },
    },
  };

  const sampleSvgImage: WorkspaceFile = {
    id: 'sample-img-arch',
    name: 'architecture-diagram.svg',
    folder: 'Media Library',
    kind: 'image',
    createdAt: now - 190000,
    updatedAt: now - 35000,
    payload: {
      kind: 'image',
      data: {
        fileName: 'architecture-diagram.svg',
        mimeType: 'image/svg+xml',
        srcUrl: './samples/architecture-diagram.svg',
        width: 960,
        height: 540,
        filters: {
          brightness: 100,
          contrast: 100,
          saturation: 100,
          blur: 0,
          grayscale: 0,
          sepia: 0,
          rotate: 0,
          flipH: false,
          flipV: false,
        },
      },
    },
  };

  const sampleAudio: WorkspaceFile = {
    id: 'sample-audio-synth',
    name: 'ambient-chord.wav',
    folder: 'Media Library',
    kind: 'audio',
    createdAt: now - 150000,
    updatedAt: now - 30000,
    payload: {
      kind: 'audio',
      data: {
        fileName: 'ambient-chord.wav',
        mimeType: 'audio/wav',
        srcUrl: './samples/ambient-chord.wav',
        durationSec: 4,
      },
    },
  };

  const sampleVideo: WorkspaceFile = {
    id: 'sample-video-reel',
    name: 'product-motion-reel.webm',
    folder: 'Media Library',
    kind: 'video',
    createdAt: now - 120000,
    updatedAt: now - 20000,
    payload: {
      kind: 'video',
      data: {
        fileName: 'product-motion-reel.webm',
        mimeType: 'video/webm',
        blobKey: 'sample-video-reel-blob',
        durationSec: 3.6,
        width: 640,
        height: 360,
      },
    },
  };

  return [
    sampleSheet,
    sampleSlides,
    sampleDoc,
    sampleHtmlCode,
    sampleTsCode,
    samplePyCode,
    sampleJsonCode,
    sampleMdCode,
    samplePngImage,
    sampleSvgImage,
    sampleVideo,
    sampleAudio,
  ];
}
