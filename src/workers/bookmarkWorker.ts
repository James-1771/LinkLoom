import {
  ROOT_ID,
  type BackupArchive,
  type BookmarkNode,
  type BrowserTarget,
  type ExportConflictOptions,
  type ExportConflictReport,
  type ExportConflictSample,
  type FolderRole,
  type IconRecord,
  type ImportReport,
  type ImportWarning,
} from '../types/bookmarks';
import {isSafeIconDataUri, sanitizeSettings} from '../utils/browserLaunch';

interface WorkerScope {
  postMessage: (msg: WorkerResponse) => void;
  onmessage: ((e: MessageEvent<WorkerRequest>) => void | Promise<void>) | null;
}

const workerSelf = self as unknown as WorkerScope;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype', '__PROTO__', 'CONSTRUCTOR', 'PROTOTYPE']);
const MAX_FOLDER_DEPTH = 150;

function sanitizeRawAttributes(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k) || typeof v !== 'string') continue;
    out[k] = v;
    count++;
  }
  return count > 0 ? out : undefined;
}

function sanitizeBackupNodes(rawNodes: unknown[]): BookmarkNode[] {
  const MAX_BACKUP_NODES = 500_000;
  const MAX_ID_LENGTH = 512;
  const MAX_TITLE_LENGTH = 16_384;
  const MAX_URL_LENGTH = 65_536;
  const MAX_DESCRIPTION_LENGTH = 65_536;

  if (rawNodes.length > MAX_BACKUP_NODES) {
    throw new Error(`Backup contains too many items (${rawNodes.length}). Maximum supported: ${MAX_BACKUP_NODES}.`);
  }

  const valid: BookmarkNode[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < rawNodes.length; i++) {
    const item = rawNodes[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Invalid backup: item ${i + 1} is not an object.`);
    }
    const n = item as Record<string, unknown>;
    if (
      typeof n.id !== 'string' ||
      !n.id ||
      n.id.length > MAX_ID_LENGTH ||
      n.id === ROOT_ID
    ) {
      throw new Error(`Invalid backup: item ${i + 1} has an invalid ID.`);
    }
    if (ids.has(n.id)) {
      throw new Error(`Invalid backup: duplicate item ID "${n.id}".`);
    }
    ids.add(n.id);

    if (n.type !== 'folder' && n.type !== 'bookmark' && n.type !== 'separator') {
      throw new Error(`Invalid backup: item "${n.id}" has an unsupported type.`);
    }
    if (n.parentId !== undefined && n.parentId !== null && typeof n.parentId !== 'string') {
      throw new Error(`Invalid backup: item "${n.id}" has an invalid parent ID.`);
    }
    if (typeof n.title === 'string' && n.title.length > MAX_TITLE_LENGTH) {
      throw new Error(`Invalid backup: title for item "${n.id}" is too long.`);
    }
    if (typeof n.url === 'string' && n.url.length > MAX_URL_LENGTH) {
      throw new Error(`Invalid backup: URL for item "${n.id}" is too long.`);
    }
    if (typeof n.description === 'string' && n.description.length > MAX_DESCRIPTION_LENGTH) {
      throw new Error(`Invalid backup: description for item "${n.id}" is too long.`);
    }

    const node: BookmarkNode = {
      id: n.id,
      parentId: typeof n.parentId === 'string' && n.parentId ? n.parentId : null,
      order: typeof n.order === 'number' && Number.isFinite(n.order) ? n.order : i,
      type: n.type,
      title: typeof n.title === 'string' ? n.title : '',
    };
    if (typeof n.url === 'string') node.url = n.url;
    if (typeof n.description === 'string') node.description = n.description;
    if (typeof n.addDate === 'number' && Number.isFinite(n.addDate)) node.addDate = n.addDate;
    if (typeof n.lastModified === 'number' && Number.isFinite(n.lastModified)) {
      node.lastModified = n.lastModified;
    }
    if (typeof n.iconUri === 'string') node.iconUri = n.iconUri;
    if (typeof n.iconHash === 'string') node.iconHash = n.iconHash;
    if (Array.isArray(n.tags)) {
      const tags = n.tags.filter((t): t is string => typeof t === 'string' && t.length > 0);
      if (tags.length > 0) node.tags = tags;
    }
    if (typeof n.keyword === 'string') node.keyword = n.keyword;
    if (typeof n.charset === 'string') node.charset = n.charset;
    if (
      n.folderRole === 'root' ||
      n.folderRole === 'menu' ||
      n.folderRole === 'toolbar' ||
      n.folderRole === 'other' ||
      n.folderRole === 'mobile' ||
      n.folderRole === 'custom'
    ) {
      node.folderRole = n.folderRole;
    }
    if (typeof n.folded === 'boolean') node.folded = n.folded;
    if (typeof n.isSpecialPlace === 'boolean') node.isSpecialPlace = n.isSpecialPlace;
    const rawAttrs = sanitizeRawAttributes(n.rawAttributes);
    if (rawAttrs) node.rawAttributes = rawAttrs;
    if (Array.isArray(n.extraIcons)) {
      const extras = n.extraIcons.filter((x): x is string => typeof x === 'string');
      if (extras.length > 0) node.extraIcons = extras;
    }
    valid.push(node);
  }

  const nodeById = new Map(valid.map((node) => [node.id, node]));
  for (const node of valid) {
    if (!node.parentId || node.parentId === ROOT_ID) continue;
    const parent = nodeById.get(node.parentId);
    if (!parent) {
      throw new Error(`Invalid backup: parent "${node.parentId}" for item "${node.id}" does not exist.`);
    }
    if (parent.type !== 'folder') {
      throw new Error(`Invalid backup: parent "${node.parentId}" for item "${node.id}" is not a folder.`);
    }
  }

  // Each node has at most one parent. An iterative color walk detects cycles without recursion.
  const state = new Map<string, 0 | 1 | 2>();
  for (const node of valid) {
    if (state.get(node.id) === 2) continue;
    const path: string[] = [];
    let current: string | null = node.id;
    while (current && current !== ROOT_ID) {
      const currentState = state.get(current) ?? 0;
      if (currentState === 2) break;
      if (currentState === 1) {
        throw new Error(`Invalid backup: circular folder relationship detected at "${current}".`);
      }
      state.set(current, 1);
      path.push(current);
      current = nodeById.get(current)?.parentId ?? null;
    }
    for (const id of path) state.set(id, 2);
  }

  return valid;
}

function sanitizeBackupIcons(rawIcons: unknown): IconRecord[] {
  if (!Array.isArray(rawIcons)) return [];
  const valid: IconRecord[] = [];
  for (const item of rawIcons) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.hash === 'string' &&
      rec.hash.length > 0 &&
      typeof rec.dataUri === 'string' &&
      isSafeIconDataUri(rec.dataUri)
    ) {
      valid.push({hash: rec.hash, dataUri: rec.dataUri});
    }
  }
  return valid;
}

export type WorkerRequest =
  | {
      requestId: string;
      action: 'PARSE_FILE';
      file?: File;
      text?: string;
      fileName: string;
    }
  | {
      requestId: string;
      action: 'ANALYZE_EXPORT';
      nodes: BookmarkNode[];
      target: BrowserTarget;
    }
  | {
      requestId: string;
      action: 'SERIALIZE_EXPORT';
      nodes: BookmarkNode[];
      icons: Record<string, string>;
      target: BrowserTarget;
      options: ExportConflictOptions;
    }
  | {
      requestId: string;
      action: 'BUILD_BACKUP';
      nodes: BookmarkNode[];
      icons: IconRecord[];
      settings?: Record<string, unknown>;
    };

export type WorkerResponse =
  | {
      requestId: string;
      type: 'PROGRESS';
      percent: number;
      processed: number;
    }
  | {
      requestId: string;
      type: 'PARSE_RESULT';
      nodes: BookmarkNode[];
      icons: IconRecord[];
      report: ImportReport;
      restoredSettings?: Record<string, unknown>;
    }
  | {
      requestId: string;
      type: 'ANALYZE_RESULT';
      report: ExportConflictReport;
    }
  | {
      requestId: string;
      type: 'EXPORT_RESULT';
      html: string;
      skippedElements: number;
    }
  | {
      requestId: string;
      type: 'BACKUP_RESULT';
      json: string;
    }
  | {
      requestId: string;
      type: 'ERROR';
      message: string;
    };

function makeId(counter: number): string {
  return `bm_${Date.now().toString(36)}_${counter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function hashDataUri(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 255) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${str.length.toString(36)}`;
}

const namedEntities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

function decodeHtmlEntities(input: string): string {
  if (input.indexOf('&') === -1) return input;
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, ent: string) => {
    if (ent[0] === '#') {
      const code =
        ent[1] === 'x' || ent[1] === 'X'
          ? parseInt(ent.slice(2), 16)
          : parseInt(ent.slice(1), 10);
      if (!Number.isNaN(code) && code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return match;
    }
    return namedEntities[ent] ?? match;
  });
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface ParsedAttr {
  key: string;
  value: string;
}

function parseAttributes(attrSlice: string): ParsedAttr[] {
  const attrs: ParsedAttr[] = [];
  const len = attrSlice.length;
  let i = 0;
  while (i < len) {
    while (i < len && attrSlice.charCodeAt(i) <= 32) i++;
    if (i >= len) break;

    const nameStart = i;
    while (i < len) {
      const ch = attrSlice.charCodeAt(i);
      if (ch === 61 || ch <= 32 || ch === 47) break; // '=' space '/'
      i++;
    }
    const rawKey = attrSlice.slice(nameStart, i).trim().toUpperCase();
    if (!rawKey) {
      i++;
      continue;
    }

    while (i < len && attrSlice.charCodeAt(i) <= 32) i++;
    let value = '';
    if (i < len && attrSlice.charCodeAt(i) === 61) {
      i++; // skip '='
      while (i < len && attrSlice.charCodeAt(i) <= 32) i++;
      if (i < len) {
        const q = attrSlice.charCodeAt(i);
        if (q === 34 || q === 39) {
          i++;
          const valStart = i;
          while (i < len && attrSlice.charCodeAt(i) !== q) i++;
          value = decodeHtmlEntities(attrSlice.slice(valStart, i));
          if (i < len) i++;
        } else {
          const valStart = i;
          while (i < len && attrSlice.charCodeAt(i) > 32) i++;
          value = decodeHtmlEntities(attrSlice.slice(valStart, i));
        }
      }
    }
    attrs.push({key: rawKey, value});
  }
  return attrs;
}

function pushWarning(
  map: Map<ImportWarning['code'], ImportWarning>,
  code: ImportWarning['code'],
  messageRu: string,
  messageEn: string,
  sample?: string
): void {
  const existing = map.get(code);
  if (existing) {
    existing.count += 1;
    if (!existing.sample && sample) existing.sample = sample;
  } else {
    map.set(code, {code, messageRu, messageEn, sample, count: 1});
  }
}

function parseNetscapeHtml(
  requestId: string,
  html: string
): {nodes: BookmarkNode[]; icons: IconRecord[]; report: ImportReport} {
  const t0 = performance.now();
  const nodes: BookmarkNode[] = [];
  const iconMap = new Map<string, string>();
  const warningsMap = new Map<ImportWarning['code'], ImportWarning>();
  const orderCounterByParent = new Map<string, number>();

  const nextOrder = (parentId: string): number => {
    const cur = orderCounterByParent.get(parentId) ?? 0;
    orderCounterByParent.set(parentId, cur + 1);
    return cur;
  };

  let idCounter = 1;
  const folderStack: string[] = [ROOT_ID];
  let pendingFolderId: string | null = null;
  let lastCreatedNode: BookmarkNode | null = null;
  let sourceType: ImportReport['sourceType'] = 'chromium-html';
  let bookmarksCount = 0;
  let foldersCount = 0;
  let separatorsCount = 0;

  let insideH3 = false;
  let insideA = false;
  let insideDD = false;
  let currentFolderAttrs: ParsedAttr[] = [];
  let currentBookmarkAttrs: ParsedAttr[] = [];
  let textStart = 0;
  let ddBuffer = '';

  const totalLen = html.length;
  let lastProgressAt = 0;

  const commitDDIfAny = () => {
    if (insideDD && lastCreatedNode) {
      const cleaned = decodeHtmlEntities(ddBuffer).replace(/\r\n/g, '\n').trim();
      if (cleaned) {
        lastCreatedNode.description = cleaned;
      }
    }
    insideDD = false;
    ddBuffer = '';
  };

  const currentParentId = (): string => folderStack[folderStack.length - 1] ?? ROOT_ID;

  let i = 0;
  while (i < totalLen) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      if (insideDD) {
        ddBuffer += html.slice(i);
      }
      break;
    }

    if (insideDD && lt > i) {
      ddBuffer += html.slice(i, lt);
    }

    // Comment <!-- ... -->
    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4);
      i = endComment === -1 ? totalLen : endComment + 3;
      continue;
    }

    // Scan to closing '>' respecting quoted attribute strings (safe with data URIs)
    let gt = lt + 1;
    let quote: number | null = null;
    while (gt < totalLen) {
      const ch = html.charCodeAt(gt);
      if (quote !== null) {
        if (ch === quote) quote = null;
      } else {
        if (ch === 34 || ch === 39) quote = ch;
        else if (ch === 62) break;
      }
      gt++;
    }
    if (gt >= totalLen) break;

    const rawTag = html.slice(lt + 1, gt).trim();
    i = gt + 1;

    if (i - lastProgressAt > 450000) {
      lastProgressAt = i;
      workerSelf.postMessage({
        requestId,
        type: 'PROGRESS',
        percent: Math.min(92, Math.round((i / totalLen) * 90)),
        processed: nodes.length,
      } satisfies WorkerResponse);
    }

    if (!rawTag || rawTag[0] === '!') continue;

    // Extract tag name
    let spaceIdx = -1;
    for (let k = 0; k < rawTag.length; k++) {
      if (rawTag.charCodeAt(k) <= 32) {
        spaceIdx = k;
        break;
      }
    }
    const tagName = (spaceIdx === -1 ? rawTag : rawTag.slice(0, spaceIdx)).toUpperCase();
    const attrSlice = spaceIdx === -1 ? '' : rawTag.slice(spaceIdx + 1);

    if (tagName === 'DD') {
      commitDDIfAny();
      insideDD = true;
      ddBuffer = '';
      continue;
    }

    // New structural tag ends any pending <DD>
    if (
      insideDD &&
      (tagName === 'DT' ||
        tagName === 'DL' ||
        tagName === '/DL' ||
        tagName === 'HR' ||
        tagName === 'H3' ||
        tagName === 'A' ||
        tagName === '/P')
    ) {
      commitDDIfAny();
    }

    if (tagName === 'HR') {
      pendingFolderId = null;
      const parentId = currentParentId();
      const sep: BookmarkNode = {
        id: makeId(idCounter++),
        parentId,
        order: nextOrder(parentId),
        type: 'separator',
        title: '───',
      };
      nodes.push(sep);
      lastCreatedNode = sep;
      separatorsCount++;
      sourceType = 'firefox-html';
      continue;
    }

    if (tagName === 'DT') {
      // A new <DT> without preceding <DL> means previous <H3> had no <DL> body
      pendingFolderId = null;
      continue;
    }

    if (tagName === 'DL') {
      if (pendingFolderId) {
        folderStack.push(pendingFolderId);
        pendingFolderId = null;
      }
      continue;
    }

    if (tagName === '/DL') {
      pendingFolderId = null;
      if (folderStack.length > 1) {
        folderStack.pop();
      } else {
        pushWarning(
          warningsMap,
          'UNEXPECTED_CLOSE_DL',
          'Обнаружены лишние закрывающие теги </DL> в структуре HTML (исправлено автоматически).',
          'Extra closing </DL> tags detected in HTML structure (auto-recovered).'
        );
      }
      continue;
    }

    if (tagName === 'H3') {
      insideH3 = true;
      currentFolderAttrs = parseAttributes(attrSlice);
      textStart = i;
      continue;
    }

    if (tagName === '/H3' && insideH3) {
      insideH3 = false;
      const title = decodeHtmlEntities(html.slice(textStart, lt)).trim();
      const parentId = currentParentId();
      const node: BookmarkNode = {
        id: makeId(idCounter++),
        parentId,
        order: nextOrder(parentId),
        type: 'folder',
        title: title || 'Folder',
        folderRole: 'custom',
      };
      const rawAttrs: Record<string, string> = {};
      for (const {key, value} of currentFolderAttrs) {
        if (key === 'ADD_DATE') {
          const num = parseInt(value, 10);
          if (!Number.isNaN(num)) node.addDate = num;
        } else if (key === 'LAST_MODIFIED') {
          const num = parseInt(value, 10);
          if (!Number.isNaN(num)) node.lastModified = num;
        } else if (key === 'PERSONAL_TOOLBAR_FOLDER') {
          if (value.toLowerCase() === 'true') node.folderRole = 'toolbar';
          rawAttrs[key] = value;
        } else if (key === 'FOLDED') {
          node.folded = true;
          rawAttrs[key] = value;
        } else if (!FORBIDDEN_KEYS.has(key)) {
          rawAttrs[key] = value;
        }
      }
      if (Object.keys(rawAttrs).length > 0) node.rawAttributes = rawAttrs;
      nodes.push(node);
      pendingFolderId = node.id;
      lastCreatedNode = node;
      foldersCount++;
      continue;
    }

    if (tagName === 'A') {
      insideA = true;
      currentBookmarkAttrs = parseAttributes(attrSlice);
      textStart = i;
      continue;
    }

    if (tagName === '/A' && insideA) {
      insideA = false;
      const title = decodeHtmlEntities(html.slice(textStart, lt)).trim();
      const parentId = currentParentId();
      const node: BookmarkNode = {
        id: makeId(idCounter++),
        parentId,
        order: nextOrder(parentId),
        type: 'bookmark',
        title,
      };
      const rawAttrs: Record<string, string> = {};
      let seenIcon = false;
      for (const {key, value} of currentBookmarkAttrs) {
        if (key === 'HREF') {
          node.url = value;
          if (value.startsWith('place:')) {
            node.isSpecialPlace = true;
            sourceType = 'firefox-html';
          }
        } else if (key === 'ADD_DATE') {
          const num = parseInt(value, 10);
          if (!Number.isNaN(num)) node.addDate = num;
        } else if (key === 'LAST_MODIFIED') {
          const num = parseInt(value, 10);
          if (!Number.isNaN(num)) node.lastModified = num;
        } else if (key === 'ICON_URI') {
          node.iconUri = value;
          sourceType = 'firefox-html';
        } else if (key === 'ICON') {
          if (!seenIcon) {
            seenIcon = true;
            if (value && isSafeIconDataUri(value)) {
              const hash = hashDataUri(value);
              if (!iconMap.has(hash)) iconMap.set(hash, value);
              node.iconHash = hash;
            }
          } else {
            if (!node.extraIcons) node.extraIcons = [];
            node.extraIcons.push(value);
            pushWarning(
              warningsMap,
              'DUPLICATE_ATTR',
              'В исходном файле найдены дублирующиеся атрибуты ICON у некоторых закладок (сохранены без потерь).',
              'Duplicate ICON attributes found on some bookmarks (preserved losslessly).',
              title || node.url
            );
          }
        } else if (key === 'TAGS') {
          const parsedTags = value
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
          if (parsedTags.length > 0) node.tags = parsedTags;
          sourceType = 'firefox-html';
        } else if (key === 'SHORTCUTURL') {
          node.keyword = value;
          sourceType = 'firefox-html';
        } else if (key === 'LAST_CHARSET') {
          node.charset = value;
          sourceType = 'firefox-html';
        } else if (!FORBIDDEN_KEYS.has(key)) {
          rawAttrs[key] = value;
        }
      }
      if (!node.url) {
        pushWarning(
          warningsMap,
          'INVALID_URL',
          'Обнаружены закладки без атрибута HREF (сохранены с пустым URL).',
          'Bookmarks missing HREF attribute were detected (preserved with empty URL).',
          title
        );
      }
      if (Object.keys(rawAttrs).length > 0) node.rawAttributes = rawAttrs;
      nodes.push(node);
      lastCreatedNode = node;
      bookmarksCount++;
      continue;
    }
  }

  commitDDIfAny();

  if (folderStack.length > 1) {
    pushWarning(
      warningsMap,
      'UNCLOSED_FOLDERS',
      'Несколько папок в файле не имели закрывающего тега </DL> (структура восстановлена).',
      'Some folders in the file lacked closing </DL> tags (hierarchy recovered).'
    );
  }

  if (nodes.length === 0) {
    pushWarning(
      warningsMap,
      'EMPTY_FILE',
      'В файле не найдено ни одной закладки или папки формата Netscape HTML.',
      'No bookmarks or folders were found in this Netscape HTML file.'
    );
  }

  const icons: IconRecord[] = [];
  iconMap.forEach((dataUri, hash) => {
    icons.push({hash, dataUri});
  });

  return {
    nodes,
    icons,
    report: {
      sourceType,
      totalNodes: nodes.length,
      bookmarksCount,
      foldersCount,
      separatorsCount,
      iconsDeduplicated: icons.length,
      warnings: Array.from(warningsMap.values()),
      durationMs: Math.round(performance.now() - t0),
    },
  };
}

interface ChromiumJsonNode {
  name?: string;
  type?: 'folder' | 'url';
  url?: string;
  date_added?: string;
  date_modified?: string;
  children?: ChromiumJsonNode[];
  meta_info?: Record<string, string>;
}

function chromeTimestampToUnix(ts?: string): number | undefined {
  if (!ts) return undefined;
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  // Chrome stores microseconds since 1601-01-01
  const unix = Math.floor(num / 1_000_000 - 11_644_473_600);
  return unix > 0 ? unix : undefined;
}

function parseChromiumJson(
  jsonText: string
): {nodes: BookmarkNode[]; icons: IconRecord[]; report: ImportReport} {
  const t0 = performance.now();
  const parsed = JSON.parse(jsonText) as {roots?: Record<string, ChromiumJsonNode>};
  const nodes: BookmarkNode[] = [];
  let idCounter = 1;
  let bookmarksCount = 0;
  let foldersCount = 0;
  let skippedDepthCount = 0;

  const countSubtreeNodes = (root: ChromiumJsonNode): number => {
    const stack: ChromiumJsonNode[] = [root];
    let count = 0;
    while (stack.length > 0) {
      const current = stack.pop()!;
      count += 1;
      if (Array.isArray(current.children)) {
        for (const child of current.children) {
          if (child && typeof child === 'object') stack.push(child);
        }
      }
    }
    return count;
  };

  const walk = (
    item: ChromiumJsonNode,
    parentId: string,
    order: number,
    depth: number,
    role?: FolderRole
  ) => {
    if (depth > MAX_FOLDER_DEPTH) {
      skippedDepthCount += countSubtreeNodes(item);
      return;
    }
    const id = makeId(idCounter++);
    if (item.type === 'folder' || item.children) {
      const folder: BookmarkNode = {
        id,
        parentId,
        order,
        type: 'folder',
        title: typeof item.name === 'string' ? item.name : 'Folder',
        addDate: chromeTimestampToUnix(item.date_added),
        lastModified: chromeTimestampToUnix(item.date_modified),
        folderRole: role ?? 'custom',
      };
      const meta = sanitizeRawAttributes(item.meta_info);
      if (meta) folder.rawAttributes = meta;
      nodes.push(folder);
      foldersCount++;
      const children = Array.isArray(item.children) ? item.children : [];
      for (let i = 0; i < children.length; i++) {
        walk(children[i], id, i, depth + 1);
      }
    } else {
      const bm: BookmarkNode = {
        id,
        parentId,
        order,
        type: 'bookmark',
        title: typeof item.name === 'string' ? item.name : typeof item.url === 'string' ? item.url : '',
        url: typeof item.url === 'string' ? item.url : '',
        addDate: chromeTimestampToUnix(item.date_added),
        lastModified: chromeTimestampToUnix(item.date_modified),
      };
      const meta = sanitizeRawAttributes(item.meta_info);
      if (meta) bm.rawAttributes = meta;
      nodes.push(bm);
      bookmarksCount++;
    }
  };

  const roots = parsed.roots || {};
  let rootOrder = 0;
  if (roots.bookmark_bar) walk(roots.bookmark_bar, ROOT_ID, rootOrder++, 0, 'toolbar');
  if (roots.other) walk(roots.other, ROOT_ID, rootOrder++, 0, 'other');
  if (roots.synced) walk(roots.synced, ROOT_ID, rootOrder++, 0, 'mobile');

  return {
    nodes,
    icons: [],
    report: {
      sourceType: 'chromium-json',
      totalNodes: nodes.length,
      bookmarksCount,
      foldersCount,
      separatorsCount: 0,
      iconsDeduplicated: 0,
      warnings: [
        {
          code: 'CHROMIUM_JSON_DETECTED',
          messageRu: 'Распознан внутренний JSON-файл закладок Chromium (Bookmarks). Преобразован в структуру приложения.',
          messageEn: 'Detected internal Chromium Bookmarks JSON file. Converted into vault structure.',
          count: 1,
        },
        ...(skippedDepthCount > 0
          ? [{
              code: 'DEPTH_LIMIT' as const,
              messageRu: `Из-за ограничения глубины вложенности ${MAX_FOLDER_DEPTH} пропущено элементов.`,
              messageEn: `Items were skipped because the maximum folder depth is ${MAX_FOLDER_DEPTH}.`,
              count: skippedDepthCount,
            }]
          : []),
      ],
      durationMs: Math.round(performance.now() - t0),
    },
  };
}

function analyzeExport(nodes: BookmarkNode[], target: BrowserTarget): ExportConflictReport {
  const MAX_SAMPLES = 30;
  const tags: ExportConflictSample[] = [];
  const keywords: ExportConflictSample[] = [];
  const separators: ExportConflictSample[] = [];
  const placeUrls: ExportConflictSample[] = [];
  const fileUrls: ExportConflictSample[] = [];
  const descriptions: ExportConflictSample[] = [];
  const charsetOrIconUri: ExportConflictSample[] = [];
  const duplicateUrls: ExportConflictSample[] = [];
  const invalidOrEmptyUrls: ExportConflictSample[] = [];

  let tagsCount = 0;
  let keywordsCount = 0;
  let separatorsCount = 0;
  let placeUrlsCount = 0;
  let fileUrlsCount = 0;
  let descriptionsCount = 0;
  let charsetOrIconUriCount = 0;
  let duplicateUrlsCount = 0;
  let invalidOrEmptyUrlsCount = 0;

  let totalBookmarks = 0;
  let totalFolders = 0;
  let totalSeparators = 0;

  const seenUrls = new Set<string>();

  for (const n of nodes) {
    if (n.type === 'folder') {
      totalFolders++;
      if (n.description) {
        descriptionsCount++;
        if (descriptions.length < MAX_SAMPLES) {
          descriptions.push({id: n.id, title: n.title, detail: n.description.slice(0, 80)});
        }
      }
      continue;
    }
    if (n.type === 'separator') {
      totalSeparators++;
      if (target === 'chromium') {
        separatorsCount++;
        if (separators.length < MAX_SAMPLES) {
          separators.push({id: n.id, title: n.title || '<HR>', detail: '<HR>'});
        }
      }
      continue;
    }

    totalBookmarks++;

    if (n.tags && n.tags.length > 0 && target === 'chromium') {
      tagsCount++;
      if (tags.length < MAX_SAMPLES) {
        tags.push({id: n.id, title: n.title || n.url || '', detail: n.tags.join(', ')});
      }
    }

    if (n.keyword && target === 'chromium') {
      keywordsCount++;
      if (keywords.length < MAX_SAMPLES) {
        keywords.push({id: n.id, title: n.title || n.url || '', detail: n.keyword});
      }
    }

    if (n.description && target === 'chromium') {
      descriptionsCount++;
      if (descriptions.length < MAX_SAMPLES) {
        descriptions.push({id: n.id, title: n.title || n.url || '', detail: n.description.slice(0, 80)});
      }
    }

    if ((n.charset || n.iconUri) && target === 'chromium') {
      charsetOrIconUriCount++;
      if (charsetOrIconUri.length < MAX_SAMPLES) {
        charsetOrIconUri.push({
          id: n.id,
          title: n.title || n.url || '',
          detail: [n.charset ? `CHARSET=${n.charset}` : '', n.iconUri ? 'ICON_URI' : '']
            .filter(Boolean)
            .join(', '),
        });
      }
    }

    const url = (n.url || '').trim();
    if (!url) {
      invalidOrEmptyUrlsCount++;
      if (invalidOrEmptyUrls.length < MAX_SAMPLES) {
        invalidOrEmptyUrls.push({id: n.id, title: n.title || '(без названия)', detail: 'Empty URL'});
      }
    } else {
      if (url.startsWith('place:') && target === 'chromium') {
        placeUrlsCount++;
        if (placeUrls.length < MAX_SAMPLES) {
          placeUrls.push({id: n.id, title: n.title, detail: url});
        }
      } else if (url.startsWith('file://')) {
        fileUrlsCount++;
        if (fileUrls.length < MAX_SAMPLES) {
          fileUrls.push({id: n.id, title: n.title, detail: url});
        }
      }

      if (seenUrls.has(url)) {
        duplicateUrlsCount++;
        if (duplicateUrls.length < MAX_SAMPLES) {
          duplicateUrls.push({id: n.id, title: n.title || url, detail: url});
        }
      } else {
        seenUrls.add(url);
      }
    }
  }

  const hasAnyConflicts =
    tagsCount > 0 ||
    keywordsCount > 0 ||
    separatorsCount > 0 ||
    placeUrlsCount > 0 ||
    fileUrlsCount > 0 ||
    descriptionsCount > 0 ||
    charsetOrIconUriCount > 0 ||
    invalidOrEmptyUrlsCount > 0;

  return {
    target,
    totalBookmarks,
    totalFolders,
    totalSeparators,
    tags: {count: tagsCount, samples: tags},
    keywords: {count: keywordsCount, samples: keywords},
    separators: {count: separatorsCount, samples: separators},
    placeUrls: {count: placeUrlsCount, samples: placeUrls},
    fileUrls: {count: fileUrlsCount, samples: fileUrls},
    descriptions: {count: descriptionsCount, samples: descriptions},
    charsetOrIconUri: {count: charsetOrIconUriCount, samples: charsetOrIconUri},
    duplicateUrls: {count: duplicateUrlsCount, samples: duplicateUrls},
    invalidOrEmptyUrls: {count: invalidOrEmptyUrlsCount, samples: invalidOrEmptyUrls},
    hasAnyConflicts,
  };
}

function serializeNetscapeHtml(
  requestId: string,
  nodes: BookmarkNode[],
  icons: Record<string, string>,
  target: BrowserTarget,
  options: ExportConflictOptions
): {html: string; skippedElements: number} {
  const childrenMap = new Map<string, BookmarkNode[]>();
  for (const n of nodes) {
    const pid = n.parentId ?? ROOT_ID;
    let arr = childrenMap.get(pid);
    if (!arr) {
      arr = [];
      childrenMap.set(pid, arr);
    }
    arr.push(n);
  }
  childrenMap.forEach((arr) => arr.sort((a, b) => a.order - b.order));

  const chunks: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n',
    '<!-- This is an automatically generated file.\n',
    '     It will be read and overwritten.\n',
    '     DO NOT EDIT! -->\n',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n',
    '<meta http-equiv="Content-Security-Policy"\n',
    '      content="default-src \'self\'; script-src \'none\'; img-src data: *; object-src \'none\'"></meta>\n',
    '<TITLE>Bookmarks</TITLE>\n',
    `<H1>${target === 'firefox' ? 'Bookmarks Menu' : 'Bookmarks'}</H1>\n\n`,
    '<DL><p>\n',
  ];

  let processed = 0;
  const total = nodes.length || 1;
  let pendingSeparatorPrefix = '';
  const seenExportUrls = new Set<string>();
  let skippedElements = 0;

  const countSkippedDescendants = (parentId: string): number => {
    const stack = [...(childrenMap.get(parentId) || [])];
    const seen = new Set<string>();
    let count = 0;
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      count += 1;
      if (node.type === 'folder') {
        const childNodes = childrenMap.get(node.id);
        if (childNodes) stack.push(...childNodes);
      }
    }
    return count;
  };

  const visitedFolders = new Set<string>();

  const emitFolder = (parentId: string, depth: number) => {
    if (depth > MAX_FOLDER_DEPTH) {
      skippedElements += countSkippedDescendants(parentId);
      return;
    }
    if (visitedFolders.has(parentId)) return;
    visitedFolders.add(parentId);
    const indent = '    '.repeat(depth);
    const list = childrenMap.get(parentId);
    if (!list) return;

    for (const node of list) {
      processed++;
      if (processed % 2500 === 0) {
        workerSelf.postMessage({
          requestId,
          type: 'PROGRESS',
          percent: Math.min(98, Math.round((processed / total) * 95)),
          processed,
        } satisfies WorkerResponse);
      }

      if (node.type === 'separator') {
        if (target === 'firefox' || options.separatorsStrategy === 'keep-raw') {
          pendingSeparatorPrefix = `${indent}<HR>`;
        } else if (options.separatorsStrategy === 'convert-folder') {
          chunks.push(`${indent}<DT><H3>──────────</H3>\n${indent}<DL><p>\n${indent}</DL><p>\n`);
        }
        continue;
      }

      const prefix = pendingSeparatorPrefix ? `${pendingSeparatorPrefix}    ` : indent;
      pendingSeparatorPrefix = '';

      if (node.type === 'folder') {
        const attrs: string[] = [];
        if (node.addDate !== undefined) attrs.push(`ADD_DATE="${node.addDate}"`);
        if (node.lastModified !== undefined) attrs.push(`LAST_MODIFIED="${node.lastModified}"`);
        if (node.folderRole === 'toolbar') {
          attrs.push('PERSONAL_TOOLBAR_FOLDER="true"');
        }
        if (node.rawAttributes) {
          for (const [k, v] of Object.entries(node.rawAttributes)) {
            if (k === 'PERSONAL_TOOLBAR_FOLDER' && node.folderRole === 'toolbar') continue;
            attrs.push(`${k}="${escapeHtmlAttr(v)}"`);
          }
        }
        const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
        chunks.push(`${prefix}<DT><H3${attrStr}>${escapeHtmlText(node.title)}</H3>\n`);
        if (node.description && (target === 'firefox' || options.descriptionsStrategy === 'keep')) {
          chunks.push(`${indent}<DD>${escapeHtmlText(node.description)}\n`);
        }
        chunks.push(`${indent}<DL><p>\n`);
        emitFolder(node.id, depth + 1);
        chunks.push(`${indent}</DL><p>\n`);
        continue;
      }

      // Bookmark
      const url = (node.url || '').trim();
      if (!url && options.invalidUrlsStrategy === 'omit') {
        continue;
      }
      if (url.startsWith('place:') && target === 'chromium' && options.placeUrlsStrategy === 'omit') {
        continue;
      }
      if (url.startsWith('file://') && options.fileUrlsStrategy === 'omit') {
        continue;
      }
      if (url && options.duplicateUrlsStrategy === 'deduplicate') {
        if (seenExportUrls.has(url)) continue;
        seenExportUrls.add(url);
      }

      let displayTitle = node.title || '';
      const attrs: string[] = [`HREF="${escapeHtmlAttr(node.url || '')}"`];
      if (node.addDate !== undefined) attrs.push(`ADD_DATE="${node.addDate}"`);
      if (node.lastModified !== undefined) attrs.push(`LAST_MODIFIED="${node.lastModified}"`);
      if (node.charset && (target === 'firefox' || options.metaStrategy === 'keep-raw')) {
        attrs.push(`LAST_CHARSET="${escapeHtmlAttr(node.charset)}"`);
      }
      if (node.iconUri && (target === 'firefox' || options.metaStrategy === 'keep-raw')) {
        attrs.push(`ICON_URI="${escapeHtmlAttr(node.iconUri)}"`);
      }
      if (node.iconHash && icons[node.iconHash]) {
        attrs.push(`ICON="${escapeHtmlAttr(icons[node.iconHash])}"`);
      }
      if (node.extraIcons && target === 'firefox') {
        for (const extra of node.extraIcons) {
          attrs.push(`ICON="${escapeHtmlAttr(extra)}"`);
        }
      }
      if (node.tags && node.tags.length > 0) {
        if (target === 'firefox' || options.tagsStrategy === 'keep-raw') {
          attrs.push(`TAGS="${escapeHtmlAttr(node.tags.join(','))}"`);
        } else if (options.tagsStrategy === 'append-to-title') {
          displayTitle = `${displayTitle} [${node.tags.join(', ')}]`.trim();
        }
      }
      if (node.keyword) {
        if (target === 'firefox' || options.keywordsStrategy === 'keep-raw') {
          attrs.push(`SHORTCUTURL="${escapeHtmlAttr(node.keyword)}"`);
        } else if (options.keywordsStrategy === 'append-to-title') {
          displayTitle = `${displayTitle} (kw: ${node.keyword})`.trim();
        }
      }
      if (node.rawAttributes) {
        for (const [k, v] of Object.entries(node.rawAttributes)) {
          attrs.push(`${k}="${escapeHtmlAttr(v)}"`);
        }
      }

      chunks.push(`${prefix}<DT><A ${attrs.join(' ')}>${escapeHtmlText(displayTitle)}</A>\n`);
      if (node.description && (target === 'firefox' || options.descriptionsStrategy === 'keep')) {
        chunks.push(`${indent}<DD>${escapeHtmlText(node.description)}\n`);
      }
    }

    if (pendingSeparatorPrefix) {
      chunks.push(`${pendingSeparatorPrefix}\n`);
      pendingSeparatorPrefix = '';
    }
  };

  emitFolder(ROOT_ID, 1);
  chunks.push('</DL><p>\n');
  return {html: chunks.join(''), skippedElements};
}

workerSelf.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    if (req.action === 'PARSE_FILE') {
      const rawText = req.file ? await req.file.text() : req.text || '';
      const trimmed = rawText.trimStart();
      if (trimmed.startsWith('{')) {
        const obj = JSON.parse(rawText) as Partial<BackupArchive> & {roots?: unknown};
        if (obj.format === 'markvault-backup' && Array.isArray(obj.nodes)) {
          if (obj.version !== 1) {
            throw new Error(`Unsupported backup version: ${String(obj.version)}.`);
          }
          const safeNodes = sanitizeBackupNodes(obj.nodes);
          const safeIcons = sanitizeBackupIcons(obj.icons);
          const safeSettings = obj.settings ? sanitizeSettings(obj.settings) : undefined;
          let bookmarksCount = 0;
          let foldersCount = 0;
          let separatorsCount = 0;
          for (const n of safeNodes) {
            if (n.type === 'bookmark') bookmarksCount++;
            else if (n.type === 'folder') foldersCount++;
            else if (n.type === 'separator') separatorsCount++;
          }
          workerSelf.postMessage({
            requestId: req.requestId,
            type: 'PARSE_RESULT',
            nodes: safeNodes,
            icons: safeIcons,
            restoredSettings: safeSettings as Record<string, unknown> | undefined,
            report: {
              sourceType: 'backup-json',
              totalNodes: safeNodes.length,
              bookmarksCount,
              foldersCount,
              separatorsCount,
              iconsDeduplicated: safeIcons.length,
              warnings: [],
              durationMs: 1,
            },
          } satisfies WorkerResponse);
          return;
        }
        if (obj.roots) {
          const res = parseChromiumJson(rawText);
          workerSelf.postMessage({
            requestId: req.requestId,
            type: 'PARSE_RESULT',
            ...res,
          } satisfies WorkerResponse);
          return;
        }
      }
      const res = parseNetscapeHtml(req.requestId, rawText);
      workerSelf.postMessage({
        requestId: req.requestId,
        type: 'PARSE_RESULT',
        ...res,
      } satisfies WorkerResponse);
      return;
    }

    if (req.action === 'ANALYZE_EXPORT') {
      const report = analyzeExport(req.nodes, req.target);
      workerSelf.postMessage({
        requestId: req.requestId,
        type: 'ANALYZE_RESULT',
        report,
      } satisfies WorkerResponse);
      return;
    }

    if (req.action === 'SERIALIZE_EXPORT') {
      const result = serializeNetscapeHtml(
        req.requestId,
        req.nodes,
        req.icons,
        req.target,
        req.options
      );
      workerSelf.postMessage({
        requestId: req.requestId,
        type: 'EXPORT_RESULT',
        html: result.html,
        skippedElements: result.skippedElements,
      } satisfies WorkerResponse);
      return;
    }

    if (req.action === 'BUILD_BACKUP') {
      const archive: BackupArchive = {
        format: 'markvault-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: req.settings,
        nodes: req.nodes,
        icons: req.icons,
      };
      workerSelf.postMessage({
        requestId: req.requestId,
        type: 'BACKUP_RESULT',
        json: JSON.stringify(archive),
      } satisfies WorkerResponse);
      return;
    }
  } catch (err) {
    workerSelf.postMessage({
      requestId: req.requestId,
      type: 'ERROR',
      message: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
