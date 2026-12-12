import {
  ROOT_ID,
  type BookmarkNode,
  type InsertionPosition,
  type SortDirection,
  type SortField,
} from '../types/bookmarks';

export interface TagSummary {
  key: string;
  name: string;
  count: number;
}

export interface TreeIndex {
  nodeMap: Map<string, BookmarkNode>;
  childrenMap: Map<string, string[]>;
  folderChildrenMap: Map<string, string[]>;
  subtreeBookmarkCount: Map<string, number>;
  tagSummaries: TagSummary[];
  totalBookmarks: number;
  totalFolders: number;
  totalSeparators: number;
}

export function createNodeId(): string {
  return `bm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function hashIconDataUri(str: string): string {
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

export function buildTreeIndex(nodes: BookmarkNode[]): TreeIndex {
  const nodeMap = new Map<string, BookmarkNode>();
  const childrenMap = new Map<string, string[]>();
  const folderChildrenMap = new Map<string, string[]>();
  const subtreeBookmarkCount = new Map<string, number>();

  let totalBookmarks = 0;
  let totalFolders = 0;
  let totalSeparators = 0;
  const tagMap = new Map<string, {count: number; variants: Map<string, number>}>();

  for (const n of nodes) {
    nodeMap.set(n.id, n);
    if (n.type === 'bookmark') totalBookmarks++;
    else if (n.type === 'folder') totalFolders++;
    else totalSeparators++;

    if (n.tags && n.tags.length > 0) {
      const seenKeysForNode = new Set<string>();
      for (const rawTag of n.tags) {
        const clean = rawTag.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seenKeysForNode.has(key)) continue;
        seenKeysForNode.add(key);

        let entry = tagMap.get(key);
        if (!entry) {
          entry = {count: 0, variants: new Map()};
          tagMap.set(key, entry);
        }
        entry.count++;
        entry.variants.set(clean, (entry.variants.get(clean) ?? 0) + 1);
      }
    }
  }

  const tagSummaries: TagSummary[] = [];
  tagMap.forEach((entry, key) => {
    let bestName = key;
    let bestHits = -1;
    entry.variants.forEach((hits, variant) => {
      if (hits > bestHits) {
        bestHits = hits;
        bestName = variant;
      }
    });
    tagSummaries.push({key, name: bestName, count: entry.count});
  });
  tagSummaries.sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'}));

  for (const n of nodes) {
    const pid = n.parentId && nodeMap.has(n.parentId) ? n.parentId : ROOT_ID;
    let list = childrenMap.get(pid);
    if (!list) {
      list = [];
      childrenMap.set(pid, list);
    }
    list.push(n.id);

    if (n.type === 'folder') {
      let fList = folderChildrenMap.get(pid);
      if (!fList) {
        fList = [];
        folderChildrenMap.set(pid, fList);
      }
      fList.push(n.id);
    }
  }

  childrenMap.forEach((ids) => {
    ids.sort((a, b) => (nodeMap.get(a)?.order ?? 0) - (nodeMap.get(b)?.order ?? 0));
  });
  folderChildrenMap.forEach((ids) => {
    ids.sort((a, b) => (nodeMap.get(a)?.order ?? 0) - (nodeMap.get(b)?.order ?? 0));
  });

  // Iterative post-order count of bookmarks per folder (safe for deep trees)
  const visited = new Set<string>();
  const calcSubtree = (rootId: string) => {
    const stack: Array<{id: string; expanded: boolean}> = [{id: rootId, expanded: false}];
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (!top.expanded) {
        top.expanded = true;
        const fKids = folderChildrenMap.get(top.id);
        if (fKids) {
          for (let i = fKids.length - 1; i >= 0; i--) {
            if (!visited.has(fKids[i])) {
              visited.add(fKids[i]);
              stack.push({id: fKids[i], expanded: false});
            }
          }
        }
      } else {
        stack.pop();
        let count = 0;
        const kids = childrenMap.get(top.id) || [];
        for (const cid of kids) {
          const child = nodeMap.get(cid);
          if (!child) continue;
          if (child.type === 'bookmark') count += 1;
          else if (child.type === 'folder') count += subtreeBookmarkCount.get(cid) ?? 0;
        }
        subtreeBookmarkCount.set(top.id, count);
      }
    }
  };

  calcSubtree(ROOT_ID);

  return {
    nodeMap,
    childrenMap,
    folderChildrenMap,
    subtreeBookmarkCount,
    tagSummaries,
    totalBookmarks,
    totalFolders,
    totalSeparators,
  };
}

export interface FlattenedTreeFolder {
  id: string;
  depth: number;
  title: string;
  hasChildren: boolean;
  isExpanded: boolean;
  bookmarkCount: number;
  folderRole?: string;
}

export function flattenFolderTree(
  index: TreeIndex,
  expandedFolders: Set<string>,
  filterQuery?: string
): FlattenedTreeFolder[] {
  const result: FlattenedTreeFolder[] = [];
  const q = filterQuery?.trim().toLowerCase() ?? '';

  if (q) {
    // Flat filtered list of matching folders with depth 0
    index.nodeMap.forEach((node) => {
      if (node.type === 'folder' && node.title.toLowerCase().includes(q)) {
        result.push({
          id: node.id,
          depth: 0,
          title: node.title,
          hasChildren: (index.folderChildrenMap.get(node.id)?.length ?? 0) > 0,
          isExpanded: false,
          bookmarkCount: index.subtreeBookmarkCount.get(node.id) ?? 0,
          folderRole: node.folderRole,
        });
      }
    });
    return result;
  }

  const stack: Array<{id: string; depth: number}> = [];
  const topFolders = index.folderChildrenMap.get(ROOT_ID) || [];
  for (let i = topFolders.length - 1; i >= 0; i--) {
    stack.push({id: topFolders[i], depth: 0});
  }

  while (stack.length > 0) {
    const {id, depth} = stack.pop()!;
    const node = index.nodeMap.get(id);
    if (!node) continue;
    const subFolders = index.folderChildrenMap.get(id) || [];
    const isExpanded = expandedFolders.has(id);
    result.push({
      id,
      depth,
      title: node.title,
      hasChildren: subFolders.length > 0,
      isExpanded,
      bookmarkCount: index.subtreeBookmarkCount.get(id) ?? 0,
      folderRole: node.folderRole,
    });
    if (isExpanded && subFolders.length > 0) {
      for (let i = subFolders.length - 1; i >= 0; i--) {
        stack.push({id: subFolders[i], depth: depth + 1});
      }
    }
  }

  return result;
}

export function getBreadcrumbs(index: TreeIndex, folderId: string): Array<{id: string; title: string}> {
  if (folderId === ROOT_ID) return [];
  const crumbs: Array<{id: string; title: string}> = [];
  const seen = new Set<string>();
  let cur: string | null = folderId;
  while (cur && cur !== ROOT_ID && !seen.has(cur)) {
    seen.add(cur);
    const node = index.nodeMap.get(cur);
    if (!node) break;
    crumbs.push({id: node.id, title: node.title});
    cur = node.parentId ?? ROOT_ID;
  }
  return crumbs.reverse();
}

export function getFolderPathString(index: TreeIndex, parentId: string | null, rootLabel: string): string {
  if (!parentId || parentId === ROOT_ID) return rootLabel;
  const crumbs = getBreadcrumbs(index, parentId);
  if (crumbs.length === 0) return rootLabel;
  return crumbs.map((c) => c.title).join(' / ');
}

export function collectSubtreeIds(index: TreeIndex, rootIds: string[]): string[] {
  const collected: string[] = [];
  const seen = new Set<string>();
  const stack = [...rootIds];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    collected.push(id);
    const kids = index.childrenMap.get(id);
    if (kids) {
      for (const k of kids) stack.push(k);
    }
  }
  return collected;
}

export function isDescendantOrSelf(index: TreeIndex, candidateFolderId: string, ancestorId: string): boolean {
  if (candidateFolderId === ancestorId) return true;
  let cur: string | null = candidateFolderId;
  const guard = new Set<string>();
  while (cur && cur !== ROOT_ID && !guard.has(cur)) {
    guard.add(cur);
    const node = index.nodeMap.get(cur);
    if (!node) break;
    if (node.parentId === ancestorId) return true;
    cur = node.parentId;
  }
  return false;
}

/**
 * Inserts new nodes at a specific position (supporting inserting directly BELOW a selected item!)
 * and returns only the updated/inserted nodes that need to be persisted to IndexedDB.
 */
export function computeInsertionUpdates(
  index: TreeIndex,
  newNodes: BookmarkNode[],
  currentFolderId: string,
  selectedAnchorId: string | null,
  position: InsertionPosition
): BookmarkNode[] {
  let targetParentId = currentFolderId;
  let insertAfterOrderIndex = -1; // -1 = start, Infinity = end

  const anchor = selectedAnchorId ? index.nodeMap.get(selectedAnchorId) : undefined;

  if (position === 'inside-selected-folder' && anchor && anchor.type === 'folder') {
    targetParentId = anchor.id;
    insertAfterOrderIndex = Number.MAX_SAFE_INTEGER;
  } else if (position === 'above-selected' && anchor) {
    targetParentId = anchor.parentId && index.nodeMap.has(anchor.parentId) ? anchor.parentId : ROOT_ID;
    const siblingIds = (index.childrenMap.get(targetParentId) || []).filter(
      (id) => !newNodes.some((nn) => nn.id === id)
    );
    const anchorIdx = siblingIds.indexOf(anchor.id);
    insertAfterOrderIndex = anchorIdx > 0 ? anchorIdx - 1 : -1;
  } else if (position === 'below-selected' && anchor) {
    targetParentId = anchor.parentId && index.nodeMap.has(anchor.parentId) ? anchor.parentId : ROOT_ID;
    const siblingIds = (index.childrenMap.get(targetParentId) || []).filter(
      (id) => !newNodes.some((nn) => nn.id === id)
    );
    const anchorIdx = siblingIds.indexOf(anchor.id);
    insertAfterOrderIndex = anchorIdx >= 0 ? anchorIdx : siblingIds.length - 1;
  } else if (position === 'folder-start') {
    targetParentId = currentFolderId;
    insertAfterOrderIndex = -1;
  } else {
    targetParentId = currentFolderId;
    insertAfterOrderIndex = Number.MAX_SAFE_INTEGER;
  }

  const existingIds = (index.childrenMap.get(targetParentId) || []).filter(
    (id) => !newNodes.some((nn) => nn.id === id)
  );
  const insertAt =
    insertAfterOrderIndex === -1
      ? 0
      : insertAfterOrderIndex >= existingIds.length
      ? existingIds.length
      : insertAfterOrderIndex + 1;

  const updatedSiblings: BookmarkNode[] = [];
  const preparedNew = newNodes.map((n) => ({...n, parentId: targetParentId}));

  const combined: BookmarkNode[] = [];
  for (let i = 0; i < existingIds.length; i++) {
    if (i === insertAt) combined.push(...preparedNew);
    const n = index.nodeMap.get(existingIds[i]);
    if (n) combined.push(n);
  }
  if (insertAt >= existingIds.length) {
    combined.push(...preparedNew);
  }

  for (let i = 0; i < combined.length; i++) {
    const item = combined[i];
    const isNew = preparedNew.some((nn) => nn.id === item.id);
    if (isNew || item.order !== i) {
      updatedSiblings.push({...item, parentId: targetParentId, order: i});
    }
  }

  return updatedSiblings;
}

export function cloneSubtreesForPaste(
  index: TreeIndex,
  sourceIds: string[]
): {topLevelClones: BookmarkNode[]; nestedClones: BookmarkNode[]} {
  // Filter out descendants if their ancestor is also in sourceIds
  const sourceSet = new Set(sourceIds);
  const topIds = sourceIds.filter((id) => {
    let cur = index.nodeMap.get(id)?.parentId ?? null;
    while (cur && cur !== ROOT_ID) {
      if (sourceSet.has(cur)) return false;
      cur = index.nodeMap.get(cur)?.parentId ?? null;
    }
    return true;
  });

  const topLevelClones: BookmarkNode[] = [];
  const nestedClones: BookmarkNode[] = [];
  const nowSec = Math.floor(Date.now() / 1000);

  const cloneRecursive = (srcId: string, newParentId: string, order: number, isTop: boolean) => {
    const src = index.nodeMap.get(srcId);
    if (!src) return;
    const newId = createNodeId();
    const cloned: BookmarkNode = {
      ...src,
      id: newId,
      parentId: newParentId,
      order,
      addDate: src.addDate ?? nowSec,
      lastModified: nowSec,
      tags: src.tags ? [...src.tags] : undefined,
      rawAttributes: src.rawAttributes ? {...src.rawAttributes} : undefined,
      extraIcons: src.extraIcons ? [...src.extraIcons] : undefined,
    };
    if (isTop) topLevelClones.push(cloned);
    else nestedClones.push(cloned);

    if (src.type === 'folder') {
      const kids = index.childrenMap.get(src.id) || [];
      for (let i = 0; i < kids.length; i++) {
        cloneRecursive(kids[i], newId, i, false);
      }
    }
  };

  for (let i = 0; i < topIds.length; i++) {
    cloneRecursive(topIds[i], ROOT_ID, i, true);
  }

  return {topLevelClones, nestedClones};
}

export function sortNodesList(
  nodes: BookmarkNode[],
  sortField: SortField,
  sortDirection: SortDirection
): BookmarkNode[] {
  if (sortField === 'order') {
    return sortDirection === 'asc'
      ? [...nodes].sort((a, b) => a.order - b.order)
      : [...nodes].sort((a, b) => b.order - a.order);
  }

  const dir = sortDirection === 'asc' ? 1 : -1;
  return [...nodes].sort((a, b) => {
    // Keep folders grouped first when sorting by metadata unless comparing same type
    if (a.type === 'folder' && b.type !== 'folder') return -1;
    if (b.type === 'folder' && a.type !== 'folder') return 1;

    switch (sortField) {
      case 'title':
        return a.title.localeCompare(b.title) * dir;
      case 'url':
        return (a.url || '').localeCompare(b.url || '') * dir;
      case 'addDate':
        return ((a.addDate ?? 0) - (b.addDate ?? 0)) * dir;
      case 'lastModified':
        return ((a.lastModified ?? 0) - (b.lastModified ?? 0)) * dir;
      case 'tags':
        return (a.tags?.join(',') || '').localeCompare(b.tags?.join(',') || '') * dir;
      case 'keyword':
        return (a.keyword || '').localeCompare(b.keyword || '') * dir;
      case 'charset':
        return (a.charset || '').localeCompare(b.charset || '') * dir;
      default:
        return (a.order - b.order) * dir;
    }
  });
}

export function searchNodes(
  allNodes: BookmarkNode[],
  index: TreeIndex,
  query: string,
  scopeFolderId: string | null
): BookmarkNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  let scopeIds: Set<string> | null = null;
  if (scopeFolderId && scopeFolderId !== ROOT_ID) {
    scopeIds = new Set(collectSubtreeIds(index, [scopeFolderId]));
    scopeIds.delete(scopeFolderId);
  }

  const terms = q.split(/\s+/).filter(Boolean);
  const matches: BookmarkNode[] = [];

  for (const node of allNodes) {
    if (node.type === 'separator') continue;
    if (scopeIds && !scopeIds.has(node.id)) continue;

    const titleLow = node.title.toLowerCase();
    const urlLow = node.url ? node.url.toLowerCase() : '';
    const kwLow = node.keyword ? node.keyword.toLowerCase() : '';
    const tagsLow = node.tags ? node.tags.join(' ').toLowerCase() : '';
    const descLow = node.description ? node.description.toLowerCase() : '';

    let ok = true;
    for (const term of terms) {
      if (
        !titleLow.includes(term) &&
        !urlLow.includes(term) &&
        !kwLow.includes(term) &&
        !tagsLow.includes(term) &&
        !descLow.includes(term)
      ) {
        ok = false;
        break;
      }
    }
    if (ok) matches.push(node);
  }
  return matches;
}

export function normalizeUrlForDuplicateCheck(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'http:' || protocol === 'https:') {
      const host = parsed.hostname.toLowerCase();
      const isDefaultPort =
        (protocol === 'http:' && parsed.port === '80') ||
        (protocol === 'https:' && parsed.port === '443');
      const port = parsed.port && !isDefaultPort ? `:${parsed.port}` : '';
      const path = parsed.pathname.replace(/\/+$/, '');
      return `${protocol}//${host}${port}${path}${parsed.search}${parsed.hash}`;
    }
    return trimmed;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

export function findDuplicateBookmarksByUrl(
  nodes: BookmarkNode[],
  rawUrl?: string,
  excludeNodeId?: string
): BookmarkNode[] {
  const target = normalizeUrlForDuplicateCheck(rawUrl);
  if (!target || target === 'http:' || target === 'https:') return [];

  const matches: BookmarkNode[] = [];
  for (const node of nodes) {
    if (node.type !== 'bookmark' || !node.url) continue;
    if (excludeNodeId && node.id === excludeNodeId) continue;
    if (normalizeUrlForDuplicateCheck(node.url) === target) {
      matches.push(node);
    }
  }
  return matches;
}

