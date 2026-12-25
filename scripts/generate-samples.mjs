import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public', 'samples');
fs.mkdirSync(outDir, { recursive: true });

// 1. Generate genuine 44.1kHz stereo PCM WAV ambient synth progression (4 seconds)
function generateWav() {
  const sampleRate = 44100;
  const durationSec = 4;
  const numSamples = sampleRate * durationSec;
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = numSamples * blockAlign;

  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Cmaj9 -> Fmaj7 -> G6 -> Am9 (1 sec each)
  const chords = [
    [261.63, 329.63, 392.0, 493.88, 587.33],
    [174.61, 220.0, 261.63, 329.63, 440.0],
    [196.0, 246.94, 293.66, 329.63, 392.0],
    [220.0, 261.63, 329.63, 392.0, 493.88],
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(3, Math.floor(t));
    const localT = t - chordIdx;
    const chord = chords[chordIdx];

    // Smooth ADSR envelope per 1-second chord
    const attack = Math.min(1, localT / 0.08);
    const release = Math.min(1, (1 - localT) / 0.25);
    const env = attack * release;

    let left = 0;
    let right = 0;
    for (let n = 0; n < chord.length; n++) {
      const freq = chord[n];
      const arpDelay = n * 0.07;
      if (localT >= arpDelay) {
        const nt = localT - arpDelay;
        const noteEnv = Math.min(1, nt / 0.03) * Math.exp(-nt * 1.4);
        const wave = Math.sin(2 * Math.PI * freq * t) + 0.22 * Math.sin(4 * Math.PI * freq * t);
        const pan = n / (chord.length - 1); // 0..1 stereo spread
        left += wave * noteEnv * (1 - pan * 0.45);
        right += wave * noteEnv * (0.55 + pan * 0.45);
      }
    }

    const master = 0.22 * env;
    const lSample = Math.max(-1, Math.min(1, left * master));
    const rSample = Math.max(-1, Math.min(1, right * master));

    const offset = 44 + i * 4;
    buffer.writeInt16LE(Math.round(lSample * 32767), offset);
    buffer.writeInt16LE(Math.round(rSample * 32767), offset + 2);
  }

  fs.writeFileSync(path.join(outDir, 'ambient-chord.wav'), buffer);
}

