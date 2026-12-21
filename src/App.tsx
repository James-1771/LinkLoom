import React, {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {Capacitor, registerPlugin, type PluginListenerHandle} from '@capacitor/core';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  CheckSquare,
  ChevronRight,
  ClipboardPaste,
  Copy,
  FileUp,
  Folder,
  FolderInput,
  FolderTree,
  GripHorizontal,
  Home,
  Languages,
  Menu,
  Minus,
  Moon,
  Pencil,
  Plus,
  Scissors,
  Search,
  Settings,
  Sun,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {AddEditModal} from './components/AddEditModal';
import {BatchEditModal} from './components/BatchEditModal';
import {BookmarkListTable} from './components/BookmarkListTable';
import {BrowserChooserModal} from './components/BrowserChooserModal';
import {clearIconMemoryCache, FaviconBadge} from './components/FaviconBadge';
import {FolderPickerModal} from './components/FolderPickerModal';
import {FolderTreePane} from './components/FolderTreePane';
import {ImportExportBackupModal, type IEBTab} from './components/ImportExportBackupModal';
import {InspectorSheet} from './components/InspectorSheet';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsModal} from './components/SettingsModal';
import {TagEditModal} from './components/TagEditModal';
import {
  clearAllBookmarkData,
  deleteNodesBatch,
  appendBookmarkData,
  getAllIcons,
  getAllNodes,
  loadSettings,
  putNodesBatch,
  replaceAllBookmarkData,
  requestPersistentStorage,
  saveSettings,
} from './db/indexedDb';
import {
  DEFAULT_COLUMN_WIDTHS,
  DEFAULT_VISIBLE_COLUMNS,
  ROOT_ID,
  type AppSettings,
  type BookmarkNode,
  type BookmarkNodeType,
  type BrowserTarget,
  type ColumnId,
  type ExportConflictOptions,
  type ExportConflictReport,
  type ImportReport,
  type InsertionPosition,
  type SortField,
} from './types/bookmarks';
import {
  parseSharedBookmarkPayload,
  sanitizeSettings,
  triggerFileDownload,
} from './utils/browserLaunch';
import {detectDefaultLanguage, formatT} from './utils/i18n';
import {
  buildTreeIndex,
  cloneSubtreesForPaste,
  collectSubtreeIds,
  computeInsertionUpdates,
  createNodeId,
  findDuplicateBookmarksByUrl,
  getBreadcrumbs,
  getFolderPathString,
  isDescendantOrSelf,
  searchNodes,
  sortNodesList,
  type TagSummary,
} from './utils/treeIndex';
import {runWorkerTask} from './utils/workerClient';
import type {WorkerResponse} from './workers/bookmarkWorker';

