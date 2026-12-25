import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import type { SlideElement, SlidePage, SlidesData } from '../types/workspace';

// Canvas is 960 x 540 (16:9); PowerPoint LAYOUT_WIDE is 13.333 x 7.5 inches
const PX_TO_INCH_X = 13.333 / 960;
const PX_TO_INCH_Y = 7.5 / 540;
const EMU_PER_INCH = 914400;

function stripHexHash(color?: string, fallback = 'FFFFFF'): string {
  if (!color) return fallback;
  const match = /#([0-9a-fA-F]{6})/.exec(color);
  return match ? match[1].toUpperCase() : fallback;
}

export async function exportSlidesToPptx(data: SlidesData, filename: string): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = filename.replace(/\.[^.]+$/, '');

  for (const slidePage of data.slides) {
    const slide = pptx.addSlide();
    const bgHex = stripHexHash(slidePage.background, '0F172A');
    slide.background = { color: bgHex };

    if (slidePage.notes?.trim()) {
      slide.addNotes(slidePage.notes);
    }

    const sorted = [...slidePage.elements].sort((a, b) => a.zIndex - b.zIndex);
    for (const el of sorted) {
      const x = el.x * PX_TO_INCH_X;
      const y = el.y * PX_TO_INCH_Y;
      const w = Math.max(0.2, el.w * PX_TO_INCH_X);
      const h = Math.max(0.2, el.h * PX_TO_INCH_Y);

      if (el.kind === 'image' && el.imageSrc) {
        try {
          if (el.imageSrc.startsWith('data:')) {
            slide.addImage({ data: el.imageSrc, x, y, w, h });
          } else {
            slide.addImage({ path: el.imageSrc, x, y, w, h });
          }
        } catch {
          // Fallback rectangle if external/relative asset cannot be embedded directly
          slide.addShape(pptx.ShapeType.rect, {
            x,
            y,
            w,
            h,
            fill: { color: '1E293B' },
            line: { color: '475569', width: 1 },
          });
        }
        continue;
      }

      if (el.kind === 'shape') {
        const shapeMap: Record<string, PptxGenJS.ShapeType> = {
          rect: pptx.ShapeType.rect,
          rounded: pptx.ShapeType.roundRect,
          circle: pptx.ShapeType.ellipse,
          arrow: pptx.ShapeType.rightArrow,
          badge: pptx.ShapeType.roundRect,
        };
        const st = shapeMap[el.shapeVariant ?? 'rect'] ?? pptx.ShapeType.rect;
        slide.addShape(st, {
          x,
          y,
          w,
          h,
          fill: el.bg ? { color: stripHexHash(el.bg, '3B82F6') } : { color: '3B82F6' },
          line: el.borderColor
            ? { color: stripHexHash(el.borderColor, '94A3B8'), width: el.borderWidth ?? 1 }
            : undefined,
        });
        if (el.text) {
          slide.addText(el.text, {
            x,
            y,
            w,
            h,
            fontSize: Math.max(10, Math.round((el.fontSize ?? 16) * 0.75)),
            color: stripHexHash(el.color, 'FFFFFF'),
            bold: el.bold,
            italic: el.italic,
            align: el.align ?? 'center',
            valign: 'middle',
          });
        }
        continue;
      }

      // Text or Code block
      const isCode = el.kind === 'code';
      if (el.bg && el.bg !== 'transparent') {
        slide.addShape(pptx.ShapeType.roundRect, {
          x,
          y,
          w,
          h,
          fill: { color: stripHexHash(el.bg, isCode ? '090D16' : '1E293B') },
          line: el.borderColor ? { color: stripHexHash(el.borderColor, '334155'), width: 1 } : undefined,
        });
      }
      slide.addText(el.text ?? '', {
        x,
        y,
        w,
        h,
        fontSize: Math.max(9, Math.round((el.fontSize ?? (isCode ? 13 : 20)) * 0.75)),
        fontFace: isCode ? 'Consolas' : 'Calibri',
        color: stripHexHash(el.color, 'F8FAFC'),
        bold: el.bold,
        italic: el.italic,
        underline: el.underline ? { style: 'sng' } : undefined,
        align: el.align ?? 'left',
        valign: 'top',
      });
    }
  }

  const outName = filename.endsWith('.pptx') ? filename : `${filename.replace(/\.[^.]+$/, '')}.pptx`;
  await pptx.writeFile({ fileName: outName });
}