// 2. Generate crisp 640x360 PNG graphic via pure Node zlib + CRC32
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generatePng() {
  const width = 640;
  const height = 360;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    const ny = y / height;

    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const px = rowStart + 1 + x * 4;

      // Rich deep gradient + subtle grid + glowing circles
      let r = Math.round(15 + nx * 35 + (1 - ny) * 20);
      let g = Math.round(23 + nx * 42 + ny * 25);
      let b = Math.round(52 + nx * 130 + (1 - ny) * 40);

      // Subtle architectural grid
      if (x % 32 === 0 || y % 32 === 0) {
        r = Math.min(255, r + 18);
        g = Math.min(255, g + 22);
        b = Math.min(255, b + 36);
      }

      // Glowing wave band
      const waveY = height * 0.52 + Math.sin(nx * Math.PI * 3.5) * 46;
      const distWave = Math.abs(y - waveY);
      if (distWave < 18) {
        const glow = Math.pow(1 - distWave / 18, 2);
        r = Math.min(255, Math.round(r + glow * 80));
        g = Math.min(255, Math.round(g + glow * 170));
        b = Math.min(255, Math.round(b + glow * 235));
      }

      // Concentric accent orb
      const dx = x - width * 0.72;
      const dy = y - height * 0.34;
      const distOrb = Math.sqrt(dx * dx + dy * dy);
      if (distOrb < 68) {
        const orb = 1 - distOrb / 68;
        r = Math.min(255, Math.round(r + orb * 140));
        g = Math.min(255, Math.round(g + orb * 90));
        b = Math.min(255, Math.round(b + orb * 210));
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(path.join(outDir, 'studio-gradient.png'), png);
}

// 3. Generate clean Architecture Diagram SVG
function generateSvg() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="960" y2="540" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#090d1a"/>
      <stop offset="100%" stop-color="#111b33"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#06b6d4"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" rx="20" fill="url(#bg)"/>
  <g stroke="#1e293b" stroke-width="1">
    <path d="M0 90H960M0 180H960M0 270H960M0 360H960M0 450H960"/>
    <path d="M120 0V540M240 0V540M360 0V540M480 0V540M600 0V540M720 0V540M840 0V540"/>
  </g>
  <text x="480" y="64" text-anchor="middle" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="28" font-weight="700">OmniDesk Studio — Unified Architecture</text>
  <text x="480" y="94" text-anchor="middle" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="14">Zero-Dependency Client Engines + Instant URL &amp; WebSocket Sharing</text>

  <!-- Core Hub -->
  <rect x="330" y="210" width="300" height="110" rx="16" fill="#1e1b4b" stroke="#6366f1" stroke-width="2.5"/>
  <text x="480" y="255" text-anchor="middle" fill="#e0e7ff" font-family="system-ui, sans-serif" font-size="20" font-weight="700">IndexedDB + Share Engine</text>
  <text x="480" y="282" text-anchor="middle" fill="#a5b4fc" font-family="system-ui, sans-serif" font-size="13">LZ-URL Links • BroadcastChannel • WS Relay • ZIP</text>

  <!-- Modules -->
  <g font-family="system-ui, sans-serif">
    <rect x="60" y="140" width="200" height="86" rx="12" fill="#064e3b" fill-opacity="0.65" stroke="#10b981" stroke-width="2"/>
    <text x="160" y="178" text-anchor="middle" fill="#ecfdf5" font-size="16" font-weight="700">Spreadsheet Engine</text>
    <text x="160" y="202" text-anchor="middle" fill="#6ee7b7" font-size="12">50+ Formulas • XLSX • Charts</text>

    <rect x="60" y="290" width="200" height="86" rx="12" fill="#78350f" fill-opacity="0.55" stroke="#f59e0b" stroke-width="2"/>
    <text x="160" y="328" text-anchor="middle" fill="#fffbeb" font-size="16" font-weight="700">Slides &amp; PowerPoint</text>
    <text x="160" y="352" text-anchor="middle" fill="#fcd34d" font-size="12">16:9 Canvas • PPTX • Presenter</text>

    <rect x="700" y="140" width="200" height="86" rx="12" fill="#1e3a8a" fill-opacity="0.65" stroke="#3b82f6" stroke-width="2"/>
    <text x="800" y="178" text-anchor="middle" fill="#eff6ff" font-size="16" font-weight="700">Rich Document</text>
    <text x="800" y="202" text-anchor="middle" fill="#93c5fd" font-size="12">TipTap WYSIWYG • DOCX • PDF</text>

    <rect x="700" y="290" width="200" height="86" rx="12" fill="#4c1d95" fill-opacity="0.65" stroke="#a855f7" stroke-width="2"/>
    <text x="800" y="328" text-anchor="middle" fill="#faf5ff" font-size="16" font-weight="700">Code IDE &amp; Viewers</text>
    <text x="800" y="352" text-anchor="middle" fill="#d8b4fe" font-size="12">CodeMirror 6 • JS/TS/HTML/JSON</text>

    <rect x="290" y="395" width="380" height="90" rx="14" fill="#831843" fill-opacity="0.55" stroke="#ec4899" stroke-width="2"/>
    <text x="480" y="435" text-anchor="middle" fill="#fdf2f8" font-size="17" font-weight="700">Image, Video &amp; Audio Studio</text>
    <text x="480" y="460" text-anchor="middle" fill="#fbcfe8" font-size="12">Canvas Filters • Video Frame Capture • WebAudio Spectrum &amp; EQ</text>
  </g>

  <g stroke="#64748b" stroke-width="2" stroke-dasharray="5 4">
    <line x1="260" y1="183" x2="330" y2="245"/>
    <line x1="260" y1="333" x2="330" y2="285"/>
    <line x1="700" y1="183" x2="630" y2="245"/>
    <line x1="700" y1="333" x2="630" y2="285"/>
    <line x1="480" y1="320" x2="480" y2="395"/>
  </g>
</svg>`;
  fs.writeFileSync(path.join(outDir, 'architecture-diagram.svg'), svg, 'utf8');
}

generateWav();
generatePng();
generateSvg();
console.log('Generated sample media files in public/samples/');
