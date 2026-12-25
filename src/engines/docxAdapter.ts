import mammoth from 'mammoth';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { DocumentData } from '../types/workspace';
import { triggerDownload } from './xlsxAdapter';

export async function importDocumentFile(file: File): Promise<DocumentData> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return {
      html: DOMPurify.sanitize(result.value || '<p></p>'),
      pageView: true,
    };
  }
  const text = await file.text();
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    const parsed = await marked.parse(text);
    return {
      html: DOMPurify.sanitize(parsed),
      pageView: true,
    };
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return {
      html: DOMPurify.sanitize(text),
      pageView: true,
    };
  }
  const escaped = text
    .split(/\r?\n/)
    .map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') || '<br/>'}</p>`)
    .join('');
  return {
    html: escaped || '<p></p>',
    pageView: true,
  };
}

function collectTextRuns(node: Node, inherited: { bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; code?: boolean } = {}): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    if (!text) return [];
    return [
      new TextRun({
        text,
        bold: inherited.bold,
        italics: inherited.italic,
        underline: inherited.underline ? {} : undefined,
        strike: inherited.strike,
        font: inherited.code ? 'Consolas' : undefined,
      }),
    ];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const next = {
    bold: inherited.bold || tag === 'strong' || tag === 'b',
    italic: inherited.italic || tag === 'em' || tag === 'i',
    underline: inherited.underline || tag === 'u',
    strike: inherited.strike || tag === 's' || tag === 'del',
    code: inherited.code || tag === 'code',
  };
  if (tag === 'br') return [new TextRun({ break: 1 })];
  const runs: TextRun[] = [];
  for (const child of Array.from(el.childNodes)) {
    runs.push(...collectTextRuns(child, next));
  }
  return runs;
}

function getAlignment(el: HTMLElement): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  const align = el.style?.textAlign;
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return undefined;
}

export async function exportDocumentToDocx(html: string, filename: string): Promise<void> {
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = parsed.body.firstElementChild ?? parsed.body;
  const children: (Paragraph | Table)[] = [];

  for (const node of Array.from(root.children)) {
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const headingMap: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
        h1: HeadingLevel.HEADING_1,
        h2: HeadingLevel.HEADING_2,
        h3: HeadingLevel.HEADING_3,
        h4: HeadingLevel.HEADING_4,
      };
      children.push(
        new Paragraph({
          heading: headingMap[tag],
          alignment: getAlignment(el),
          children: collectTextRuns(el),
        }),
      );
    } else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.querySelectorAll(':scope > li'));
      items.forEach((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
        children.push(
          new Paragraph({
            children: [new TextRun({ text: prefix }), ...collectTextRuns(li)],
          }),
        );
      });
    } else if (tag === 'blockquote') {
      children.push(
        new Paragraph({
          indent: { left: 720 },
          children: collectTextRuns(el, { italic: true }),
        }),
      );
    } else if (tag === 'pre') {
      const lines = (el.textContent ?? '').split('\n');
      for (const line of lines) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: line, font: 'Consolas', size: 20 })],
          }),
        );
      }
    } else if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (rows.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: rows.map(
              (tr) =>
                new TableRow({
                  children: Array.from(tr.querySelectorAll('th, td')).map(
                    (cell) =>
                      new TableCell({
                        children: [new Paragraph({ children: collectTextRuns(cell) })],
                      }),
                  ),
                }),
            ),
          }),
        );
      }
    } else {
      children.push(
        new Paragraph({
          alignment: getAlignment(el),
          children: collectTextRuns(el),
        }),
      );
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun('')] }));
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const outName = filename.endsWith('.docx') ? filename : `${filename.replace(/\.[^.]+$/, '')}.docx`;
  triggerDownload(blob, outName);
}

export function exportDocumentToHtml(html: string, filename: string): void {
  const fullHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${filename}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 48px auto; padding: 0 24px; line-height: 1.65; color: #0f172a; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
  th { background: #f1f5f9; }
  pre { background: #0f172a; color: #f8fafc; padding: 14px; border-radius: 8px; overflow-x: auto; }
  blockquote { border-left: 4px solid #6366f1; margin: 16px 0; padding-left: 16px; color: #475569; }
</style>
</head>
<body>${html}</body>
</html>`;
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const outName = filename.endsWith('.html') ? filename : `${filename.replace(/\.[^.]+$/, '')}.html`;
  triggerDownload(blob, outName);
}

export function htmlToSimpleMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild ?? doc.body;
  const lines: string[] = [];

  for (const node of Array.from(root.children)) {
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const txt = (el.textContent ?? '').trim();
    if (tag === 'h1') lines.push(`# ${txt}`);
    else if (tag === 'h2') lines.push(`## ${txt}`);
    else if (tag === 'h3') lines.push(`### ${txt}`);
    else if (tag === 'h4') lines.push(`#### ${txt}`);
    else if (tag === 'blockquote') lines.push(`> ${txt}`);
    else if (tag === 'pre') lines.push(`\`\`\`\n${el.textContent ?? ''}\n\`\`\``);
    else if (tag === 'ul') {
      Array.from(el.querySelectorAll('li')).forEach((li) => lines.push(`- ${(li.textContent ?? '').trim()}`));
    } else if (tag === 'ol') {
      Array.from(el.querySelectorAll('li')).forEach((li, idx) => lines.push(`${idx + 1}. ${(li.textContent ?? '').trim()}`));
    } else if (tag === 'hr') {
      lines.push('---');
    } else if (txt) {
      lines.push(txt);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
