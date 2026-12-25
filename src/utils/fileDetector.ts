import type { FileModuleKind } from '../types/workspace';

export interface DetectedFileInfo {
  kind: FileModuleKind;
  language?: string;
  mimeType: string;
}

const CODE_EXTENSIONS: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  mts: 'typescript',
  tsx: 'tsx',
  py: 'python',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'css',
  less: 'css',
  json: 'json',
  jsonc: 'json',
  md: 'markdown',
  mdx: 'markdown',
  sql: 'sql',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  hpp: 'cpp',
  java: 'java',
  rs: 'rust',
  go: 'go',
  php: 'php',
  xml: 'xml',
  svg: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  ps1: 'powershell',
  rb: 'ruby',
  swift: 'swift',
  kt: 'kotlin',
  lua: 'lua',
  r: 'r',
  pl: 'perl',
  toml: 'toml',
  ini: 'toml',
  dockerfile: 'dockerfile',
  diff: 'diff',
  patch: 'diff',
  txt: 'plaintext',
  log: 'plaintext',
  env: 'shell',
};

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'ogv', 'mov', 'm4v', 'mkv']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'opus', 'weba']);
const SPREADSHEET_EXTS = new Set(['xlsx', 'xls', 'csv', 'tsv', 'ods', 'sheet']);
const SLIDES_EXTS = new Set(['pptx', 'ppt', 'slides', 'odp']);
const DOC_EXTS = new Set(['docx', 'doc', 'rtf', 'odt', 'oddoc']);

export function getExtension(filename: string): string {
  const base = filename.split('/').pop()?.toLowerCase() ?? '';
  if (base === 'dockerfile') return 'dockerfile';
  const idx = base.lastIndexOf('.');
  return idx >= 0 ? base.slice(idx + 1) : '';
}

export function detectFileModule(filename: string, mimeType = ''): DetectedFileInfo {
  const ext = getExtension(filename);
  const mime = mimeType.toLowerCase();

  if (SPREADSHEET_EXTS.has(ext) || mime.includes('spreadsheet') || mime === 'text/csv') {
    return { kind: 'spreadsheet', mimeType: mime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }
  if (SLIDES_EXTS.has(ext) || mime.includes('presentation')) {
    return { kind: 'slides', mimeType: mime || 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  }
  if (DOC_EXTS.has(ext) || mime.includes('wordprocessingml') || mime === 'application/msword') {
    return { kind: 'document', mimeType: mime || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  }
  if (ext === 'svg' || mime === 'image/svg+xml') {
    // SVG can be viewed as image OR code — default image if dropped as image unless .svg opened in code
    return { kind: 'image', mimeType: 'image/svg+xml' };
  }
  if (IMAGE_EXTS.has(ext) || mime.startsWith('image/')) {
    return { kind: 'image', mimeType: mime || `image/${ext === 'jpg' ? 'jpeg' : ext}` };
  }
  if (VIDEO_EXTS.has(ext) || mime.startsWith('video/')) {
    return { kind: 'video', mimeType: mime || `video/${ext === 'mov' ? 'mp4' : ext}` };
  }
  if (AUDIO_EXTS.has(ext) || mime.startsWith('audio/')) {
    return { kind: 'audio', mimeType: mime || `audio/${ext}` };
  }
  if (CODE_EXTENSIONS[ext]) {
    return { kind: 'code', language: CODE_EXTENSIONS[ext], mimeType: mime || 'text/plain' };
  }
  if (mime.startsWith('text/')) {
    return { kind: 'code', language: 'plaintext', mimeType: mime };
  }
  return { kind: 'code', language: 'plaintext', mimeType: mime || 'text/plain' };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