export async function importPptxFile(file: File): Promise<SlidesData> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(/slide(\d+)\.xml/i.exec(a)?.[1] ?? '0', 10);
      const nb = parseInt(/slide(\d+)\.xml/i.exec(b)?.[1] ?? '0', 10);
      return na - nb;
    });

  // Read presentation slide size if present
  let slideWidthEmu = 12192000; // default 13.333 in
  let slideHeightEmu = 6858000; // default 7.5 in
  const presFile = zip.file('ppt/presentation.xml');
  if (presFile) {
    const presXml = await presFile.async('string');
    const doc = new DOMParser().parseFromString(presXml, 'application/xml');
    const sldSz = doc.getElementsByTagName('p:sldSz')[0];
    if (sldSz) {
      const cx = Number(sldSz.getAttribute('cx'));
      const cy = Number(sldSz.getAttribute('cy'));
      if (cx > 0) slideWidthEmu = cx;
      if (cy > 0) slideHeightEmu = cy;
    }
  }

  const scaleX = 960 / slideWidthEmu;
  const scaleY = 540 / slideHeightEmu;

  const slides: SlidePage[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const spPath = slidePaths[i];
    const xmlStr = await zip.file(spPath)!.async('string');
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');

    // Load rels for images
    const slideNum = /slide(\d+)\.xml/i.exec(spPath)?.[1] ?? String(i + 1);
    const relPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    const relMap = new Map<string, string>();
    const relFile = zip.file(relPath);
    if (relFile) {
      const relXml = await relFile.async('string');
      const relDoc = new DOMParser().parseFromString(relXml, 'application/xml');
      const rels = Array.from(relDoc.getElementsByTagName('Relationship'));
      for (const r of rels) {
        const id = r.getAttribute('Id');
        const target = r.getAttribute('Target');
        if (id && target) relMap.set(id, target);
      }
    }

    // Background color check
    let bg = '#0f172a';
    const bgClr = doc.getElementsByTagName('p:bg')[0]?.getElementsByTagName('a:srgbClr')[0]?.getAttribute('val');
    if (bgClr) bg = `#${bgClr}`;

    const elements: SlideElement[] = [];
    let z = 1;

    // Extract shapes / text boxes (<p:sp>)
    const shapes = Array.from(doc.getElementsByTagName('p:sp'));
    for (const sp of shapes) {
      const off = sp.getElementsByTagName('a:off')[0];
      const ext = sp.getElementsByTagName('a:ext')[0];
      const x = off ? Math.round(Number(off.getAttribute('x') ?? 0) * scaleX) : 60;
      const y = off ? Math.round(Number(off.getAttribute('y') ?? 0) * scaleY) : 60 + z * 30;
      const w = ext ? Math.max(80, Math.round(Number(ext.getAttribute('cx') ?? EMU_PER_INCH * 4) * scaleX)) : 400;
      const h = ext ? Math.max(36, Math.round(Number(ext.getAttribute('cy') ?? EMU_PER_INCH * 1) * scaleY)) : 80;

      const paragraphs = Array.from(sp.getElementsByTagName('a:p'));
      const lines = paragraphs
        .map((p) =>
          Array.from(p.getElementsByTagName('a:t'))
            .map((t) => t.textContent ?? '')
            .join(''),
        )
        .filter((l) => l.trim() !== '');

      const solidFill = sp.getElementsByTagName('p:spPr')[0]?.getElementsByTagName('a:srgbClr')[0]?.getAttribute('val');
      const rPr = sp.getElementsByTagName('a:rPr')[0];
      const szAttr = rPr?.getAttribute('sz');
      const textClr = rPr?.getElementsByTagName('a:srgbClr')[0]?.getAttribute('val');
      const fontSize = szAttr ? Math.max(12, Math.round(Number(szAttr) / 100)) : 20;

      if (lines.length > 0) {
        elements.push({
          id: `el-${Date.now()}-${i}-${z}`,
          kind: 'text',
          x: Math.max(0, Math.min(860, x)),
          y: Math.max(0, Math.min(480, y)),
          w: Math.min(940, w),
          h: Math.min(500, h),
          zIndex: z++,
          text: lines.join('\n'),
          fontSize,
          color: textClr ? `#${textClr}` : bg === '#0f172a' ? '#f8fafc' : '#0f172a',
          bg: solidFill ? `#${solidFill}` : 'transparent',
          bold: rPr?.getAttribute('b') === '1',
        });
      } else if (solidFill) {
        elements.push({
          id: `el-${Date.now()}-${i}-${z}`,
          kind: 'shape',
          shapeVariant: 'rect',
          x,
          y,
          w,
          h,
          zIndex: z++,
          bg: `#${solidFill}`,
        });
      }
    }

    // Extract pictures (<p:pic>)
    const pics = Array.from(doc.getElementsByTagName('p:pic'));
    for (const pic of pics) {
      const blip = pic.getElementsByTagName('a:blip')[0];
      const embedId = blip?.getAttribute('r:embed');
      const target = embedId ? relMap.get(embedId) : undefined;
      if (!target) continue;
      const normalized = target.startsWith('..') ? `ppt/${target.replace(/^\.\.\//, '')}` : `ppt/slides/${target}`;
      const mediaFile = zip.file(normalized);
      if (!mediaFile) continue;

      const b64 = await mediaFile.async('base64');
      const extName = normalized.split('.').pop()?.toLowerCase() ?? 'png';
      const mime = extName === 'jpg' ? 'jpeg' : extName;
      const off = pic.getElementsByTagName('a:off')[0];
      const ext = pic.getElementsByTagName('a:ext')[0];
      elements.push({
        id: `el-${Date.now()}-${i}-${z}`,
        kind: 'image',
        x: off ? Math.round(Number(off.getAttribute('x') ?? 0) * scaleX) : 80,
        y: off ? Math.round(Number(off.getAttribute('y') ?? 0) * scaleY) : 80,
        w: ext ? Math.max(60, Math.round(Number(ext.getAttribute('cx') ?? EMU_PER_INCH * 4) * scaleX)) : 320,
        h: ext ? Math.max(60, Math.round(Number(ext.getAttribute('cy') ?? EMU_PER_INCH * 3) * scaleY)) : 200,
        zIndex: z++,
        imageSrc: `data:image/${mime};base64,${b64}`,
      });
    }

    // Speaker notes
    let notes = '';
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${slideNum}.xml`);
    if (notesFile) {
      const notesXml = await notesFile.async('string');
      const notesDoc = new DOMParser().parseFromString(notesXml, 'application/xml');
      notes = Array.from(notesDoc.getElementsByTagName('a:t'))
        .map((n) => n.textContent ?? '')
        .join(' ')
        .trim();
    }

    slides.push({
      id: `slide-${Date.now()}-${i}`,
      title: `Slide ${i + 1}`,
      background: bg,
      transition: 'fade',
      notes,
      elements,
    });
  }

  if (slides.length === 0) {
    slides.push({
      id: `slide-${Date.now()}-0`,
      title: 'Slide 1',
      background: '#0f172a',
      transition: 'fade',
      notes: '',
      elements: [],
    });
  }

  return {
    themeId: 'midnight',
    slides,
    activeSlideId: slides[0].id,
  };
}
