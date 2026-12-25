import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import CharacterCount from '@tiptap/extension-character-count';
import FontFamily from '@tiptap/extension-font-family';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  Download,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Printer,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
} from 'lucide-react';
import type { DocumentData } from '../../types/workspace';
import {
  exportDocumentToDocx,
  exportDocumentToHtml,
  htmlToSimpleMarkdown,
  importDocumentFile,
} from '../../engines/docxAdapter';
import { triggerDownload } from '../../engines/xlsxAdapter';

interface DocumentEditorProps {
  data: DocumentData;
  fileName: string;
  readOnly?: boolean;
  onChange: (next: DocumentData) => void;
}

interface OutlineHeading {
  level: number;
  text: string;
  index: number;
}

export const DocumentEditor: React.FC<DocumentEditorProps> = ({
  data,
  fileName,
  readOnly = false,
  onChange,
}) => {
  const [showOutline, setShowOutline] = useState(true);
  const importInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const lastHtmlRef = useRef<string>(data.html);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      FontFamily,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Image,
      Link.configure({ openOnClick: false }),
      CharacterCount,
    ],
    editable: !readOnly,
    content: data.html,
    editorProps: {
      attributes: {
        class: 'omnidesk-prose',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      lastHtmlRef.current = html;
      onChange({ ...data, html });
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly);
  }, [editor, readOnly]);

  useEffect(() => {
    if (!editor) return;
    if (data.html !== lastHtmlRef.current && data.html !== editor.getHTML()) {
      lastHtmlRef.current = data.html;
      editor.commands.setContent(data.html, false);
    }
  }, [data.html, editor]);

  const headings: OutlineHeading[] = useMemo(() => {
    const doc = new DOMParser().parseFromString(`<div>${data.html}</div>`, 'text/html');
    const nodes = Array.from(doc.querySelectorAll('h1, h2, h3, h4'));
    return nodes.map((n, index) => ({
      level: Number(n.tagName.slice(1)),
      text: (n.textContent ?? '').trim() || 'Untitled Heading',
      index,
    }));
  }, [data.html]);

  const handleImportDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || readOnly) return;
    const imported = await importDocumentFile(f);
    lastHtmlRef.current = imported.html;
    editor?.commands.setContent(imported.html, false);
    onChange({ ...data, html: imported.html });
    e.target.value = '';
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !editor || readOnly) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor.chain().focus().setImage({ src: reader.result }).run();
      }
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  };

  const handleAddLink = () => {
    if (!editor || readOnly) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Enter URL:', prev ?? 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().unsetLink().run();
    } else {
      editor.chain().focus().setLink({ href: url }).run();
    }
  };

  const jumpToHeading = (headingIndex: number) => {
    const container = document.querySelector('.omnidesk-prose');
    if (!container) return;
    const targets = container.querySelectorAll('h1, h2, h3, h4');
    targets[headingIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const wordCount = editor?.storage.characterCount.words() ?? 0;
  const charCount = editor?.storage.characterCount.characters() ?? 0;
  const readingMins = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      {/* Formatting Ribbon */}
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-slate-900/90 border-b border-slate-800 text-xs no-print">
        {!readOnly && editor && (
          <>
            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-800">
              <button
                type="button"
                onClick={() => editor.chain().focus().undo().run()}
                disabled={!editor.can().undo()}
                className="p-1.5 rounded hover:bg-slate-800 disabled:opacity-35"
                title="Undo"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().redo().run()}
                disabled={!editor.can().redo()}
                className="p-1.5 rounded hover:bg-slate-800 disabled:opacity-35"
                title="Redo"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-800">
              <select
                onChange={(e) => editor.chain().focus().setFontFamily(e.target.value).run()}
                className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs"
                defaultValue="system-ui"
              >
                <option value="system-ui">Sans Serif</option>
                <option value="Georgia, serif">Serif (Georgia)</option>
                <option value="ui-monospace, monospace">Monospace</option>
              </select>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={`p-1.5 rounded ${editor.isActive('heading', { level: 1 }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Heading 1"
              >
                <Heading1 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={`p-1.5 rounded ${editor.isActive('heading', { level: 2 }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Heading 2"
              >
                <Heading2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                className={`p-1.5 rounded ${editor.isActive('heading', { level: 3 }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Heading 3"
              >
                <Heading3 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-800">
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={`p-1.5 rounded ${editor.isActive('bold') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Bold"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={`p-1.5 rounded ${editor.isActive('italic') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Italic"
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={`p-1.5 rounded ${editor.isActive('underline') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Underline"
              >
                <UnderlineIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleStrike().run()}
                className={`p-1.5 rounded ${editor.isActive('strike') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Strikethrough"
              >
                <Strikethrough className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHighlight({ color: '#fef08a' }).run()}
                className={`p-1.5 rounded ${editor.isActive('highlight') ? 'bg-amber-500 text-slate-950' : 'hover:bg-slate-800'}`}
                title="Highlight"
              >
                <Highlighter className="w-4 h-4" />
              </button>
              <input
                type="color"
                onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                title="Text Color"
              />
            </div>

            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-800">
              <button
                type="button"
                onClick={() => editor.chain().focus().setTextAlign('left').run()}
                className={`p-1.5 rounded ${editor.isActive({ textAlign: 'left' }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
              >
                <AlignLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().setTextAlign('center').run()}
                className={`p-1.5 rounded ${editor.isActive({ textAlign: 'center' }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
              >
                <AlignCenter className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().setTextAlign('right').run()}
                className={`p-1.5 rounded ${editor.isActive({ textAlign: 'right' }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
              >
                <AlignRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                className={`p-1.5 rounded ${editor.isActive({ textAlign: 'justify' }) ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
              >
                <AlignJustify className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-800">
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={`p-1.5 rounded ${editor.isActive('bulletList') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Bullet List"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={`p-1.5 rounded ${editor.isActive('orderedList') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Numbered List"
              >
                <ListOrdered className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleTaskList().run()}
                className={`p-1.5 rounded ${editor.isActive('taskList') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Checklist"
              >
                <CheckSquare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                className={`p-1.5 rounded ${editor.isActive('blockquote') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Quote"
              >
                <Quote className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                className={`p-1.5 rounded ${editor.isActive('codeBlock') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Code Block"
              >
                <Code className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
                }
                className="p-1.5 rounded hover:bg-slate-800"
                title="Insert 3x3 Table"
              >
                <TableIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleAddLink}
                className={`p-1.5 rounded ${editor.isActive('link') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
                title="Insert Link"
              >
                <Link2 className="w-4 h-4" />
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleInsertImage}
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="p-1.5 rounded hover:bg-slate-800"
                title="Insert Image"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
                className="p-1.5 rounded hover:bg-slate-800"
                title="Horizontal Divider"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setShowOutline((v) => !v)}
            className={`px-2 py-1 rounded ${showOutline ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40' : 'bg-slate-800'}`}
          >
            Outline
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...data, pageView: !data.pageView })}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
          >
            {data.pageView ? 'Paper Page' : 'Fluid Width'}
          </button>
          {!readOnly && (
            <>
              <input
                ref={importInputRef}
                type="file"
                accept=".docx,.md,.markdown,.html,.txt"
                className="hidden"
                onChange={handleImportDoc}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
                title="Import .docx / .md / .html / .txt"
              >
                <Upload className="w-3.5 h-3.5" /> Import
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => exportDocumentToDocx(data.html, fileName)}
            className="px-2.5 py-1 rounded bg-blue-600/20 border border-blue-500/40 text-blue-300 hover:bg-blue-600/35 flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> .docx
          </button>
          <button
            type="button"
            onClick={() => exportDocumentToHtml(data.html, fileName)}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
          >
            .html
          </button>
          <button
            type="button"
            onClick={() => {
              const md = htmlToSimpleMarkdown(data.html);
              triggerDownload(
                new Blob([md], { type: 'text/markdown;charset=utf-8' }),
                `${fileName.replace(/\.[^.]+$/, '')}.md`,
              );
            }}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
          >
            .md
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 flex items-center gap-1"
            title="Print / Save as PDF"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body with Outline Sidebar + Document Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showOutline && (
          <aside className="w-56 bg-slate-900/60 border-r border-slate-800 p-3 overflow-y-auto hidden md:block no-print">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-3">
              <FileText className="w-4 h-4 text-blue-400" />
              Document Outline
            </div>
            {headings.length === 0 ? (
              <p className="text-xs text-slate-500">Add headings (H1-H3) to build a live outline.</p>
            ) : (
              <ul className="space-y-1">
                {headings.map((h) => (
                  <li key={h.index}>
                    <button
                      type="button"
                      onClick={() => jumpToHeading(h.index)}
                      style={{ paddingLeft: `${(h.level - 1) * 12}px` }}
                      className="w-full text-left text-xs text-slate-300 hover:text-indigo-300 py-1 px-1.5 rounded hover:bg-slate-800/70 truncate block"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-950">
          <div
            className={`mx-auto transition-all ${
              data.pageView
                ? 'max-w-[820px] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300/20 px-8 sm:px-14 py-10'
                : 'max-w-5xl bg-slate-900/60 text-slate-100 rounded-xl border border-slate-800 px-8 py-8'
            }`}
          >
            {data.headerText && (
              <div className="text-[11px] uppercase tracking-wider opacity-55 border-b border-current/15 pb-2 mb-6 flex flex-wrap items-center justify-between gap-2">
                <span className="truncate">{data.headerText}</span>
                <span className="truncate">{fileName}</span>
              </div>
            )}
            <EditorContent editor={editor} />
            {data.footerText && (
              <div className="text-[11px] opacity-55 border-t border-current/15 pt-3 mt-10 flex flex-wrap items-center justify-between gap-2">
                <span className="truncate">{data.footerText}</span>
                <span className="shrink-0">{wordCount} words</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Stats Bar */}
      <div className="px-4 py-1.5 bg-slate-900 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between no-print">
        <span>Rich Document Mode • Compatible with Microsoft Word (.docx)</span>
        <div className="flex items-center gap-4 font-mono text-[11px]">
          <span>{wordCount} words</span>
          <span>{charCount} characters</span>
          <span>~{readingMins} min read</span>
        </div>
      </div>
    </div>
  );
};
