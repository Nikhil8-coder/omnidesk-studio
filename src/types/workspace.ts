export type FileModuleKind =
  | 'spreadsheet'
  | 'slides'
  | 'document'
  | 'code'
  | 'image'
  | 'video'
  | 'audio';

export type SharePermission = 'edit' | 'view';

export type NumberFormatKind = 'general' | 'currency' | 'percent' | 'number' | 'date';

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  numberFormat?: NumberFormatKind;
}

export interface SheetCell {
  raw: string; // raw input e.g. "=SUM(B2:B5)" or "42" or "Hello"
  style?: CellStyle;
}

export interface SheetChartConfig {
  id: string;
  title: string;
  type: 'bar' | 'line' | 'area' | 'pie';
  range: string; // e.g. "A1:C5"
}

export interface SheetTab {
  id: string;
  name: string;
  cells: Record<string, SheetCell>; // key: "A1", "B2"
  colWidths: Record<number, number>; // col index -> px
  rowHeights: Record<number, number>; // row index -> px
  frozenRows?: number;
  charts?: SheetChartConfig[];
}

export interface SpreadsheetData {
  sheets: SheetTab[];
  activeSheetId: string;
}

export type SlideElementKind = 'text' | 'shape' | 'image' | 'code';

export type SlideShapeVariant = 'rect' | 'rounded' | 'circle' | 'arrow' | 'badge';

export interface SlideElement {
  id: string;
  kind: SlideElementKind;
  x: number; // 0..960 coordinate space (16:9)
  y: number; // 0..540 coordinate space
  w: number;
  h: number;
  zIndex: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  opacity?: number;
  shapeVariant?: SlideShapeVariant;
  imageSrc?: string; // data URL or workspace asset path
  codeLang?: string;
}

export type SlideTransition = 'none' | 'fade' | 'slide' | 'zoom';

export interface SlidePage {
  id: string;
  title: string;
  background: string; // hex or CSS linear-gradient
  transition: SlideTransition;
  notes: string;
  elements: SlideElement[];
}

export interface SlidesData {
  themeId: string;
  slides: SlidePage[];
  activeSlideId: string;
}

export interface DocumentData {
  html: string;
  pageView: boolean;
  headerText?: string;
  footerText?: string;
}

export type CodeViewerMode = 'split' | 'editor' | 'preview';

export interface CodeData {
  code: string;
  language: string;
  viewerMode?: CodeViewerMode;
  compareCode?: string; // for diff viewer
}

export interface ImageFilters {
  brightness: number; // 100 default
  contrast: number; // 100 default
  saturation: number; // 100 default
  blur: number; // 0 default
  grayscale: number; // 0 default
  sepia: number; // 0 default
  rotate: number; // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
}

export interface MediaData {
  mimeType: string;
  srcUrl?: string; // relative static URL like ./samples/...
  blobKey?: string; // key in IndexedDB blobs store
  fileName: string;
  sizeBytes?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  filters?: ImageFilters;
  subtitlesVtt?: string;
}

export type WorkspacePayload =
  | { kind: 'spreadsheet'; data: SpreadsheetData }
  | { kind: 'slides'; data: SlidesData }
  | { kind: 'document'; data: DocumentData }
  | { kind: 'code'; data: CodeData }
  | { kind: 'image'; data: MediaData }
  | { kind: 'video'; data: MediaData }
  | { kind: 'audio'; data: MediaData };

export interface WorkspaceFile {
  id: string;
  name: string;
  folder: string;
  kind: FileModuleKind;
  createdAt: number;
  updatedAt: number;
  payload: WorkspacePayload;
  sharedMeta?: {
    permission: SharePermission;
    originAuthor?: string;
    roomId?: string;
  };
}

export interface SerializedShareBundle {
  version: 1;
  permission: SharePermission;
  author: string;
  sharedAt: number;
  file: WorkspaceFile;
  embeddedDataUrl?: string; // for small shared media files
}
