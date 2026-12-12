export type BookmarkNodeType = 'folder' | 'bookmark' | 'separator';

export type FolderRole = 'root' | 'menu' | 'toolbar' | 'other' | 'mobile' | 'custom';

export type BrowserTarget = 'firefox' | 'chromium';

export type ThemeMode = 'light' | 'dark';

export type Language = 'ru' | 'en';

export type ColumnId =
  | 'title'
  | 'url'
  | 'addDate'
  | 'lastModified'
  | 'tags'
  | 'keyword'
  | 'charset'
  | 'folder';

export type SortField = 'order' | 'title' | 'url' | 'addDate' | 'lastModified' | 'tags' | 'keyword' | 'charset';

export type SortDirection = 'asc' | 'desc';

export type InsertionPosition =
  | 'above-selected'
  | 'below-selected'
  | 'inside-selected-folder'
  | 'folder-start'
  | 'folder-end';

export interface BookmarkNode {
  id: string;
  parentId: string | null;
  order: number;
  type: BookmarkNodeType;
  title: string;
  url?: string;
  description?: string;
  addDate?: number;
  lastModified?: number;
  iconUri?: string;
  iconHash?: string;
  tags?: string[];
  keyword?: string;
  charset?: string;
  folderRole?: FolderRole;
  folded?: boolean;
  isSpecialPlace?: boolean;
  /** Preserves any additional / non-standard HTML attributes verbatim */
  rawAttributes?: Record<string, string>;
  /** Preserves duplicate ICON attributes found in real Firefox exports */
  extraIcons?: string[];
}

export interface IconRecord {
  hash: string;
  dataUri: string;
}

export interface ImportWarning {
  code:
    | 'DUPLICATE_ATTR'
    | 'INVALID_URL'
    | 'UNEXPECTED_CLOSE_DL'
    | 'UNCLOSED_FOLDERS'
    | 'CHROMIUM_JSON_DETECTED'
    | 'NON_STANDARD_FORMAT'
    | 'EMPTY_FILE'
    | 'DEPTH_LIMIT';
  messageRu: string;
  messageEn: string;
  sample?: string;
  count: number;
}

export interface ImportReport {
  sourceType: 'firefox-html' | 'chromium-html' | 'chromium-json' | 'backup-json' | 'unknown';
  totalNodes: number;
  bookmarksCount: number;
  foldersCount: number;
  separatorsCount: number;
  iconsDeduplicated: number;
  warnings: ImportWarning[];
  durationMs: number;
}

export interface ExportConflictSample {
  id: string;
  title: string;
  detail: string;
}

export interface ExportConflictReport {
  target: BrowserTarget;
  totalBookmarks: number;
  totalFolders: number;
  totalSeparators: number;
  tags: { count: number; samples: ExportConflictSample[] };
  keywords: { count: number; samples: ExportConflictSample[] };
  separators: { count: number; samples: ExportConflictSample[] };
  placeUrls: { count: number; samples: ExportConflictSample[] };
  fileUrls: { count: number; samples: ExportConflictSample[] };
  descriptions: { count: number; samples: ExportConflictSample[] };
  charsetOrIconUri: { count: number; samples: ExportConflictSample[] };
  duplicateUrls: { count: number; samples: ExportConflictSample[] };
  invalidOrEmptyUrls: { count: number; samples: ExportConflictSample[] };
  hasAnyConflicts: boolean;
}

export interface ExportConflictOptions {
  tagsStrategy: 'append-to-title' | 'omit' | 'keep-raw';
  keywordsStrategy: 'append-to-title' | 'omit' | 'keep-raw';
  separatorsStrategy: 'convert-folder' | 'omit' | 'keep-raw';
  placeUrlsStrategy: 'omit' | 'keep';
  descriptionsStrategy: 'omit' | 'keep';
  fileUrlsStrategy: 'keep' | 'omit';
  metaStrategy: 'omit' | 'keep-raw';
  invalidUrlsStrategy: 'keep' | 'omit';
  duplicateUrlsStrategy: 'keep' | 'deduplicate';
  includeRootWrapper: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  language: Language;
  uiScale: number; // 0.8 to 1.4
  visibleColumns: ColumnId[];
  columnWidths: Record<ColumnId, number>;
  treeWidth: number;
  sortField: SortField;
  sortDirection: SortDirection;
}

export interface BackupArchive {
  format: 'markvault-backup';
  version: 1;
  exportedAt: string;
  settings?: Partial<AppSettings>;
  nodes: BookmarkNode[];
  icons: IconRecord[];
}

export const ROOT_ID = '__root__';

export const DEFAULT_COLUMN_WIDTHS: Record<ColumnId, number> = {
  title: 270,
  url: 240,
  addDate: 130,
  lastModified: 130,
  tags: 150,
  keyword: 130,
  charset: 110,
  folder: 160,
};

export const DEFAULT_VISIBLE_COLUMNS: ColumnId[] = [
  'title',
  'url',
  'addDate',
  'tags',
  'keyword',
];

export const DEFAULT_EXPORT_OPTIONS: Record<BrowserTarget, ExportConflictOptions> = {
  firefox: {
    tagsStrategy: 'keep-raw',
    keywordsStrategy: 'keep-raw',
    separatorsStrategy: 'keep-raw',
    placeUrlsStrategy: 'keep',
    descriptionsStrategy: 'keep',
    fileUrlsStrategy: 'keep',
    metaStrategy: 'keep-raw',
    invalidUrlsStrategy: 'keep',
    duplicateUrlsStrategy: 'keep',
    includeRootWrapper: true,
  },
  chromium: {
    tagsStrategy: 'append-to-title',
    keywordsStrategy: 'append-to-title',
    separatorsStrategy: 'convert-folder',
    placeUrlsStrategy: 'omit',
    descriptionsStrategy: 'omit',
    fileUrlsStrategy: 'keep',
    metaStrategy: 'omit',
    invalidUrlsStrategy: 'omit',
    duplicateUrlsStrategy: 'keep',
    includeRootWrapper: true,
  },
};