function detectInitialTheme(): 'light' | 'dark' {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

const INITIAL_SETTINGS: AppSettings = {
  theme: detectInitialTheme(),
  language: detectDefaultLanguage(),
  uiScale: 1,
  visibleColumns: DEFAULT_VISIBLE_COLUMNS,
  columnWidths: DEFAULT_COLUMN_WIDTHS,
  treeWidth: 225,
  sortField: 'order',
  sortDirection: 'asc',
};

const EMPTY_IDS: string[] = [];

interface LinkLoomSharePluginApi {
  consumePendingShare(): Promise<{hasShare: boolean; text?: string; title?: string}>;
  addListener(
    eventName: 'shareReceived',
    listenerFunc: (data: {text?: string; title?: string}) => void
  ): Promise<PluginListenerHandle>;
}

const LinkLoomShare = registerPlugin<LinkLoomSharePluginApi>('LinkLoomShare');

interface LinkLoomNavPluginApi {
  setBackEnabled(options: {enabled: boolean}): Promise<void>;
  addListener(eventName: 'backPressed', listenerFunc: () => void): Promise<PluginListenerHandle>;
}

const LinkLoomNav = registerPlugin<LinkLoomNavPluginApi>('LinkLoomNav');

export default function App() {
  const [nodes, setNodes] = useState<BookmarkNode[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Navigation & View State
  const [currentFolderId, setCurrentFolderId] = useState<string>(ROOT_ID);
  const [selectedTag, setSelectedTag] = useState<{key: string; name: string} | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [isMobileTreeOpen, setIsMobileTreeOpen] = useState(false);
  const [isTabletTreeVisible, setIsTabletTreeVisible] = useState(true);
  const listScrollElRef = useRef<HTMLDivElement | null>(null);
  const folderScrollMapRef = useRef<Map<string, number>>(new Map());
  const searchSavedScrollRef = useRef<{folderId: string; scrollTop: number} | null>(null);
  const pendingRestoreScrollRef = useRef<number | null>(null);

  // Search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAllVault, setSearchAllVault] = useState(true);
  const deferredSearch = useDeferredValue(searchQuery);

  // Selection & Clipboard
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const lastToggledIndexRef = useRef<number | null>(null);
  const [clipboard, setClipboard] = useState<{mode: 'copy' | 'cut'; ids: string[]} | null>(null);

  // Modals & Sheets
  const [inspectorNode, setInspectorNode] = useState<BookmarkNode | null>(null);
  const [browserNode, setBrowserNode] = useState<BookmarkNode | null>(null);
  const [editingTag, setEditingTag] = useState<TagSummary | null>(null);
  const [addEditState, setAddEditState] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    initialType: BookmarkNodeType;
    editingNode: BookmarkNode | null;
    overrideAnchor: BookmarkNode | null;
    prefill?: {title: string; url: string} | null;
    defaultPosition?: InsertionPosition;
    targetFolderId?: string | null;
  }>({
    open: false,
    mode: 'add',
    initialType: 'bookmark',
    editingNode: null,
    overrideAnchor: null,
    prefill: null,
    defaultPosition: 'below-selected',
    targetFolderId: null,
  });
  const [folderPickerState, setFolderPickerState] = useState<{
    open: boolean;
    action: 'move' | 'paste';
    targetIds: string[];
  }>({open: false, action: 'move', targetIds: []});
  const [pendingShare, setPendingShare] = useState<{title: string; url: string} | null>(null);
  const [activeShare, setActiveShare] = useState<{title: string; url: string} | null>(null);
  const [iebModal, setIebModal] = useState<{open: boolean; tab: IEBTab}>({
    open: false,
    tab: 'import',
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    ids: string[];
    singleTitle?: string;
  } | null>(null);

  // Worker Progress & Reports
  const [isBusy, setIsBusy] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressProcessed, setProgressProcessed] = useState(0);
  const [lastImportReport, setLastImportReport] = useState<ImportReport | null>(null);
  const [conflictReport, setConflictReport] = useState<ExportConflictReport | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Pointer Drag-and-Drop State
  const [dragState, setDragState] = useState<{
    active: boolean;
    originId: string;
    draggedIds: string[];
    draggedType: BookmarkNodeType;
    draggedIconHash?: string;
    draggedSpecialPlace?: boolean;
    label: string;
    x: number;
    y: number;
    hoverFolderId: string | null;
    hoverRowId: string | null;
    hoverEdge: 'before' | 'after' | null;
  } | null>(null);
  const pointerPosRef = useRef<{x: number; y: number}>({x: 0, y: 0});
  const latestDragRef = useRef(dragState);
  const dragSessionCleanupRef = useRef<(() => void) | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  // Load DB + Settings on boot
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [nodesResult, settingsResult] = await Promise.allSettled([getAllNodes(), loadSettings()]);
        if (!alive) return;
        if (nodesResult.status === 'rejected') throw nodesResult.reason;

        setNodes(nodesResult.value);
        if (settingsResult.status === 'fulfilled' && settingsResult.value) {
          const clean = sanitizeSettings(settingsResult.value);
          setSettings((prev) => ({
            ...prev,
            ...clean,
            columnWidths: {...DEFAULT_COLUMN_WIDTHS, ...(clean.columnWidths || {})},
          }));
        } else if (settingsResult.status === 'rejected') {
          showToast(
            lang === 'ru'
              ? 'Не удалось загрузить настройки. Используются значения по умолчанию.'
              : 'Could not load settings. Default preferences are being used.'
          );
        }
        setLoadError(null);
        void requestPersistentStorage();
      } catch (err) {
        if (alive) setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (alive) setIsLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [showToast]);

  // Apply Theme, SystemBars icon contrast & UI Scale to root element
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    root.style.setProperty('--ui-scale', String(settings.uiScale));
    document.documentElement.lang = settings.language;

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = settings.theme === 'dark' ? '#1d1c1a' : '#fffdf8';
    }

    const cap = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            SystemBars?: {setStyle?: (opts: {style: 'DARK' | 'LIGHT'}) => Promise<void>};
          };
        };
      }
    ).Capacitor;
    void cap?.Plugins?.SystemBars?.setStyle?.({
      style: settings.theme === 'dark' ? 'DARK' : 'LIGHT',
    });
  }, [settings.theme, settings.uiScale, settings.language]);

  // Receive shared page URL & title from Android Share Intent or PWA Share Target
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('url') || params.has('text') || params.has('title')) {
      const parsed = parseSharedBookmarkPayload({
        url: params.get('url') || undefined,
        text: params.get('text') || undefined,
        title: params.get('title') || undefined,
      });
      if (parsed) {
        setPendingShare(parsed);
      }
      params.delete('url');
      params.delete('text');
      params.delete('title');
      const cleanQuery = params.toString();
      const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }

    if (!Capacitor.isNativePlatform()) return;

    let listenerHandle: PluginListenerHandle | undefined;
    let alive = true;

    const checkNativeShare = async () => {
      try {
        const res = await LinkLoomShare.consumePendingShare();
        if (!alive || !res.hasShare) return;
        const parsed = parseSharedBookmarkPayload({text: res.text, title: res.title});
        if (parsed) setPendingShare(parsed);
      } catch {
        // Ignore if plugin unavailable
      }
    };

    void checkNativeShare();
    void LinkLoomShare.addListener('shareReceived', (data) => {
      const parsed = parseSharedBookmarkPayload({text: data.text, title: data.title});
      if (parsed) {
        setPendingShare(parsed);
        void LinkLoomShare.consumePendingShare().catch(() => undefined);
      }
    }).then((handle) => {
      if (alive) listenerHandle = handle;
      else void handle.remove();
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkNativeShare();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (listenerHandle) void listenerHandle.remove();
    };
  }, []);

  // Once vault is loaded and a shared page is pending, open the main Folder Tree highlighted
  useEffect(() => {
    if (!isLoaded || !pendingShare) return;
    setTopMenuOpen(false);
    setInspectorNode(null);
    setBrowserNode(null);
    setSettingsOpen(false);
    setBatchModalOpen(false);
    setConfirmDeleteTarget(null);
    setFolderPickerState((s) => (s.open ? {...s, open: false} : s));
    setIebModal((s) => (s.open ? {...s, open: false} : s));
    setAddEditState((s) => (s.open ? {...s, open: false, prefill: null, targetFolderId: null} : s));
    setActiveShare(pendingShare);
    setIsMobileTreeOpen(true);
    setIsTabletTreeVisible(true);
    setPendingShare(null);
  }, [isLoaded, pendingShare]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = {...prev, ...patch};
      void saveSettings(next);
      return next;
    });
  }, []);

  // Build Tree Index (O(N))
  const index = useMemo(() => buildTreeIndex(nodes), [nodes]);

  const existingTagKeys = useMemo(
    () => new Set(index.tagSummaries.map((t) => t.key)),
    [index.tagSummaries]
  );

  const breadcrumbs = useMemo(
    () => (selectedTag ? [] : getBreadcrumbs(index, currentFolderId)),
    [index, currentFolderId, selectedTag]
  );

  // Compute displayed items (search results, selected tag view, or sorted current folder children)
  const displayedItems = useMemo(() => {
    const q = deferredSearch.trim();
    if (q) {
      if (!searchAllVault && selectedTag) {
        const tagNodes = nodes.filter(
          (n) =>
            n.type !== 'separator' &&
            !!n.tags?.some((t) => t.trim().toLowerCase() === selectedTag.key)
        );
        const matched = searchNodes(tagNodes, index, q, null);
        return sortNodesList(
          matched,
          settings.sortField === 'order' ? 'title' : settings.sortField,
          settings.sortDirection
        );
      }
      const matched = searchNodes(nodes, index, q, searchAllVault ? null : currentFolderId);
      return sortNodesList(
        matched,
        settings.sortField === 'order' ? 'title' : settings.sortField,
        settings.sortDirection
      );
    }
    if (selectedTag) {
      const tagged = nodes.filter(
        (n) =>
          n.type !== 'separator' &&
          !!n.tags?.some((t) => t.trim().toLowerCase() === selectedTag.key)
      );
      return sortNodesList(
        tagged,
        settings.sortField === 'order' ? 'title' : settings.sortField,
        settings.sortDirection
      );
    }
    const childIds = index.childrenMap.get(currentFolderId) || [];
    const childNodes: BookmarkNode[] = [];
    for (const id of childIds) {
      const n = index.nodeMap.get(id);
      if (n) childNodes.push(n);
    }
    return sortNodesList(childNodes, settings.sortField, settings.sortDirection);
  }, [
    nodes,
    index,
    deferredSearch,
    searchAllVault,
    currentFolderId,
    selectedTag,
    settings.sortField,
    settings.sortDirection,
  ]);

  const anchorNode = useMemo(
    () => (anchorId ? index.nodeMap.get(anchorId) ?? null : null),
    [anchorId, index]
  );

  const lang = settings.language;

  const shareDuplicates = useMemo(() => {
    if (!activeShare?.url) return [];
    return findDuplicateBookmarksByUrl(nodes, activeShare.url);
  }, [activeShare?.url, nodes]);

  const shareDuplicateFolderText = useMemo(() => {
    if (shareDuplicates.length === 0) return '';
    const rootLabel = formatT(lang, 'allBookmarks');
    const uniquePaths: string[] = [];
    const seen = new Set<string>();
    for (const dup of shareDuplicates) {
      const path = getFolderPathString(index, dup.parentId, rootLabel);
      if (!seen.has(path)) {
        seen.add(path);
        uniquePaths.push(path);
        if (uniquePaths.length >= 2) break;
      }
    }
    return formatT(lang, 'shareDuplicateInFolder', {folder: uniquePaths.join(', ')});
  }, [shareDuplicates, index, lang]);

  // Apply batch node updates to React state + IndexedDB
  const applyNodeChanges = useCallback(
    async (upserts: BookmarkNode[], deleteIds: string[] = []) => {
      if (upserts.length === 0 && deleteIds.length === 0) return;
      const upsertMap = new Map(upserts.map((n) => [n.id, n]));
      const deleteSet = new Set(deleteIds);

      setNodes((prev) => {
        const next: BookmarkNode[] = [];
        for (const n of prev) {
          if (deleteSet.has(n.id)) continue;
          const updated = upsertMap.get(n.id);
          if (updated) {
            next.push(updated);
            upsertMap.delete(n.id);
          } else {
            next.push(n);
          }
        }
        upsertMap.forEach((n) => next.push(n));
        return next;
      });

      await Promise.all([
        upserts.length > 0 ? putNodesBatch(upserts) : Promise.resolve(),
        deleteIds.length > 0 ? deleteNodesBatch(deleteIds) : Promise.resolve(),
      ]);
    },
    []
  );

  const handleSearchQueryChange = useCallback(
    (nextQuery: string) => {
      const wasEmpty = !searchQuery.trim();
      const willBeEmpty = !nextQuery.trim();
      if (wasEmpty && !willBeEmpty) {
        searchSavedScrollRef.current = {
          folderId: currentFolderId,
          scrollTop: listScrollElRef.current?.scrollTop ?? 0,
        };
        pendingRestoreScrollRef.current = 0;
      } else if (!wasEmpty && willBeEmpty) {
        if (searchSavedScrollRef.current?.folderId === currentFolderId) {
          pendingRestoreScrollRef.current = searchSavedScrollRef.current.scrollTop;
        }
        searchSavedScrollRef.current = null;
      }
      setSearchQuery(nextQuery);
    },
    [currentFolderId, searchQuery]
  );

  // Navigation
  const handleSelectFolder = useCallback(
    (folderId: string, navDirection: 'up' | 'down' | 'auto' = 'auto') => {
      if (selectedTag) {
        searchSavedScrollRef.current = null;
        pendingRestoreScrollRef.current =
          folderId === currentFolderId ? (folderScrollMapRef.current.get(currentFolderId) ?? 0) : 0;
        setSelectedTag(null);
      } else if (folderId !== currentFolderId) {
        const isGoingUp =
          navDirection === 'up' ||
          (navDirection === 'auto' &&
            (folderId === ROOT_ID || isDescendantOrSelf(index, currentFolderId, folderId)));

        searchSavedScrollRef.current = null;
        if (isGoingUp) {
          folderScrollMapRef.current.delete(currentFolderId);
          pendingRestoreScrollRef.current = folderScrollMapRef.current.get(folderId) ?? 0;
        } else {
          if (!searchQuery.trim()) {
            folderScrollMapRef.current.set(
              currentFolderId,
              listScrollElRef.current?.scrollTop ?? 0
            );
          }
          pendingRestoreScrollRef.current = 0;
        }
      }

      setCurrentFolderId(folderId);
      setIsMobileTreeOpen(false);
      // Expand ancestors in tree
      const crumbs = getBreadcrumbs(index, folderId);
      if (crumbs.length > 0) {
        setExpandedFolders((prev) => {
          const next = new Set(prev);
          crumbs.forEach((c) => next.add(c.id));
          return next;
        });
      }
      if (activeShare) {
        const sharePayload = activeShare;
        setActiveShare(null);
        setSearchQuery('');
        setAddEditState({
          open: true,
          mode: 'add',
          initialType: 'bookmark',
          editingNode: null,
          overrideAnchor: null,
          prefill: sharePayload,
          defaultPosition: 'folder-end',
          targetFolderId: folderId,
        });
      }
    },
    [activeShare, currentFolderId, index, searchQuery, selectedTag]
  );

  const handleSelectTag = useCallback(
    (tag: TagSummary) => {
      if (!selectedTag && !searchQuery.trim()) {
        folderScrollMapRef.current.set(
          currentFolderId,
          listScrollElRef.current?.scrollTop ?? 0
        );
      }
      searchSavedScrollRef.current = null;
      pendingRestoreScrollRef.current = 0;
      setSearchQuery('');
      setSelectedTag({key: tag.key, name: tag.name});
      setIsMobileTreeOpen(false);
    },
    [currentFolderId, searchQuery, selectedTag]
  );

  const handleExitTagView = useCallback(() => {
    if (!selectedTag) return;
    searchSavedScrollRef.current = null;
    pendingRestoreScrollRef.current = folderScrollMapRef.current.get(currentFolderId) ?? 0;
    setSelectedTag(null);
  }, [currentFolderId, selectedTag]);

  const handleToggleExpand = useCallback((folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }, []);

  // Sorting & Column Widths
  const handleToggleSort = useCallback(
    (field: SortField) => {
      if (settings.sortField === field) {
        if (settings.sortDirection === 'asc') {
          updateSettings({sortDirection: 'desc'});
        } else {
          updateSettings({sortField: 'order', sortDirection: 'asc'});
        }
      } else {
        updateSettings({sortField: field, sortDirection: 'asc'});
      }
    },
    [settings.sortField, settings.sortDirection, updateSettings]
  );

  const handleColumnWidthChange = useCallback(
    (col: ColumnId, newWidth: number) => {
      updateSettings({
        columnWidths: {...settings.columnWidths, [col]: Math.round(newWidth)},
      });
    },
    [settings.columnWidths, updateSettings]
  );

  // Batch selection
  const handleToggleBatchSelect = useCallback(
    (id: string, shiftKey?: boolean) => {
      const idx = displayedItems.findIndex((x) => x.id === id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastToggledIndexRef.current !== null && idx !== -1) {
          const lo = Math.min(lastToggledIndexRef.current, idx);
          const hi = Math.max(lastToggledIndexRef.current, idx);
          for (let i = lo; i <= hi; i++) {
            next.add(displayedItems[i].id);
          }
        } else {
          if (next.has(id)) next.delete(id);
          else next.add(id);
        }
        return next;
      });
      if (idx !== -1) lastToggledIndexRef.current = idx;
    },
    [displayedItems]
  );

  // Add / Edit Submit
  const handleAddEditSubmit = useCallback(
    async (payload: {
      type: BookmarkNodeType;
      title: string;
      url: string;
      tags: string[];
      keyword: string;
      description: string;
      iconUri: string;
      position: InsertionPosition;
    }) => {
      const nowSec = Math.floor(Date.now() / 1000);
      if (addEditState.mode === 'edit' && addEditState.editingNode) {
        const updated: BookmarkNode = {
          ...addEditState.editingNode,
          title: payload.title,
          url: payload.type === 'bookmark' ? payload.url : undefined,
          tags: payload.tags.length > 0 ? payload.tags : undefined,
          keyword: payload.keyword || undefined,
          description: payload.description || undefined,
          iconUri: payload.iconUri || undefined,
          isSpecialPlace: payload.url.startsWith('place:'),
          lastModified: nowSec,
        };
        setAddEditState((s) => ({...s, open: false}));
        await applyNodeChanges([updated]);
        return;
      }

      const destinationFolderId = addEditState.targetFolderId ?? currentFolderId;
      const newNode: BookmarkNode = {
        id: createNodeId(),
        parentId: destinationFolderId,
        order: 0,
        type: payload.type,
        title: payload.title,
        url: payload.type === 'bookmark' ? payload.url : undefined,
        tags: payload.tags.length > 0 ? payload.tags : undefined,
        keyword: payload.keyword || undefined,
        description: payload.description || undefined,
        iconUri: payload.iconUri || undefined,
        isSpecialPlace: payload.type === 'bookmark' && payload.url.startsWith('place:'),
        addDate: nowSec,
        lastModified: nowSec,
      };

      const effAnchor = addEditState.prefill ? null : (addEditState.overrideAnchor ?? anchorNode);
      const updates = computeInsertionUpdates(
        index,
        [newNode],
        destinationFolderId,
        effAnchor?.id ?? null,
        payload.position
      );
      setAddEditState((s) => ({
        ...s,
        open: false,
        prefill: null,
        targetFolderId: null,
        defaultPosition: 'below-selected',
      }));
      await applyNodeChanges(updates);
      setCurrentFolderId(destinationFolderId);
      setAnchorId(newNode.id);
      if (addEditState.prefill) {
        showToast(formatT(lang, 'bookmarkSaved'));
      }
    },
    [addEditState, anchorNode, applyNodeChanges, currentFolderId, index, lang, showToast]
  );

  // Move / Paste Helpers
  const moveNodesIntoFolder = useCallback(
    async (
      sourceIds: string[],
      targetFolderId: string,
      siblingId?: string,
      edge: 'before' | 'after' = 'after'
    ) => {
      const requestedIds = Array.from(new Set(sourceIds));
      const requestedSet = new Set(requestedIds);
      const validIds = requestedIds.filter((srcId) => {
        const src = index.nodeMap.get(srcId);
        if (!src) return false;
        if (src.type === 'folder' && isDescendantOrSelf(index, targetFolderId, srcId)) {
          return false;
        }

        // Moving a selected folder already moves its descendants as part of the subtree.
        let parentId = src.parentId;
        const visitedParents = new Set<string>();
        while (parentId && parentId !== ROOT_ID && !visitedParents.has(parentId)) {
          if (requestedSet.has(parentId)) return false;
          visitedParents.add(parentId);
          parentId = index.nodeMap.get(parentId)?.parentId ?? null;
        }
        return true;
      });
      if (validIds.length === 0) return;

      const movingNodes = validIds
        .map((id) => index.nodeMap.get(id)!)
        .filter(Boolean);

      let updates: BookmarkNode[];
      if (siblingId) {
        if (settings.sortField !== 'order') {
          updateSettings({sortField: 'order', sortDirection: 'asc'});
        }
        updates = computeInsertionUpdates(
          index,
          movingNodes,
          targetFolderId,
          siblingId,
          edge === 'before' ? 'above-selected' : 'below-selected'
        );
      } else {
        updates = computeInsertionUpdates(
          index,
          movingNodes,
          targetFolderId,
          null,
          'folder-end'
        );
      }

      await applyNodeChanges(updates);
      setSelectedIds(new Set());
      setBatchMode(false);
    },
    [applyNodeChanges, index, settings.sortField, updateSettings]
  );

  const handlePaste = useCallback(
    async (targetFolderId: string, belowAnchorId: string | null) => {
      if (!clipboard || clipboard.ids.length === 0) return;
      if (clipboard.mode === 'cut') {
        await moveNodesIntoFolder(clipboard.ids, targetFolderId, belowAnchorId ?? undefined);
        setClipboard(null);
      } else {
        const {topLevelClones, nestedClones} = cloneSubtreesForPaste(index, clipboard.ids);
        setClipboard(null);
        if (topLevelClones.length === 0) return;
        const pos: InsertionPosition = belowAnchorId ? 'below-selected' : 'folder-end';
        const topUpdates = computeInsertionUpdates(
          index,
          topLevelClones,
          targetFolderId,
          belowAnchorId,
          pos
        );
        await applyNodeChanges([...topUpdates, ...nestedClones]);
      }
      showToast(formatT(lang, 'paste'));
    },
    [applyNodeChanges, clipboard, index, lang, moveNodesIntoFolder, showToast]
  );

  const handleDeleteIds = useCallback(
    async (rootIds: string[]) => {
      const allIds = collectSubtreeIds(index, rootIds);
      if (allIds.length === 0) return;
      if (allIds.includes(currentFolderId)) {
        setCurrentFolderId(ROOT_ID);
      }
      if (anchorId && allIds.includes(anchorId)) {
        setAnchorId(null);
      }
      setSelectedIds(new Set());
      setBatchMode(false);
      await applyNodeChanges([], allIds);
    },
    [anchorId, applyNodeChanges, currentFolderId, index]
  );

  const handleBatchTagsUpdate = useCallback(
    async (addTags: string[], removeTags: string[]) => {
      const removeSet = new Set(removeTags.map((t) => t.toLowerCase()));
      const upserts: BookmarkNode[] = [];
      const nowSec = Math.floor(Date.now() / 1000);
      selectedIds.forEach((id) => {
        const n = index.nodeMap.get(id);
        if (!n || n.type !== 'bookmark') return;
        const cur = (n.tags || []).filter((t) => !removeSet.has(t.toLowerCase()));
        for (const a of addTags) {
          if (!cur.some((x) => x.toLowerCase() === a.toLowerCase())) cur.push(a);
        }
        upserts.push({
          ...n,
          tags: cur.length > 0 ? cur : undefined,
          lastModified: nowSec,
        });
      });
      await applyNodeChanges(upserts);
    },
    [applyNodeChanges, index, selectedIds]
  );

  const handleRenameTag = useCallback(
    async (oldKey: string, nextNames: string[]) => {
      if (nextNames.length === 0) return;
      const nowSec = Math.floor(Date.now() / 1000);
      const upserts: BookmarkNode[] = [];

      for (const n of nodes) {
        if (!n.tags || n.tags.length === 0) continue;
        if (!n.tags.some((t) => t.trim().toLowerCase() === oldKey)) continue;

        const rebuilt: string[] = [];
        const seen = new Set<string>();
        for (const raw of n.tags) {
          const clean = raw.trim();
          if (!clean) continue;
          const low = clean.toLowerCase();
          if (low === oldKey) {
            for (const replacement of nextNames) {
              const repClean = replacement.trim();
              const repLow = repClean.toLowerCase();
              if (repClean && !seen.has(repLow)) {
                seen.add(repLow);
                rebuilt.push(repClean);
              }
            }
          } else if (!seen.has(low)) {
            seen.add(low);
            rebuilt.push(clean);
          }
        }

        upserts.push({
          ...n,
          tags: rebuilt.length > 0 ? rebuilt : undefined,
          lastModified: nowSec,
        });
      }

      if (upserts.length > 0) {
        await applyNodeChanges(upserts);
      }
      if (selectedTag?.key === oldKey) {
        const primary = nextNames[0].trim();
        setSelectedTag({key: primary.toLowerCase(), name: primary});
      }
      showToast(formatT(lang, 'tagUpdatedToast', {n: upserts.length}));
    },
    [applyNodeChanges, lang, nodes, selectedTag, showToast]
  );

  const handleDeleteTag = useCallback(
    async (tagKey: string) => {
      const nowSec = Math.floor(Date.now() / 1000);
      const upserts: BookmarkNode[] = [];

      for (const n of nodes) {
        if (!n.tags || n.tags.length === 0) continue;
        if (!n.tags.some((t) => t.trim().toLowerCase() === tagKey)) continue;

        const nextTags = n.tags
          .map((t) => t.trim())
          .filter((t) => t.length > 0 && t.toLowerCase() !== tagKey);

        upserts.push({
          ...n,
          tags: nextTags.length > 0 ? nextTags : undefined,
          lastModified: nowSec,
        });
      }

      if (upserts.length > 0) {
        await applyNodeChanges(upserts);
      }
      if (selectedTag?.key === tagKey) {
        pendingRestoreScrollRef.current = folderScrollMapRef.current.get(currentFolderId) ?? 0;
        setSelectedTag(null);
      }
      showToast(formatT(lang, 'tagDeletedToast', {n: upserts.length}));
    },
    [applyNodeChanges, currentFolderId, lang, nodes, selectedTag, showToast]
  );

  const indexNodeMapRef = useRef(index.nodeMap);
  indexNodeMapRef.current = index.nodeMap;
  const moveNodesIntoFolderRef = useRef(moveNodesIntoFolder);
  moveNodesIntoFolderRef.current = moveNodesIntoFolder;

  useEffect(() => {
    return () => {
      dragSessionCleanupRef.current?.();
      dragSessionCleanupRef.current = null;
    };
  }, []);

  // Pointer Drag-and-Drop (Android Touch + Mouse) + Smooth Auto-Scroll
  const handlePointerDragStart = useCallback(
    (node: BookmarkNode, clientX: number, clientY: number) => {
      dragSessionCleanupRef.current?.();
      dragSessionCleanupRef.current = null;

      const draggedIds =
        selectedIds.has(node.id) && selectedIds.size > 1
          ? Array.from(selectedIds)
          : [node.id];
      const draggedSet = new Set(draggedIds);
      const label =
        draggedIds.length > 1
          ? `${draggedIds.length} ${formatT(lang, 'itemsCount')}`
          : node.title || node.url || formatT(lang, 'separatorLine');

      pointerPosRef.current = {x: clientX, y: clientY};
      const initialState = {
        active: true,
        originId: node.id,
        draggedIds,
        draggedType: node.type,
        draggedIconHash: node.iconHash,
        draggedSpecialPlace: node.isSpecialPlace,
        label,
        x: clientX,
        y: clientY,
        hoverFolderId: null as string | null,
        hoverRowId: null as string | null,
        hoverEdge: null as 'before' | 'after' | null,
      };
      latestDragRef.current = initialState;
      setDragState(initialState);

      const evaluateHit = (x: number, y: number) => {
        const curDrag = latestDragRef.current;
        if (!curDrag) return;

        let hoverFolderId: string | null = null;
        let hoverRowId: string | null = null;
        let hoverEdge: 'before' | 'after' | null = null;

        // 1) FolderTreePane targets (sidebar / drawer outside the list scroll container)
        const els = document.elementsFromPoint(x, y);
        for (const el of els) {
          if (el.closest('[data-list-scroll="true"]')) continue;
          const fid = el.getAttribute('data-drop-folder-id');
          if (fid && !draggedSet.has(fid)) {
            hoverFolderId = fid;
            break;
          }
        }

        // 2) Gapless slot hit-testing inside BookmarkListTable (immune to CSS transform shifts & edge overshoot)
        if (!hoverFolderId) {
          const listEl = listScrollElRef.current;
          if (listEl) {
            const listRect = listEl.getBoundingClientRect();
            if (
              x >= listRect.left &&
              x <= listRect.right &&
              y >= listRect.top - 40 &&
              y <= listRect.bottom + 40
            ) {
              const stickyHeader = listEl.querySelector<HTMLElement>('[data-sticky-header="true"]');
              const headerH = stickyHeader ? stickyHeader.getBoundingClientRect().height : 0;
              const effectiveListTop = listRect.top + headerH;

              const rowsContainer = listEl.querySelector<HTMLElement>('[data-rows-container="true"]');
              if (rowsContainer) {
                const rowsRect = rowsContainer.getBoundingClientRect();
                const rowEls = rowsContainer.querySelectorAll<HTMLElement>('[data-drop-row-id]');

                const candidates: Array<{
                  id: string;
                  type: string;
                  slotTop: number;
                  slotBottom: number;
                  isDragged: boolean;
                }> = [];

                rowEls.forEach((rowEl) => {
                  const rid = rowEl.getAttribute('data-drop-row-id');
                  if (!rid) return;
                  const slotTop = rowsRect.top + rowEl.offsetTop - 2;
                  const slotHeight = rowEl.offsetHeight + 4;
                  const slotBottom = slotTop + slotHeight;
                  // Ignore pinned offscreen origin node when scrolled far outside viewport
                  if (slotBottom < listRect.top - 120 || slotTop > listRect.bottom + 120) {
                    return;
                  }
                  candidates.push({
                    id: rid,
                    type: rowEl.getAttribute('data-node-type') || 'bookmark',
                    slotTop,
                    slotBottom,
                    isDragged: draggedSet.has(rid),
                  });
                });

                candidates.sort((a, b) => a.slotTop - b.slotTop);
                const nonDragged = candidates.filter((c) => !c.isDragged);

                if (nonDragged.length > 0) {
                  if (y < effectiveListTop) {
                    const firstVisible =
                      nonDragged.find((c) => c.slotBottom > effectiveListTop + 4) ?? nonDragged[0];
                    hoverRowId = firstVisible.id;
                    hoverEdge = 'before';
                  } else if (y >= listRect.bottom) {
                    const visibleReversed = [...nonDragged].reverse();
                    const lastVisible =
                      visibleReversed.find((c) => c.slotTop < listRect.bottom - 4) ??
                      nonDragged[nonDragged.length - 1];
                    hoverRowId = lastVisible.id;
                    hoverEdge = 'after';
                  } else {
                    const direct = candidates.find((c) => y >= c.slotTop && y < c.slotBottom);
                    if (direct) {
                      const relY =
                        (y - direct.slotTop) / Math.max(1, direct.slotBottom - direct.slotTop);
                      if (direct.isDragged) {
                        if (relY < 0.15) {
                          const prev = [...nonDragged]
                            .reverse()
                            .find((c) => c.slotTop < direct.slotTop);
                          if (prev) {
                            hoverRowId = prev.id;
                            hoverEdge = 'after';
                          }
                        } else if (relY > 0.85) {
                          const next = nonDragged.find((c) => c.slotTop > direct.slotTop);
                          if (next) {
                            hoverRowId = next.id;
                            hoverEdge = 'before';
                          }
                        }
                      } else if (direct.type === 'folder' && relY >= 0.22 && relY <= 0.78) {
                        hoverFolderId = direct.id;
                      } else {
                        hoverRowId = direct.id;
                        hoverEdge = relY < 0.5 ? 'before' : 'after';
                      }
                    } else if (y < nonDragged[0].slotTop) {
                      hoverRowId = nonDragged[0].id;
                      hoverEdge = 'before';
                    } else {
                      const last = nonDragged[nonDragged.length - 1];
                      hoverRowId = last.id;
                      hoverEdge = 'after';
                    }
                  }
                }
              }
            }
          }
        }

        if (
          curDrag.x === x &&
          curDrag.y === y &&
          curDrag.hoverFolderId === hoverFolderId &&
          curDrag.hoverRowId === hoverRowId &&
          curDrag.hoverEdge === hoverEdge
        ) {
          return;
        }

        const nextState = {
          ...curDrag,
          x,
          y,
          hoverFolderId,
          hoverRowId,
          hoverEdge,
        };
        latestDragRef.current = nextState;
        setDragState(nextState);
      };

      const onMove = (e: PointerEvent) => {
        if (!e.isPrimary) return;
        pointerPosRef.current = {x: e.clientX, y: e.clientY};
        evaluateHit(e.clientX, e.clientY);
      };

      const onTouchMove = (e: TouchEvent) => {
        if (e.cancelable) e.preventDefault();
        const touch = e.touches[0];
        if (!touch) return;
        pointerPosRef.current = {x: touch.clientX, y: touch.clientY};
        evaluateHit(touch.clientX, touch.clientY);
      };

      const onContextMenuBlock = (e: MouseEvent) => {
        e.preventDefault();
      };

      let finished = false;
      const cleanupSession = () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('pointerup', onCommit);
        window.removeEventListener('touchend', onCommit);
        window.removeEventListener('pointercancel', onAbort);
        window.removeEventListener('touchcancel', onAbort);
        window.removeEventListener('contextmenu', onContextMenuBlock);
        if (dragSessionCleanupRef.current === cleanupSession) {
          dragSessionCleanupRef.current = null;
        }
      };

      const finishDrag = (commit: boolean) => {
        if (finished) return;
        finished = true;
        const cur = latestDragRef.current;
        latestDragRef.current = null;
        cleanupSession();
        setDragState(null);
        if (!commit || !cur) return;
        if (cur.hoverFolderId) {
          void moveNodesIntoFolderRef.current(cur.draggedIds, cur.hoverFolderId);
        } else if (cur.hoverRowId && cur.hoverEdge) {
          const targetRow = indexNodeMapRef.current.get(cur.hoverRowId);
          if (targetRow) {
            const pid = targetRow.parentId ?? ROOT_ID;
            void moveNodesIntoFolderRef.current(cur.draggedIds, pid, targetRow.id, cur.hoverEdge);
          }
        }
      };

      const onCommit = (e: Event) => {
        if (typeof PointerEvent !== 'undefined' && e instanceof PointerEvent && !e.isPrimary) {
          return;
        }
        finishDrag(true);
      };

      const onAbort = (e: Event) => {
        if (typeof PointerEvent !== 'undefined' && e instanceof PointerEvent && !e.isPrimary) {
          return;
        }
        finishDrag(false);
      };

      // Smooth frame-rate-independent auto-scroll when dragging near top or bottom edge
      let rafId = 0;
      let lastFrameTime = performance.now();
      const autoScrollStep = (now: number) => {
        if (finished) return;
        const dt = Math.min(34, Math.max(4, now - lastFrameTime));
        lastFrameTime = now;
        const dtFactor = dt / 16.667;

        const {x, y} = pointerPosRef.current;
        const scrollContainers = document.querySelectorAll<HTMLElement>(
          '[data-list-scroll="true"], [data-tree-scroll="true"]'
        );
        let didScroll = false;
        scrollContainers.forEach((sc) => {
          const rect = sc.getBoundingClientRect();
          if (x < rect.left || x > rect.right || y < rect.top - 40 || y > rect.bottom + 40) return;
          const stickyHeader = sc.querySelector<HTMLElement>('[data-sticky-header="true"]');
          const headerH = stickyHeader ? stickyHeader.getBoundingClientRect().height : 0;
          const effectiveTop = rect.top + headerH;
          const span = Math.max(48, rect.bottom - effectiveTop);
          const edgeZone = Math.min(60, Math.max(24, span * 0.28));
          const prevTop = sc.scrollTop;

          if (y < effectiveTop + edgeZone) {
            const dist = Math.max(0, y - effectiveTop);
            const strength = Math.min(1, Math.max(0, 1 - dist / edgeZone));
            const delta = Math.max(2, Math.round(Math.pow(strength, 1.35) * 18 * dtFactor));
            sc.scrollTop = Math.max(0, prevTop - delta);
          } else if (y > rect.bottom - edgeZone) {
            const dist = Math.max(0, rect.bottom - y);
            const strength = Math.min(1, Math.max(0, 1 - dist / edgeZone));
            const delta = Math.max(2, Math.round(Math.pow(strength, 1.35) * 18 * dtFactor));
            const maxScroll = Math.max(0, sc.scrollHeight - sc.clientHeight);
            sc.scrollTop = Math.min(maxScroll, prevTop + delta);
          }

          if (sc.scrollTop !== prevTop) {
            didScroll = true;
          }
        });
        if (didScroll) {
          evaluateHit(x, y);
        }
        rafId = window.requestAnimationFrame(autoScrollStep);
      };

      dragSessionCleanupRef.current = cleanupSession;
      rafId = window.requestAnimationFrame(autoScrollStep);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('touchmove', onTouchMove, {passive: false});
      window.addEventListener('pointerup', onCommit);
      window.addEventListener('touchend', onCommit);
      window.addEventListener('pointercancel', onAbort);
      window.addEventListener('touchcancel', onAbort);
      window.addEventListener('contextmenu', onContextMenuBlock);
    },
    [lang, selectedIds]
  );

  // Tree Pane Touch Resizer (Landscape / Tablet) - direct DOM update during drag, commit on release
  const tabletAsideRef = useRef<HTMLElement | null>(null);
  const treeResizeRef = useRef<{startX: number; startW: number; currentW: number} | null>(null);

  const handleImportFile = useCallback(
    async (file: File, mode: 'replace' | 'append') => {
      setIsBusy(true);
      setLastImportReport(null);
      setProgressPercent(2);
      setProgressProcessed(0);
      try {
        const res = await runWorkerTask<
          Extract<WorkerResponse, {type: 'PARSE_RESULT'}>
        >(
          {action: 'PARSE_FILE', file, fileName: file.name},
          (percent, processed) => {
            setProgressPercent(percent);
            setProgressProcessed(processed);
          }
        );

        if (res.nodes.length === 0 || res.report.warnings.some((warning) => warning.code === 'EMPTY_FILE')) {
          throw new Error(
            lang === 'ru'
              ? 'Файл не содержит закладок или папок. Текущая библиотека не изменена.'
              : 'The file contains no bookmarks or folders. Your current library was not changed.'
          );
        }
        let finalNodes = res.nodes;
        if (mode === 'append') {
          const existingIds = new Set(index.nodeMap.keys());
          const allocateUniqueId = () => {
            let candidate = createNodeId();
            while (existingIds.has(candidate)) candidate = createNodeId();
            existingIds.add(candidate);
            return candidate;
          };
          const wrapperId = allocateUniqueId();
          const idMap = new Map<string, string>();
          for (const node of res.nodes) {
            if (idMap.has(node.id)) {
              throw new Error(`Import contains a duplicate item ID: ${node.id}`);
            }
            idMap.set(node.id, allocateUniqueId());
          }

          const nowSec = Math.floor(Date.now() / 1000);
          const rootChildren = index.childrenMap.get(ROOT_ID) || [];
          const wrapperFolder: BookmarkNode = {
            id: wrapperId,
            parentId: ROOT_ID,
            order: rootChildren.length,
            type: 'folder',
            title: file.name.replace(/\.(html|htm|json)$/i, '') || 'Import',
            addDate: nowSec,
            lastModified: nowSec,
          };
          finalNodes = [
            wrapperFolder,
            ...res.nodes.map((node) => {
              const parentId = !node.parentId || node.parentId === ROOT_ID
                ? wrapperId
                : idMap.get(node.parentId);
              if (!parentId) {
                throw new Error(`Import contains an unresolved parent ID for item: ${node.id}`);
              }
              return {...node, id: idMap.get(node.id)!, parentId};
            }),
          ];
          await appendBookmarkData(finalNodes, res.icons, (p) =>
            setProgressPercent(92 + Math.round(p * 0.08))
          );
          setNodes((prev) => [...prev, ...finalNodes]);
          setCurrentFolderId(wrapperId);
        } else {
          clearIconMemoryCache();
          await replaceAllBookmarkData(finalNodes, res.icons, (p) =>
            setProgressPercent(92 + Math.round(p * 0.08))
          );
          folderScrollMapRef.current.clear();
          searchSavedScrollRef.current = null;
          pendingRestoreScrollRef.current = 0;
          setSelectedTag(null);
          setEditingTag(null);
          setNodes(finalNodes);
          setCurrentFolderId(ROOT_ID);
          setAnchorId(null);
          setSelectedIds(new Set());
          if (res.restoredSettings) {
            updateSettings(sanitizeSettings(res.restoredSettings));
          }
        }
        setLastImportReport(res.report);
        setConflictReport(null);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Import error');
      } finally {
        setIsBusy(false);
        setProgressPercent(0);
      }
    },
    [index.childrenMap, index.nodeMap, lang, showToast, updateSettings]
  );

  const handleAnalyzeExport = useCallback(
    async (target: BrowserTarget) => {
      setIsBusy(true);
      setProgressPercent(25);
      try {
        const res = await runWorkerTask<
          Extract<WorkerResponse, {type: 'ANALYZE_RESULT'}>
        >({action: 'ANALYZE_EXPORT', nodes, target});
        setConflictReport(res.report);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Analyze error');
      } finally {
        setIsBusy(false);
        setProgressPercent(0);
      }
    },
    [nodes, showToast]
  );

  const handleRunExport = useCallback(
    async (target: BrowserTarget, options: ExportConflictOptions) => {
      setIsBusy(true);
      setProgressPercent(10);
      try {
        const iconsList = await getAllIcons();
        const iconsDict: Record<string, string> = {};
        for (const ic of iconsList) iconsDict[ic.hash] = ic.dataUri;

        const res = await runWorkerTask<
          Extract<WorkerResponse, {type: 'EXPORT_RESULT'}>
        >(
          {
            action: 'SERIALIZE_EXPORT',
            nodes,
            icons: iconsDict,
            target,
            options,
          },
          (percent, processed) => {
            setProgressPercent(percent);
            setProgressProcessed(processed);
          }
        );

        const dateStamp = new Date().toISOString().slice(0, 10);
        const saveRes = await triggerFileDownload(
          res.html,
          `bookmarks_${target}_${dateStamp}.html`,
          'text/html;charset=utf-8'
        );
        if (saveRes.status === 'saved') {
          const savedMessage = lang === 'ru'
            ? `Сохранено: ${saveRes.fileName || 'HTML'}`
            : `Saved: ${saveRes.fileName || 'HTML'}`;
          const skippedMessage = res.skippedElements > 0
            ? lang === 'ru'
              ? ` Пропущено элементов из-за ограничения глубины: ${res.skippedElements}.`
              : ` Items skipped because of the depth limit: ${res.skippedElements}.`
            : '';
          showToast(savedMessage + skippedMessage);
        } else {
          showToast(lang === 'ru' ? 'Сохранение отменено' : 'Save canceled');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Export error');
      } finally {
        setIsBusy(false);
        setProgressPercent(0);
      }
    },
    [lang, nodes, showToast]
  );

  const handleExportBackup = useCallback(async () => {
    setIsBusy(true);
    setProgressPercent(20);
    try {
      const icons = await getAllIcons();
      const res = await runWorkerTask<
        Extract<WorkerResponse, {type: 'BACKUP_RESULT'}>
      >({
        action: 'BUILD_BACKUP',
        nodes,
        icons,
        settings: settings as unknown as Record<string, unknown>,
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      const saveRes = await triggerFileDownload(
        res.json,
        `linkloom_backup_${dateStamp}.bmvault.json`,
        'application/json;charset=utf-8'
      );
      if (saveRes.status === 'saved') {
        showToast(
          lang === 'ru'
            ? `Сохранено: ${saveRes.fileName || 'backup'}`
            : `Saved: ${saveRes.fileName || 'backup'}`
        );
      } else {
        showToast(lang === 'ru' ? 'Сохранение отменено' : 'Save canceled');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup error');
    } finally {
      setIsBusy(false);
      setProgressPercent(0);
    }
  }, [lang, nodes, settings, showToast]);

  const handleClearDatabase = useCallback(async () => {
    clearIconMemoryCache();
    await clearAllBookmarkData();
    folderScrollMapRef.current.clear();
    searchSavedScrollRef.current = null;
    pendingRestoreScrollRef.current = 0;
    setSelectedTag(null);
    setEditingTag(null);
    setNodes([]);
    setCurrentFolderId(ROOT_ID);
    setAnchorId(null);
    setSelectedIds(new Set());
    setLastImportReport(null);
    setConflictReport(null);
  }, []);

  const currentFolderParentId =
    currentFolderId !== ROOT_ID ? index.nodeMap.get(currentFolderId)?.parentId ?? ROOT_ID : null;

  const canHandleSystemBack =
    !!confirmDeleteTarget ||
    !!editingTag ||
    batchModalOpen ||
    settingsOpen ||
    iebModal.open ||
    folderPickerState.open ||
    addEditState.open ||
    !!browserNode ||
    !!inspectorNode ||
    topMenuOpen ||
    isMobileTreeOpen ||
    batchMode ||
    searchOpen ||
    searchQuery.trim() !== '' ||
    !!selectedTag ||
    currentFolderId !== ROOT_ID;

  const handleSystemBack = useCallback(() => {
    if (confirmDeleteTarget) {
      setConfirmDeleteTarget(null);
      return;
    }
    if (editingTag) {
      setEditingTag(null);
      return;
    }
    if (batchModalOpen) {
      setBatchModalOpen(false);
      return;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (iebModal.open) {
      setIebModal((s) => ({...s, open: false}));
      return;
    }
    if (folderPickerState.open) {
      setFolderPickerState((s) => ({...s, open: false}));
      return;
    }
    if (addEditState.open) {
      setAddEditState((s) => ({
        ...s,
        open: false,
        prefill: null,
        targetFolderId: null,
        defaultPosition: 'below-selected',
      }));
      return;
    }
    if (browserNode) {
      setBrowserNode(null);
      return;
    }
    if (inspectorNode) {
      setInspectorNode(null);
      return;
    }
    if (topMenuOpen) {
      setTopMenuOpen(false);
      return;
    }
    if (isMobileTreeOpen) {
      setIsMobileTreeOpen(false);
      setActiveShare(null);
      return;
    }
    if (batchMode) {
      setSelectedIds(new Set());
      setBatchMode(false);
      return;
    }
    if (searchQuery.trim() !== '' || searchOpen) {
      if (searchQuery.trim() !== '') {
        handleSearchQueryChange('');
      }
      setSearchOpen(false);
      return;
    }
    if (selectedTag) {
      handleExitTagView();
      return;
    }
    if (currentFolderId !== ROOT_ID) {
      handleSelectFolder(currentFolderParentId ?? ROOT_ID, 'up');
    }
  }, [
    addEditState.open,
    batchModalOpen,
    batchMode,
    browserNode,
    confirmDeleteTarget,
    currentFolderId,
    currentFolderParentId,
    editingTag,
    folderPickerState.open,
    handleExitTagView,
    handleSearchQueryChange,
    handleSelectFolder,
    iebModal.open,
    inspectorNode,
    isMobileTreeOpen,
    searchOpen,
    searchQuery,
    selectedTag,
    settingsOpen,
    topMenuOpen,
  ]);

  const systemBackHandlerRef = useRef(handleSystemBack);
  systemBackHandlerRef.current = handleSystemBack;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let alive = true;
    let listener: PluginListenerHandle | undefined;
    void LinkLoomNav.addListener('backPressed', () => {
      systemBackHandlerRef.current();
    }).then((h) => {
      if (alive) listener = h;
      else void h.remove();
    });
    return () => {
      alive = false;
      if (listener) void listener.remove();
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void LinkLoomNav.setBackEnabled({enabled: canHandleSystemBack}).catch(() => undefined);
  }, [canHandleSystemBack]);

  if (loadError) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center p-4" style={{backgroundColor: 'var(--bg-canvas)', color: 'var(--text-main)'}}>
        <div className="w-full max-w-lg space-y-4 rounded-2xl border p-5 text-center shadow-sm" style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)'}}>
          <div className="text-lg font-bold">{lang === 'ru' ? 'Не удалось загрузить библиотеку' : 'Could not load your library'}</div>
          <p className="text-sm leading-relaxed" style={{color: 'var(--text-muted)'}}>
            {lang === 'ru'
              ? 'Приложение не смогло прочитать локальную базу данных. База не очищалась: ваши данные могут по-прежнему находиться на устройстве. Не выполняйте импорт с заменой и не очищайте хранилище.'
              : 'The app could not read its local database. The database was not cleared, and your data may still be on this device. Do not replace or clear the stored data.'}
          </p>
          <details className="rounded-xl p-3 text-left text-xs" style={{backgroundColor: 'var(--bg-surface)'}}>
            <summary className="cursor-pointer font-semibold">{lang === 'ru' ? 'Подробности ошибки' : 'Error details'}</summary>
            <pre className="mt-2 whitespace-pre-wrap break-words">{loadError}</pre>
          </details>
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-xl px-5 text-sm font-semibold" style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}>
            {lang === 'ru' ? 'Повторить попытку' : 'Try again'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-main)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      {/* Safe-area top inset bar so Android status bar / cutout never overlaps header controls */}
      <div
        aria-hidden="true"
        className="shrink-0"
        style={{
          height: 'var(--safe-top)',
          backgroundColor: 'var(--bg-surface)',
        }}
      />

      <OfflineIndicator lang={lang} />

      {/* Top App Bar (compact <=56px) */}
      <header
        className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b px-2.5 sm:px-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setIsMobileTreeOpen(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl md:hidden"
            style={{color: 'var(--text-main)'}}
            aria-label={formatT(lang, 'folders')}
          >
            <FolderTree className="h-5 w-5" style={{color: 'var(--accent)'}} />
          </button>

          {/* Tablet Landscape Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setIsTabletTreeVisible((v) => !v)}
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl md:flex"
            style={{
              backgroundColor: isTabletTreeVisible ? 'var(--accent-soft)' : 'transparent',
              color: 'var(--accent)',
            }}
            aria-label={formatT(lang, 'folders')}
          >
            <FolderTree className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight sm:text-base">
                {formatT(lang, 'appTitle')}
              </h1>
              <span
                className="font-mono-tabular rounded-lg px-1.5 py-0.5 text-[11px] font-semibold"
                style={{backgroundColor: 'var(--accent-soft)', color: 'var(--accent)'}}
              >
                {index.totalBookmarks.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Tablet inline search */}
        <div
          className="hidden h-10 max-w-md flex-1 items-center gap-2 rounded-xl border px-3 md:flex"
          style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)'}}
        >
          <Search className="h-4 w-4 shrink-0" style={{color: 'var(--text-muted)'}} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchQueryChange(e.target.value)}
            placeholder={formatT(lang, 'searchPlaceholder')}
            className="w-full bg-transparent text-xs outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => handleSearchQueryChange('')}
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{color: 'var(--text-muted)'}}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right utility actions */}
        <div className="flex shrink-0 items-center gap-1">
          <PWAInstallButton lang={lang} />

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-xl md:hidden"
            style={{
              backgroundColor: searchOpen || searchQuery ? 'var(--accent-soft)' : 'transparent',
              color: searchOpen || searchQuery ? 'var(--accent)' : 'var(--text-main)',
            }}
            aria-label="Search"
          >
            <Search className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})}
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{color: 'var(--text-main)'}}
            aria-label={formatT(lang, 'themeLabel')}
          >
            {settings.theme === 'dark' ? (
              <Sun className="h-4 w-4" style={{color: 'var(--accent)'}} />
            ) : (
              <Moon className="h-4 w-4" style={{color: 'var(--accent)'}} />
            )}
          </button>

          {/* Top General Menu (Language, Import/Export, Batch toggle, Settings) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setTopMenuOpen((v) => !v)}
              className="flex h-10 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold"
              style={{
                borderColor: batchMode || topMenuOpen ? 'var(--accent)' : 'var(--border-subtle)',
                backgroundColor: batchMode || topMenuOpen ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                color: batchMode ? 'var(--accent)' : 'var(--text-main)',
              }}
              aria-label={formatT(lang, 'menu')}
            >
              <Menu className="h-4 w-4" />
              <span className="hidden sm:inline">{formatT(lang, 'menu')}</span>
            </button>

            {topMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setTopMenuOpen(false)}
                />
                <div
                  className="absolute right-0 z-50 mt-2 w-60 space-y-1 rounded-2xl border p-2 shadow-xl"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-main)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBatchMode((v) => {
                        if (v) setSelectedIds(new Set());
                        return !v;
                      });
                      setTopMenuOpen(false);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-semibold"
                    style={{
                      backgroundColor: batchMode ? 'var(--accent-soft)' : 'transparent',
                      color: batchMode ? 'var(--accent)' : 'var(--text-main)',
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <CheckSquare className="h-4 w-4" />
                      <span>
                        {batchMode ? formatT(lang, 'exitBatchSelect') : formatT(lang, 'batchSelect')}
                      </span>
                    </span>
                    {batchMode && <span>✓</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTopMenuOpen(false);
                      setIebModal({open: true, tab: 'import'});
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium hover:opacity-90"
                  >
                    <ArrowRightLeft className="h-4 w-4" style={{color: 'var(--accent)'}} />
                    <span>{formatT(lang, 'importExport')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateSettings({language: lang === 'ru' ? 'en' : 'ru'});
                      setTopMenuOpen(false);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-medium"
                  >
                    <span className="flex items-center gap-2">
                      <Languages className="h-4 w-4" style={{color: 'var(--accent)'}} />
                      <span>{formatT(lang, 'languageLabel')}</span>
                    </span>
                    <span className="font-mono-tabular uppercase" style={{color: 'var(--accent)'}}>
                      {lang}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTopMenuOpen(false);
                      setSettingsOpen(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium"
                  >
                    <Settings className="h-4 w-4" style={{color: 'var(--accent)'}} />
                    <span>{formatT(lang, 'settings')}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile collapsible search bar */}
      {searchOpen && (
        <div
          className="flex items-center gap-2 border-b px-3 py-2 md:hidden"
          style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
        >
          <div
            className="flex min-h-[42px] flex-1 items-center gap-2 rounded-xl border px-3"
            style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)'}}
          >
            <Search className="h-4 w-4 shrink-0" style={{color: 'var(--text-muted)'}} />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => handleSearchQueryChange(e.target.value)}
              placeholder={formatT(lang, 'searchPlaceholder')}
              className="w-full bg-transparent text-xs outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchQueryChange('')}
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{color: 'var(--text-muted)'}}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSearchAllVault((v) => !v)}
            className="min-h-[42px] shrink-0 rounded-xl border px-2.5 text-[11px] font-semibold"
            style={{
              backgroundColor: searchAllVault ? 'var(--accent-soft)' : 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: searchAllVault ? 'var(--accent)' : 'var(--text-main)',
            }}
          >
            {searchAllVault
              ? lang === 'ru'
                ? 'Везде'
                : 'All'
              : selectedTag
              ? lang === 'ru'
                ? 'Метка'
                : 'Tag'
              : lang === 'ru'
              ? 'Папка'
              : 'Folder'}
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Tablet / Landscape Split Tree Sidebar */}
        {isTabletTreeVisible && (
          <aside
            ref={tabletAsideRef}
            style={{
              width: settings.treeWidth,
              backgroundColor: 'var(--bg-surface)',
              borderColor: activeShare ? 'var(--accent)' : 'var(--border-subtle)',
              boxShadow: activeShare
                ? 'inset 0 0 0 2px var(--accent), 0 0 24px var(--accent-soft)'
                : undefined,
            }}
            className={`hidden h-full shrink-0 flex-col md:flex md:pb-[var(--safe-bottom)] ${
              activeShare ? 'border-2' : 'border-r'
            }`}
          >
            {activeShare && (
              <div
                className="shrink-0 border-b px-3 py-2.5"
                style={{backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)'}}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold" style={{color: 'var(--accent)'}}>
                      {formatT(lang, 'sharePickFolderTitle')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveShare(null)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                    style={{color: 'var(--text-muted)'}}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div
                  className="mt-1.5 rounded-xl border px-2.5 py-2"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor:
                      shareDuplicates.length > 0 ? 'rgba(239, 68, 68, 0.45)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="truncate text-[11px] font-semibold">
                    {activeShare.title}
                  </div>
                  <div
                    className="font-mono-tabular truncate text-[10px]"
                    style={{color: 'var(--text-muted)'}}
                  >
                    {activeShare.url}
                  </div>
                  {shareDuplicates.length > 0 && (
                    <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-2 py-1 text-red-600 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate text-[10px] font-bold">
                          {shareDuplicates.length > 1
                            ? formatT(lang, 'shareDuplicateCount', {n: shareDuplicates.length})
                            : formatT(lang, 'shareDuplicateBadge')}
                        </span>
                        {shareDuplicateFolderText && (
                          <span className="block truncate text-[9.5px] opacity-85">
                            {shareDuplicateFolderText}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="min-h-0 flex-1">
              <FolderTreePane
                index={index}
                lang={lang}
                currentFolderId={currentFolderId}
                selectedTagKey={selectedTag?.key ?? null}
                expandedFolders={expandedFolders}
                dragHoverFolderId={dragState?.hoverFolderId ?? null}
                onSelectFolder={handleSelectFolder}
                onSelectTag={handleSelectTag}
                onEditTag={setEditingTag}
                onToggleExpand={handleToggleExpand}
                onDropIntoFolder={(fid) => {
                  if (dragState) void moveNodesIntoFolder(dragState.draggedIds, fid);
                }}
                uiScale={settings.uiScale}
                isDraggingItem={!!dragState?.active}
                hideTagsTab={!!activeShare}
              />
            </div>
          </aside>
        )}

        {/* Touch Splitter between Tree and Table */}
        {isTabletTreeVisible && (
          <div
            role="separator"
            aria-orientation="vertical"
            onPointerDown={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              treeResizeRef.current = {
                startX: e.clientX,
                startW: settings.treeWidth,
                currentW: settings.treeWidth,
              };
            }}
            onPointerMove={(e) => {
              const st = treeResizeRef.current;
              if (!st) return;
              const nextW = Math.round(Math.max(180, Math.min(440, st.startW + (e.clientX - st.startX))));
              if (nextW === st.currentW) return;
              st.currentW = nextW;
              if (tabletAsideRef.current) {
                tabletAsideRef.current.style.width = `${nextW}px`;
              }
            }}
            onPointerUp={(e) => {
              const st = treeResizeRef.current;
              if (!st) return;
              treeResizeRef.current = null;
              updateSettings({treeWidth: st.currentW});
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
            }}
            onPointerCancel={(e) => {
              const st = treeResizeRef.current;
              if (!st) return;
              treeResizeRef.current = null;
              updateSettings({treeWidth: st.currentW});
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
            }}
            className="hidden w-3.5 shrink-0 cursor-col-resize touch-none items-center justify-center md:flex"
            style={{backgroundColor: 'var(--bg-canvas)'}}
          >
            <span className="h-10 w-1 rounded-full" style={{backgroundColor: 'var(--border-strong)'}} />
          </div>
        )}

        {/* Right Main Content Area */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden md:pb-[var(--safe-bottom)]">
          {/* Breadcrumbs + Anchor Status + Quick Tablet Toolbar */}
          <div
            className="flex min-h-[42px] shrink-0 items-center justify-between gap-2 border-b px-2.5 py-1"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-xs">
              {(selectedTag || currentFolderParentId) && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedTag) handleExitTagView();
                    else if (currentFolderParentId) handleSelectFolder(currentFolderParentId, 'up');
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{color: 'var(--accent)'}}
                  aria-label="Back"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  handleSelectFolder(ROOT_ID, 'up');
                }}
                className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold"
                style={{
                  color: !selectedTag && currentFolderId === ROOT_ID ? 'var(--accent)' : 'var(--text-main)',
                }}
              >
                <Home className="h-3.5 w-3.5" />
                <span>{formatT(lang, 'allBookmarks')}</span>
              </button>

              {selectedTag ? (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className="flex h-8 max-w-[180px] items-center gap-1.5 truncate rounded-lg px-2 font-semibold"
                      style={{color: 'var(--accent)', backgroundColor: 'var(--accent-soft)'}}
                    >
                      <Tag className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{selectedTag.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const summary = index.tagSummaries.find((t) => t.key === selectedTag.key) ?? {
                          key: selectedTag.key,
                          name: selectedTag.name,
                          count: displayedItems.length,
                        };
                        setEditingTag(summary);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{color: 'var(--text-muted)'}}
                      aria-label={formatT(lang, 'editTagTitle')}
                      title={formatT(lang, 'editTagTitle')}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                breadcrumbs.map((b, idx) => (
                  <React.Fragment key={b.id}>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <button
                      type="button"
                      onClick={() => handleSelectFolder(b.id)}
                      className="h-8 max-w-[140px] shrink-0 truncate rounded-lg px-1.5 font-medium"
                      style={{
                        color: idx === breadcrumbs.length - 1 ? 'var(--accent)' : 'var(--text-main)',
                      }}
                    >
                      {b.title}
                    </button>
                  </React.Fragment>
                ))
              )}
            </div>

            {/* Tablet action buttons (Select multiple replaces Columns & Import/Export moved to top menu) */}
            <div className="hidden shrink-0 items-center gap-1.5 md:flex">
              {clipboard && (
                <button
                  type="button"
                  onClick={() => void handlePaste(currentFolderId, anchorId)}
                  className="flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold"
                  style={{
                    borderColor: 'var(--accent)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>
                    {anchorId ? formatT(lang, 'pasteBelow') : formatT(lang, 'paste')} ({clipboard.ids.length})
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setBatchMode((v) => {
                    if (v) setSelectedIds(new Set());
                    return !v;
                  })
                }
                className="flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold"
                style={{
                  borderColor: batchMode ? 'var(--accent)' : 'var(--border-subtle)',
                  backgroundColor: batchMode ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: batchMode ? 'var(--accent)' : 'var(--text-main)',
                }}
              >
                <CheckSquare className="h-3.5 w-3.5" style={{color: 'var(--accent)'}} />
                <span>
                  {batchMode ? formatT(lang, 'exitBatchSelect') : formatT(lang, 'batchSelect')}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setAddEditState({
                    open: true,
                    mode: 'add',
                    initialType: 'bookmark',
                    editingNode: null,
                    overrideAnchor: null,
                  })
                }
                className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
              >
                <Plus className="h-4 w-4" />
                <span>{formatT(lang, 'add')}</span>
              </button>
            </div>
          </div>

          {/* Content Area: Empty Onboarding OR Virtualized List/Table */}
          {isLoaded && nodes.length === 0 && !searchQuery ? (
            <div className="flex-1 overflow-y-auto overscroll-contain">
              <div className="flex min-h-full items-center justify-center p-3 sm:p-4">
                <div
                  className="w-full max-w-md space-y-3 rounded-2xl border p-4 text-center shadow-sm sm:space-y-4 sm:p-5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div
                    className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl sm:h-14 sm:w-14"
                    style={{backgroundColor: 'var(--accent-soft)', color: 'var(--accent)'}}
                  >
                    <FileUp className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">{formatT(lang, 'emptyTitle')}</h2>
                    <p className="mt-1 text-xs leading-relaxed sm:mt-1.5" style={{color: 'var(--text-muted)'}}>
                      {formatT(lang, 'emptyDesc')}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setIebModal({open: true, tab: 'import'})}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold sm:min-h-[48px]"
                      style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
                    >
                      <FileUp className="h-4 w-4" />
                      <span>{formatT(lang, 'importFileBtn')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setAddEditState({
                          open: true,
                          mode: 'add',
                          initialType: 'bookmark',
                          editingNode: null,
                          overrideAnchor: null,
                        })
                      }
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold sm:min-h-[44px]"
                      style={{color: 'var(--accent)'}}
                    >
                      <Plus className="h-4 w-4" />
                      <span>{formatT(lang, 'addItem')}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <BookmarkListTable
              items={displayedItems}
              index={index}
              lang={lang}
              uiScale={settings.uiScale}
              visibleColumns={settings.visibleColumns}
              columnWidths={settings.columnWidths}
              sortField={settings.sortField}
              sortDirection={settings.sortDirection}
              anchorId={anchorId}
              selectedIds={selectedIds}
              batchMode={batchMode}
              isSearchActive={!!deferredSearch.trim() || !!selectedTag}
              scrollRestoreKey={
                selectedTag
                  ? `tag:${selectedTag.key}`
                  : `${currentFolderId}:${deferredSearch.trim() ? 'search' : 'folder'}`
              }
              scrollRestoreTopRef={pendingRestoreScrollRef}
              scrollContainerRef={listScrollElRef}
              isDraggingItem={!!dragState?.active}
              dragOriginId={dragState?.originId ?? null}
              draggedIds={dragState?.draggedIds ?? []}
              dragHoverFolderId={dragState?.hoverFolderId ?? null}
              dragHoverRowId={dragState?.hoverRowId ?? null}
              dragHoverEdge={dragState?.hoverEdge ?? null}
              onChangeColumnWidth={handleColumnWidthChange}
              onToggleSort={handleToggleSort}
              onFocusAnchor={(n) => setAnchorId(n.id)}
              onOpenFolder={handleSelectFolder}
              onOpenBookmarkBrowserMenu={(n) => setBrowserNode(n)}
              onOpenDetailsMenu={(n) => setInspectorNode(n)}
              onToggleBatchSelect={handleToggleBatchSelect}
              onPointerDragStart={handlePointerDragStart}
            />
          )}

          {/* Batch Selection Sticky Thumb Bar */}
          {(selectedIds.size > 0 || batchMode) && (
            <div
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-3 py-2"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="font-mono-tabular" style={{color: 'var(--accent)'}}>
                  {formatT(lang, 'selectedCount')}: {selectedIds.size}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = new Set(selectedIds);
                    displayedItems.forEach((it) => next.add(it.id));
                    setSelectedIds(next);
                  }}
                  className="min-h-[34px] rounded-xl border px-2.5 text-[11px] font-semibold"
                  style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}}
                >
                  {formatT(lang, 'selectAllInView')}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedIds.size > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setFolderPickerState({
                          open: true,
                          action: 'move',
                          targetIds: Array.from(selectedIds),
                        })
                      }
                      className="flex min-h-[38px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold"
                      style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
                      aria-label={formatT(lang, 'move')}
                      title={formatT(lang, 'move')}
                    >
                      <FolderInput className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setClipboard({mode: 'copy', ids: Array.from(selectedIds)});
                        showToast(formatT(lang, 'copy'));
                      }}
                      className="flex min-h-[38px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold"
                      style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
                      aria-label={formatT(lang, 'copy')}
                      title={formatT(lang, 'copy')}
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setClipboard({mode: 'cut', ids: Array.from(selectedIds)});
                        showToast(formatT(lang, 'cut'));
                      }}
                      className="flex min-h-[38px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold"
                      style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
                      aria-label={formatT(lang, 'cut')}
                      title={formatT(lang, 'cut')}
                    >
                      <Scissors className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchModalOpen(true)}
                      className="flex min-h-[38px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold"
                      style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
                      aria-label={formatT(lang, 'edit')}
                      title={formatT(lang, 'edit')}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTarget({ids: Array.from(selectedIds)})}
                      className="flex min-h-[38px] items-center justify-center rounded-xl border border-red-500/40 bg-red-500/10 px-2.5 text-xs font-semibold text-red-600 dark:text-red-400"
                      aria-label={formatT(lang, 'delete')}
                      title={formatT(lang, 'delete')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds(new Set());
                    setBatchMode(false);
                  }}
                  className="flex min-h-[38px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold"
                  style={{borderColor: 'var(--border-subtle)'}}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (<md) */}
      <nav
        className={`grid shrink-0 gap-1.5 border-t px-2 pt-1.5 pb-safe md:hidden ${
          clipboard ? 'grid-cols-4' : 'grid-cols-3'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setIsMobileTreeOpen(true)}
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium"
          style={{color: 'var(--text-main)'}}
        >
          <FolderTree className="h-5 w-5" style={{color: 'var(--accent)'}} />
          <span className="truncate">{formatT(lang, 'folders')}</span>
        </button>

        <button
          type="button"
          onClick={() => setIebModal({open: true, tab: 'import'})}
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium"
          style={{color: 'var(--text-main)'}}
        >
          <ArrowRightLeft className="h-5 w-5" style={{color: 'var(--accent)'}} />
          <span className="max-w-full truncate">{formatT(lang, 'importExport')}</span>
        </button>

        {clipboard && (
          <button
            type="button"
            onClick={() => void handlePaste(currentFolderId, anchorId)}
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold"
            style={{backgroundColor: 'var(--accent-soft)', color: 'var(--accent)'}}
          >
            <ClipboardPaste className="h-5 w-5" />
            <span className="truncate">
              {formatT(lang, 'paste')} ({clipboard.ids.length})
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            setAddEditState({
              open: true,
              mode: 'add',
              initialType: 'bookmark',
              editingNode: null,
              overrideAnchor: null,
            })
          }
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold"
          style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
        >
          <Plus className="h-5 w-5" />
          <span className="truncate">{formatT(lang, 'add')}</span>
        </button>
      </nav>

      {/* Mobile Slide-Over Folder Tree Drawer */}
      {isMobileTreeOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-sm md:hidden"
          onClick={() => {
            setIsMobileTreeOpen(false);
            setActiveShare(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`flex h-full w-[84%] max-w-[330px] flex-col rounded-r-3xl pb-safe shadow-2xl ${
              activeShare ? 'border-2 border-l-0' : 'border-r'
            }`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: activeShare ? 'var(--accent)' : 'var(--border-strong)',
              boxShadow: activeShare
                ? '0 0 0 3px var(--accent-soft), 0 0 28px var(--accent-soft), 0 20px 44px rgba(0, 0, 0, 0.35)'
                : undefined,
            }}
          >
            <div aria-hidden="true" className="shrink-0" style={{height: 'var(--safe-top)'}} />
            <div
              className="flex h-[54px] shrink-0 items-center justify-between border-b px-4"
              style={{
                borderColor: activeShare ? 'var(--accent)' : 'var(--border-subtle)',
                backgroundColor: activeShare ? 'var(--accent-soft)' : undefined,
              }}
            >
              <div className="min-w-0">
                <span className="block truncate text-sm font-bold">
                  {activeShare ? formatT(lang, 'sharePickFolderTitle') : formatT(lang, 'folders')}
                </span>
                {activeShare && (
                  <span className="block truncate text-[10px] font-medium" style={{color: 'var(--accent)'}}>
                    {formatT(lang, 'sharePickFolderHint')}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileTreeOpen(false);
                  setActiveShare(null);
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{color: 'var(--text-muted)'}}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {activeShare && (
              <div
                className="shrink-0 border-b px-4 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor:
                    shareDuplicates.length > 0 ? 'rgba(239, 68, 68, 0.35)' : 'var(--border-subtle)',
                }}
              >
                <div className="truncate text-xs font-bold">{activeShare.title}</div>
                <div className="font-mono-tabular truncate text-[10px]" style={{color: 'var(--text-muted)'}}>
                  {activeShare.url}
                </div>
                {shareDuplicates.length > 0 && (
                  <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-red-600 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-400">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[11px] font-bold">
                        {shareDuplicates.length > 1
                          ? formatT(lang, 'shareDuplicateCount', {n: shareDuplicates.length})
                          : formatT(lang, 'shareDuplicateBadge')}
                      </span>
                      {shareDuplicateFolderText && (
                        <span className="block truncate text-[10px] opacity-85">
                          {shareDuplicateFolderText}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="min-h-0 flex-1">
              <FolderTreePane
                index={index}
                lang={lang}
                currentFolderId={currentFolderId}
                selectedTagKey={selectedTag?.key ?? null}
                expandedFolders={expandedFolders}
                dragHoverFolderId={dragState?.hoverFolderId ?? null}
                onSelectFolder={handleSelectFolder}
                onSelectTag={handleSelectTag}
                onEditTag={setEditingTag}
                onToggleExpand={handleToggleExpand}
                uiScale={settings.uiScale}
                isDraggingItem={false}
                hideTagsTab={!!activeShare}
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating Touch Drag Card */}
      {dragState?.active && (
        <div
          className="drag-badge-enter pointer-events-none fixed z-[70] flex max-w-[280px] items-center gap-2.5 rounded-2xl border-2 px-3 py-2 shadow-2xl backdrop-blur-md"
          style={{
            left: dragState.x,
            top: dragState.y,
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-main)',
            borderColor: 'var(--accent)',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.28), 0 0 0 3px var(--accent-soft)',
          }}
        >
          {dragState.draggedIds.length > 1 ? (
            <span
              className="font-mono-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
            >
              {dragState.draggedIds.length}
            </span>
          ) : dragState.draggedType === 'separator' ? (
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <Minus className="h-4 w-4" />
            </span>
          ) : (
            <FaviconBadge
              type={dragState.draggedType}
              iconHash={dragState.draggedIconHash}
              isSpecialPlace={dragState.draggedSpecialPlace}
              size={18}
            />
          )}

          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold leading-tight">{dragState.label}</div>
            {dragState.hoverFolderId && (
              <div
                className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-semibold"
                style={{color: 'var(--accent)'}}
              >
                <Folder className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {formatT(lang, 'dropIntoFolder', {
                    title:
                      dragState.hoverFolderId === ROOT_ID
                        ? formatT(lang, 'allBookmarks')
                        : index.nodeMap.get(dragState.hoverFolderId)?.title || '',
                  })}
                </span>
              </div>
            )}
          </div>

          <GripHorizontal className="h-4 w-4 shrink-0 opacity-60" style={{color: 'var(--accent)'}} />
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className="pointer-events-none fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-xl border px-4 py-2 text-xs font-semibold shadow-lg"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent)',
            color: 'var(--text-main)',
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Modals & Sheets */}
      <InspectorSheet
        node={inspectorNode}
        index={index}
        lang={lang}
        onClose={() => setInspectorNode(null)}
        onOpenBrowser={(n) => setBrowserNode(n)}
        onOpenFolder={handleSelectFolder}
        onEdit={(n) =>
          setAddEditState({
            open: true,
            mode: 'edit',
            initialType: n.type,
            editingNode: n,
            overrideAnchor: null,
          })
        }
        onMove={(n) => setFolderPickerState({open: true, action: 'move', targetIds: [n.id]})}
        onCopy={(n) => {
          setClipboard({mode: 'copy', ids: [n.id]});
          showToast(formatT(lang, 'copy'));
        }}
        onCut={(n) => {
          setClipboard({mode: 'cut', ids: [n.id]});
          showToast(formatT(lang, 'cut'));
        }}
        onDelete={(n) =>
          setConfirmDeleteTarget({ids: [n.id], singleTitle: n.title || n.url || '───'})
        }
        onAddBelow={(anchor, type) => {
          setAnchorId(anchor.id);
          setAddEditState({
            open: true,
            mode: 'add',
            initialType: type,
            editingNode: null,
            overrideAnchor: anchor,
          });
        }}
      />

      <BrowserChooserModal
        node={browserNode}
        lang={lang}
        onClose={() => setBrowserNode(null)}
      />

      <AddEditModal
        isOpen={addEditState.open}
        mode={addEditState.mode}
        initialType={addEditState.initialType}
        editingNode={addEditState.editingNode}
        anchorNode={addEditState.prefill ? null : (addEditState.overrideAnchor ?? anchorNode)}
        prefill={addEditState.prefill ?? null}
        defaultPosition={addEditState.defaultPosition ?? 'below-selected'}
        nodes={nodes}
        index={index}
        lang={lang}
        onClose={() =>
          setAddEditState((s) => ({
            ...s,
            open: false,
            prefill: null,
            targetFolderId: null,
            defaultPosition: 'below-selected',
          }))
        }
        onSubmit={(payload) => void handleAddEditSubmit(payload)}
      />

      <FolderPickerModal
        isOpen={folderPickerState.open}
        index={index}
        lang={lang}
        excludedSubtreeIds={folderPickerState.targetIds}
        onClose={() => setFolderPickerState((s) => ({...s, open: false}))}
        onSelectTargetFolder={(fid) => {
          const targets = folderPickerState.targetIds;
          setFolderPickerState((s) => ({...s, open: false}));
          void moveNodesIntoFolder(targets, fid);
        }}
      />

      <ImportExportBackupModal
        isOpen={iebModal.open}
        initialTab={iebModal.tab}
        lang={lang}
        hasData={nodes.length > 0}
        isBusy={isBusy}
        progressPercent={progressPercent}
        progressProcessed={progressProcessed}
        lastImportReport={lastImportReport}
        conflictReport={conflictReport}
        onClose={() => setIebModal((s) => ({...s, open: false}))}
        onImportFile={(file, mode) => void handleImportFile(file, mode)}
        onAnalyzeExport={(target) => void handleAnalyzeExport(target)}
        onRunExport={(target, opts) => void handleRunExport(target, opts)}
        onExportBackup={() => void handleExportBackup()}
        onImportBackupFile={(file, mode) => void handleImportFile(file, mode)}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onClearDatabase={() => void handleClearDatabase()}
      />

      <BatchEditModal
        isOpen={batchModalOpen}
        selectedCount={selectedIds.size}
        lang={lang}
        onClose={() => setBatchModalOpen(false)}
        onApplyTags={(addT, remT) => void handleBatchTagsUpdate(addT, remT)}
      />

      <TagEditModal
        tag={editingTag}
        existingTagKeys={existingTagKeys}
        lang={lang}
        onClose={() => setEditingTag(null)}
        onRenameTag={(oldKey, nextNames) => void handleRenameTag(oldKey, nextNames)}
        onDeleteTag={(tagKey) => void handleDeleteTag(tagKey)}
      />

      {/* Delete Confirm Modal (Single or Batch) */}
      {confirmDeleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setConfirmDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-main)',
            }}
          >
            <h3 className="text-base font-bold">{formatT(lang, 'delete')}</h3>
            <p className="mt-2 text-xs leading-relaxed" style={{color: 'var(--text-muted)'}}>
              {formatT(lang, 'deleteSelectedConfirm', {n: confirmDeleteTarget.ids.length})}
              {confirmDeleteTarget.singleTitle && (
                <>
                  <br />
                  <strong className="mt-1 block truncate" style={{color: 'var(--text-main)'}}>
                    {confirmDeleteTarget.singleTitle}
                  </strong>
                </>
              )}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
              >
                {formatT(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const ids = confirmDeleteTarget.ids;
                  setConfirmDeleteTarget(null);
                  void handleDeleteIds(ids);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-red-600 text-xs font-semibold text-white"
              >
                {formatT(lang, 'delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
