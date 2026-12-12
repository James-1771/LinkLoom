import {Capacitor, registerPlugin} from '@capacitor/core';
import {
  DEFAULT_COLUMN_WIDTHS,
  DEFAULT_VISIBLE_COLUMNS,
  type AppSettings,
  type ColumnId,
  type Language,
  type SortField,
} from '../types/bookmarks';

interface LinkLoomFilesPluginApi {
  saveFile(options: {
    content: string;
    filename: string;
    mimeType: string;
  }): Promise<{saved: boolean; canceled?: boolean; fileName?: string}>;
}

const LinkLoomFiles = registerPlugin<LinkLoomFilesPluginApi>('LinkLoomFiles');

const ALLOWED_COLUMNS = new Set<ColumnId>([
  'title',
  'url',
  'addDate',
  'lastModified',
  'tags',
  'keyword',
  'charset',
  'folder',
]);

const ALLOWED_SORT_FIELDS = new Set<SortField>([
  'order',
  'title',
  'url',
  'addDate',
  'lastModified',
  'tags',
  'keyword',
  'charset',
]);

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeIconDataUri(uri?: string): boolean {
  if (!uri || typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  if (trimmed.length === 0 || trimmed.length > 262_144) return false;
  const match = /^data:image\/(png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon|bmp|avif|svg\+xml)(;[a-z0-9=+-]+)*(;base64)?,/i.exec(
    trimmed
  );
  if (!match) return false;
  const subtype = match[1].toLowerCase();
  if (subtype === 'svg+xml') {
    const rawPayload = trimmed.slice(match[0].length);
    let decoded = '';
    try {
      decoded = match[3] ? atob(rawPayload) : decodeURIComponent(rawPayload);
    } catch {
      return false;
    }
    const lower = decoded.toLowerCase();
    if (
      lower.includes('<script') ||
      lower.includes('foreignobject') ||
      /\son[a-z]+\s*=/.test(lower) ||
      /https?:\/\//i.test(lower)
    ) {
      return false;
    }
  }
  return true;
}

export function sanitizeSettings(raw: unknown): Partial<AppSettings> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<AppSettings> = {};

  if (obj.theme === 'light' || obj.theme === 'dark') out.theme = obj.theme;
  if (obj.language === 'ru' || obj.language === 'en') out.language = obj.language;
  if (typeof obj.uiScale === 'number' && Number.isFinite(obj.uiScale)) {
    out.uiScale = Math.max(0.8, Math.min(1.4, obj.uiScale));
  }
  if (typeof obj.treeWidth === 'number' && Number.isFinite(obj.treeWidth)) {
    out.treeWidth = Math.round(Math.max(180, Math.min(440, obj.treeWidth)));
  }
  if (Array.isArray(obj.visibleColumns)) {
    const filtered = obj.visibleColumns.filter(
      (c): c is ColumnId => typeof c === 'string' && ALLOWED_COLUMNS.has(c as ColumnId)
    );
    out.visibleColumns = filtered.length > 0 ? filtered : [...DEFAULT_VISIBLE_COLUMNS];
  }
  if (obj.columnWidths && typeof obj.columnWidths === 'object' && !Array.isArray(obj.columnWidths)) {
    const widths: Record<ColumnId, number> = {...DEFAULT_COLUMN_WIDTHS};
    const cw = obj.columnWidths as Record<string, unknown>;
    ALLOWED_COLUMNS.forEach((col) => {
      const val = cw[col];
      if (typeof val === 'number' && Number.isFinite(val)) {
        widths[col] = Math.round(Math.max(85, Math.min(620, val)));
      }
    });
    out.columnWidths = widths;
  }
  if (typeof obj.sortField === 'string' && ALLOWED_SORT_FIELDS.has(obj.sortField as SortField)) {
    out.sortField = obj.sortField as SortField;
  }
  if (obj.sortDirection === 'asc' || obj.sortDirection === 'desc') {
    out.sortDirection = obj.sortDirection;
  }
  return out;
}

export function extractDomain(url?: string): string {
  if (!url) return '';
  if (url.startsWith('place:')) return 'place: (Firefox Smart Query)';
  if (url.startsWith('file:')) return url;
  if (url.trim().toLowerCase().startsWith('javascript:')) return 'javascript: (Bookmarklet)';
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '') || url;
  } catch {
    return url;
  }
}

export function formatTimestamp(unixSec: number | undefined, lang: Language, full = false): string {
  if (!unixSec || unixSec <= 0) return '—';
  try {
    const d = new Date(unixSec * 1000);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
    if (full) {
      return d.toLocaleString(locale, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
    return d.toLocaleDateString(locale, {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface SaveFileOutcome {
  status: 'saved' | 'canceled';
  fileName?: string;
}

interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options: {
    suggestedName?: string;
    types?: Array<{description?: string; accept: Record<string, string[]>}>;
  }) => Promise<{
    name?: string;
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export async function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): Promise<SaveFileOutcome> {
  if (Capacitor.isNativePlatform()) {
    const res = await LinkLoomFiles.saveFile({content, filename, mimeType});
    if (res.canceled || !res.saved) {
      return {status: 'canceled'};
    }
    return {status: 'saved', fileName: res.fileName || filename};
  }

  const baseMime = mimeType.split(';')[0].trim() || 'application/octet-stream';
  const extMatch = /\.[^.]+$/i.exec(filename);
  const ext = extMatch ? extMatch[0].toLowerCase() : '';
  const win = typeof window !== 'undefined' ? (window as SavePickerWindow) : null;

  if (win?.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: filename,
        types: ext
          ? [
              {
                description: ext.toUpperCase().slice(1),
                accept: {[baseMime]: [ext]},
              },
            ]
          : undefined,
      });
      const writable = await handle.createWritable();
      await writable.write(new Blob([content], {type: mimeType}));
      await writable.close();
      return {status: 'saved', fileName: handle.name || filename};
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {status: 'canceled'};
      }
      // Cross-origin iframe or unsupported restriction: fall through to Blob download
    }
  }

  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return {status: 'saved', fileName: filename};
}

export function parseSharedBookmarkPayload(raw: {
  url?: string;
  text?: string;
  title?: string;
}): {url: string; title: string} | null {
  const rawUrl = (raw.url || '').trim();
  const rawText = (raw.text || '').trim();
  const rawTitle = (raw.title || '').trim();

  const urlRegex = /https?:\/\/[^\s<>"']+/i;
  let candidateUrl = '';
  if (rawUrl && isSafeHttpUrl(rawUrl)) {
    candidateUrl = rawUrl;
  } else {
    const match = urlRegex.exec(rawText) || urlRegex.exec(rawTitle);
    if (match) {
      candidateUrl = match[0].replace(/[),.;!?]+$/, '');
    }
  }

  if (!candidateUrl || !isSafeHttpUrl(candidateUrl)) {
    return null;
  }

  let title = rawTitle;
  if (!title && rawText) {
    title = rawText
      .replace(candidateUrl, '')
      .replace(/^\s*[-—:|•\n]+|\s*[-—:|•\n]+$/g, '')
      .trim();
  }
  if (!title) {
    title = extractDomain(candidateUrl) || candidateUrl;
  }

  return {url: candidateUrl, title};
}
