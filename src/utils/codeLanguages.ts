import type { Extension } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { sql } from '@codemirror/lang-sql';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { rust } from '@codemirror/lang-rust';
import { go } from '@codemirror/lang-go';
import { php } from '@codemirror/lang-php';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import { StreamLanguage } from '@codemirror/language';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { r } from '@codemirror/legacy-modes/mode/r';
import { perl } from '@codemirror/legacy-modes/mode/perl';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { diff } from '@codemirror/legacy-modes/mode/diff';
import { swift } from '@codemirror/legacy-modes/mode/swift';

export interface CodeLanguageSpec {
  id: string;
  label: string;
  ext: string;
  badgeColor: string;
  supportsPreview: boolean;
  previewKind?: 'html' | 'js' | 'markdown' | 'json' | 'svg' | 'csv' | 'diff';
  loadExtension: () => Extension[];
}

export const CODE_LANGUAGES: CodeLanguageSpec[] = [
  {
    id: 'typescript',
    label: 'TypeScript',
    ext: 'ts',
    badgeColor: 'text-sky-400',
    supportsPreview: true,
    previewKind: 'js',
    loadExtension: () => [javascript({ typescript: true })],
  },
  {
    id: 'tsx',
    label: 'TypeScript JSX',
    ext: 'tsx',
    badgeColor: 'text-cyan-400',
    supportsPreview: true,
    previewKind: 'js',
    loadExtension: () => [javascript({ typescript: true, jsx: true })],
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    ext: 'js',
    badgeColor: 'text-amber-400',
    supportsPreview: true,
    previewKind: 'js',
    loadExtension: () => [javascript()],
  },
  {
    id: 'jsx',
    label: 'JavaScript JSX',
    ext: 'jsx',
    badgeColor: 'text-yellow-400',
    supportsPreview: true,
    previewKind: 'js',
    loadExtension: () => [javascript({ jsx: true })],
  },
  {
    id: 'html',
    label: 'HTML5',
    ext: 'html',
    badgeColor: 'text-orange-400',
    supportsPreview: true,
    previewKind: 'html',
    loadExtension: () => [html()],
  },
  {
    id: 'css',
    label: 'CSS / SCSS',
    ext: 'css',
    badgeColor: 'text-blue-400',
    supportsPreview: false,
    loadExtension: () => [css()],
  },
  {
    id: 'python',
    label: 'Python',
    ext: 'py',
    badgeColor: 'text-emerald-400',
    supportsPreview: false,
    loadExtension: () => [python()],
  },
  {
    id: 'json',
    label: 'JSON',
    ext: 'json',
    badgeColor: 'text-lime-400',
    supportsPreview: true,
    previewKind: 'json',
    loadExtension: () => [json()],
  },
  {
    id: 'markdown',
    label: 'Markdown',
    ext: 'md',
    badgeColor: 'text-indigo-400',
    supportsPreview: true,
    previewKind: 'markdown',
    loadExtension: () => [markdown()],
  },
  {
    id: 'sql',
    label: 'SQL',
    ext: 'sql',
    badgeColor: 'text-pink-400',
    supportsPreview: false,
    loadExtension: () => [sql()],
  },
  {
    id: 'xml',
    label: 'XML / SVG',
    ext: 'xml',
    badgeColor: 'text-teal-400',
    supportsPreview: true,
    previewKind: 'svg',
    loadExtension: () => [xml()],
  },
  {
    id: 'yaml',
    label: 'YAML',
    ext: 'yaml',
    badgeColor: 'text-rose-400',
    supportsPreview: false,
    loadExtension: () => [yaml()],
  },
  {
    id: 'cpp',
    label: 'C++',
    ext: 'cpp',
    badgeColor: 'text-blue-300',
    supportsPreview: false,
    loadExtension: () => [cpp()],
  },
  {
    id: 'c',
    label: 'C',
    ext: 'c',
    badgeColor: 'text-slate-300',
    supportsPreview: false,
    loadExtension: () => [cpp()],
  },
  {
    id: 'java',
    label: 'Java',
    ext: 'java',
    badgeColor: 'text-red-400',
    supportsPreview: false,
    loadExtension: () => [java()],
  },
  {
    id: 'rust',
    label: 'Rust',
    ext: 'rs',
    badgeColor: 'text-orange-300',
    supportsPreview: false,
    loadExtension: () => [rust()],
  },
  {
    id: 'go',
    label: 'Go',
    ext: 'go',
    badgeColor: 'text-cyan-300',
    supportsPreview: false,
    loadExtension: () => [go()],
  },
  {
    id: 'php',
    label: 'PHP',
    ext: 'php',
    badgeColor: 'text-violet-400',
    supportsPreview: false,
    loadExtension: () => [php()],
  },
  {
    id: 'shell',
    label: 'Bash / Shell',
    ext: 'sh',
    badgeColor: 'text-green-400',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(shell)],
  },
  {
    id: 'powershell',
    label: 'PowerShell',
    ext: 'ps1',
    badgeColor: 'text-sky-300',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(powerShell)],
  },
  {
    id: 'ruby',
    label: 'Ruby',
    ext: 'rb',
    badgeColor: 'text-red-400',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(ruby)],
  },
  {
    id: 'swift',
    label: 'Swift',
    ext: 'swift',
    badgeColor: 'text-orange-400',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(swift)],
  },
  {
    id: 'lua',
    label: 'Lua',
    ext: 'lua',
    badgeColor: 'text-indigo-300',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(lua)],
  },
  {
    id: 'r',
    label: 'R',
    ext: 'r',
    badgeColor: 'text-blue-400',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(r)],
  },
  {
    id: 'perl',
    label: 'Perl',
    ext: 'pl',
    badgeColor: 'text-purple-300',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(perl)],
  },
  {
    id: 'toml',
    label: 'TOML / INI',
    ext: 'toml',
    badgeColor: 'text-amber-300',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(toml)],
  },
  {
    id: 'dockerfile',
    label: 'Dockerfile',
    ext: 'dockerfile',
    badgeColor: 'text-sky-400',
    supportsPreview: false,
    loadExtension: () => [StreamLanguage.define(dockerFile)],
  },
  {
    id: 'diff',
    label: 'Diff / Patch',
    ext: 'diff',
    badgeColor: 'text-emerald-300',
    supportsPreview: true,
    previewKind: 'diff',
    loadExtension: () => [StreamLanguage.define(diff)],
  },
  {
    id: 'plaintext',
    label: 'Plain Text',
    ext: 'txt',
    badgeColor: 'text-slate-400',
    supportsPreview: false,
    loadExtension: () => [],
  },
];

export function getLanguageSpec(id: string): CodeLanguageSpec {
  return CODE_LANGUAGES.find((l) => l.id === id) ?? CODE_LANGUAGES[CODE_LANGUAGES.length - 1];
}
