# OmniDesk Studio

**OmniDesk Studio** is a cross-platform unified workspace web suite that combines **Spreadsheets (Excel)**, **Presentations (PowerPoint & Slides)**, **Rich Documents (Word & Docs)**, a **29-Language Code IDE & Live Viewers**, and an **Image, Video & Audio Media Studio** — complete with zero-backend compressed URL sharing, QR codes, real native file import/export, and an optional Express + WebSocket relay server.

## Core Modules & Capabilities

1. **Spreadsheet ("Excel") Engine**
   - Custom recursive-descent Excel formula parser with cycle detection (`#CYCLE!`), multi-sheet references (`Revenue!E6`), and **55+ functions** (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `MEDIAN`, `STDEV`, `SUMPRODUCT`, `IF`, `IFS`, `IFERROR`, `AND`, `OR`, `ROUND`, `VLOOKUP`, `HLOOKUP`, `INDEX`, `MATCH`, `SUMIF`, `COUNTIF`, `CONCAT`, `TEXTJOIN`, `LEFT`, `RIGHT`, `MID`, `TODAY`, etc.).
   - Cell styling (bold, italic, underline, colors, alignment, currency/percent/number/date formats), resizable columns, header freeze, A–Z/Z–A sorting, Find & Replace, Undo/Redo, TSV copy/paste, interactive SVG Bar/Line/Area/Pie charts, and native **`.xlsx` / `.csv` import & export** via SheetJS.

2. **Presentation ("PowerPoint & Slides") Studio**
   - 16:9 vector slide canvas with draggable, resizable elements (Text boxes, Shapes, Images, Code blocks), snap-to-grid positioning, background themes, transitions, speaker notes, and fullscreen **Presenter Mode** with laser pointer, timer, and slide overview grid.
   - Native **`.pptx` import & export** (`pptxgenjs` + `jszip` XML parsing) plus PDF Print support.

3. **Rich Document ("Word & Docs") Editor**
   - Built on **TipTap / ProseMirror** with Headings, Font families, Colors, Highlighting, Alignment, Tables, Interactive Task Checklists, Blockquotes, Code blocks, Links, Images, live Document Outline, Paper/Fluid view toggle, and word/reading-time counters.
   - Native **`.docx` import (`mammoth`) & export (`docx`)**, plus `.html`, `.md`, and Print-to-PDF.

4. **All-Kind Code Editor & Multi-Mode Viewers**
   - **CodeMirror 6** supporting **29 languages** (`TypeScript`, `TSX`, `JavaScript`, `JSX`, `HTML5`, `CSS/SCSS`, `Python`, `JSON`, `Markdown`, `SQL`, `XML/SVG`, `YAML`, `C`, `C++`, `Java`, `Rust`, `Go`, `PHP`, `Bash`, `PowerShell`, `Ruby`, `Swift`, `Lua`, `R`, `Perl`, `TOML`, `Dockerfile`, `Diff`, `Plain Text`).
   - Live Viewers & Runners: Sandboxed **HTML/CSS/JS preview** with console output, isolated **Web Worker JS/TS/JSX runner** (transpiled via `sucrase`), collapsible **JSON Tree Inspector**, sanitized **Markdown Renderer**, **SVG Vector Preview**, and **LCS Line Diff Viewer**.

5. **Image, Video & Audio Media Studio**
   - **Image Studio**: Zoom/pan/rotate/flip, transparency grid, non-destructive color filters (brightness, contrast, saturation, blur, grayscale, sepia), and Canvas export to PNG/JPG/WEBP.
   - **Video Studio**: HTML5 player with scrubbing, ±10s skip, frame stepping, `0.25x–2x` speed, A-B looping, Picture-in-Picture, `.vtt/.srt` subtitle upload, and **Frame-to-PNG Snapshot** into the workspace.
   - **Audio Studio**: Web Audio API pipeline with real-time **Frequency Spectrum Bars** & **Oscilloscope**, clickable decoded waveform scrub bar, speed control, and 5 **EQ Presets**.

6. **Sharing & Cross-Environment Portability**
   - **Zero-Backend Instant Share Links**: LZ-compressed URL hashes (`#share=...`) with **Read-Only Viewer** or **Editable Copy** permissions + generated **QR Code** (works directly on static GitHub Pages!).
   - **Multi-Tab Sync (`BroadcastChannel`)** + **ZIP Workspace Backup/Restore** + optional **Express + WebSocket Server** (`npm start`) & **Docker** support.

## Running Locally & Deploying

```bash
# Install dependencies
npm install

# Run development client (Vite)
npm run dev

# Run tests
npm test

# Build production bundle
npm run build

# Start self-hosted Express + WebSocket share server
npm start
```

### Docker

```bash
docker compose up --build
```

## Vercel setup (Google sign-in, admin, AI, short links)

1. Import the repo in Vercel.
2. Add an Upstash Redis store from the Vercel Marketplace.
3. In Google Cloud Console create an OAuth **Web** client ID and add your Vercel URL (and `http://localhost:3000`) as authorized JavaScript origins.
4. Set env vars `GOOGLE_CLIENT_ID`, `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`), then redeploy.

Only `nikhilgonela18@gmail.com` can open the admin list. Use `vercel dev` to run the API locally. Sign-in, AI and admin need Vercel; editors work without them.
