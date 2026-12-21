import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  ExternalLink,
  FolderInput,
  MoreVertical,
} from 'lucide-react';
import {
  type BookmarkNode,
  type ColumnId,
  type Language,
  type SortDirection,
  type SortField,
} from '../types/bookmarks';
import {extractDomain, formatTimestamp} from '../utils/browserLaunch';
import {formatT} from '../utils/i18n';
import {getFolderPathString, type TreeIndex} from '../utils/treeIndex';
import {FaviconBadge} from './FaviconBadge';

interface Props {
  items: BookmarkNode[];
  index: TreeIndex;
  lang: Language;
  uiScale: number;
  visibleColumns: ColumnId[];
  columnWidths: Record<ColumnId, number>;
  sortField: SortField;
  sortDirection: SortDirection;
  anchorId: string | null;
  selectedIds: Set<string>;
  batchMode: boolean;
  isSearchActive: boolean;
  scrollRestoreKey: string;
  scrollRestoreTopRef: React.MutableRefObject<number | null>;
  scrollContainerRef?: React.MutableRefObject<HTMLDivElement | null>;
  isDraggingItem: boolean;
  dragOriginId?: string | null;
  draggedIds: string[];
  dragHoverFolderId: string | null;
  dragHoverRowId: string | null;
  dragHoverEdge: 'before' | 'after' | null;
  onChangeColumnWidth: (col: ColumnId, newWidth: number) => void;
  onToggleSort: (field: SortField) => void;
  onFocusAnchor: (node: BookmarkNode) => void;
  onOpenFolder: (folderId: string) => void;
  onOpenBookmarkBrowserMenu: (node: BookmarkNode) => void;
  onOpenDetailsMenu: (node: BookmarkNode) => void;
  onToggleBatchSelect: (id: string, shiftKey?: boolean) => void;
  onPointerDragStart: (node: BookmarkNode, clientX: number, clientY: number) => void;
}

const COLUMN_LABEL_KEY: Record<ColumnId, Parameters<typeof formatT>[1]> = {
  title: 'colTitle',
  url: 'colUrl',
  addDate: 'colAddDate',
  lastModified: 'colLastModified',
  tags: 'colTags',
  keyword: 'colKeyword',
  charset: 'colCharset',
  folder: 'colFolder',
};

const SORTABLE_COLUMNS: Partial<Record<ColumnId, SortField>> = {
  title: 'title',
  url: 'url',
  addDate: 'addDate',
  lastModified: 'lastModified',
  tags: 'tags',
  keyword: 'keyword',
  charset: 'charset',
};

export const BookmarkListTable: React.FC<Props> = ({
  items,
  index,
  lang,
  uiScale,
  visibleColumns,
  columnWidths,
  sortField,
  sortDirection,
  anchorId,
  selectedIds,
  batchMode,
  isSearchActive,
  scrollRestoreKey,
  scrollRestoreTopRef,
  scrollContainerRef,
  isDraggingItem,
  dragOriginId = null,
  draggedIds,
  dragHoverFolderId,
  dragHoverRowId,
  dragHoverEdge,
  onChangeColumnWidth,
  onToggleSort,
  onFocusAnchor,
  onOpenFolder,
  onOpenBookmarkBrowserMenu,
  onOpenDetailsMenu,
  onToggleBatchSelect,
  onPointerDragStart,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const setContainerRef = useCallback(
    (node: HTMLDivElement | null) => {
      containerRef.current = node;
      if (scrollContainerRef) {
        scrollContainerRef.current = node;
      }
    },
    [scrollContainerRef]
  );
  const [scrollTop, setScrollTop] = useState(0);
  const [containerSize, setContainerSize] = useState({width: 390, height: 600});
  const [viewportMinSide, setViewportMinSide] = useState(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth, window.innerHeight) : 390
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setContainerSize({width: el.clientWidth, height: el.clientHeight});
      setViewportMinSide(Math.min(window.innerWidth, window.innerHeight));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  // Completely disable columns on smartphones in any orientation (portrait or landscape)
  const isSmartphone = viewportMinSide < 600;
  const isMultiColumnMode = !isSmartphone && containerSize.width >= 440;
  const rowHeight = useMemo(() => {
    const base = isMultiColumnMode ? 48 : 58;
    return Math.max(isMultiColumnMode ? 44 : 52, Math.round(base * uiScale));
  }, [isMultiColumnMode, uiScale]);

  const totalHeight = items.length * rowHeight;
  const overscan = 8;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const endIdx = Math.min(
    items.length,
    Math.ceil((scrollTop + containerSize.height) / rowHeight) + overscan
  );
  const visibleSlice = items.slice(startIdx, endIdx);

  // Keep the originating touch/pointer row mounted while dragging so scrolling past overscan
  // never detaches the active EventTarget from the DOM (which would trigger pointercancel).
  const renderedRows = useMemo(() => {
    const rows = visibleSlice.map((node, i) => ({node, actualIdx: startIdx + i}));
    if (isDraggingItem && dragOriginId) {
      const originIdx = items.findIndex((n) => n.id === dragOriginId);
      if (originIdx !== -1 && (originIdx < startIdx || originIdx >= endIdx)) {
        rows.push({node: items[originIdx], actualIdx: originIdx});
      }
    }
    return rows;
  }, [visibleSlice, startIdx, endIdx, isDraggingItem, dragOriginId, items]);

  // Column resize drag state (live local preview -> commit to settings/IDB on release)
  const resizeStateRef = useRef<{
    col: ColumnId;
    startX: number;
    startW: number;
    currentW: number;
    rafId: number;
  } | null>(null);
  const [resizingCol, setResizingCol] = useState<{col: ColumnId; width: number} | null>(null);

  const effectiveWidths = useMemo(() => {
    if (!resizingCol) return columnWidths;
    return {...columnWidths, [resizingCol.col]: resizingCol.width};
  }, [columnWidths, resizingCol]);

  const totalColsWidth = useMemo(() => {
    const colsSum = visibleColumns.reduce((acc, col) => acc + (effectiveWidths[col] ?? 150), 0);
    return Math.max(containerSize.width, colsSum + 88);
  }, [visibleColumns, effectiveWidths, containerSize.width]);

  // Long-press on row starts Drag-and-Drop (details open strictly via right '⋮' button)
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{x: number; y: number; curX: number; curY: number; startedDrag: boolean} | null>(null);
  const isDraggingRef = useRef(isDraggingItem);
  isDraggingRef.current = isDraggingItem;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      if (isDraggingRef.current && e.cancelable) {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', onTouchMove, {passive: false});
    return () => {
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleRowPointerDown = (node: BookmarkNode, e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearLongPress();
    pressOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      startedDrag: false,
    };
    longPressTimerRef.current = window.setTimeout(() => {
      const origin = pressOriginRef.current;
      if (!origin) return;
      origin.startedDrag = true;
      isDraggingRef.current = true;
      if (navigator.vibrate) navigator.vibrate(20);
      onPointerDragStart(node, origin.curX, origin.curY);
    }, 280);
  };

  const handleRowPointerMove = (e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    const orig = pressOriginRef.current;
    if (!orig || orig.startedDrag) return;
    orig.curX = e.clientX;
    orig.curY = e.clientY;
    if (Math.hypot(e.clientX - orig.x, e.clientY - orig.y) > 6) {
      clearLongPress();
    }
  };

  const handleRowPointerUpOrCancel = (e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    clearLongPress();
    if (!isDraggingItem) {
      isDraggingRef.current = false;
    }
  };

  const handleResizeStart = (col: ColumnId, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const startW = effectiveWidths[col] ?? 150;
    resizeStateRef.current = {
      col,
      startX: e.clientX,
      startW,
      currentW: startW,
      rafId: 0,
    };
    setResizingCol({col, width: startW});
  };

  const handleResizeMove = (e: React.PointerEvent) => {
    const st = resizeStateRef.current;
    if (!st) return;
    const nextW = Math.round(Math.max(85, Math.min(620, st.startW + (e.clientX - st.startX))));
    if (nextW === st.currentW) return;
    st.currentW = nextW;
    if (!st.rafId) {
      st.rafId = window.requestAnimationFrame(() => {
        const cur = resizeStateRef.current;
        if (!cur) return;
        cur.rafId = 0;
        setResizingCol({col: cur.col, width: cur.currentW});
      });
    }
  };

  const handleResizeEnd = (e: React.PointerEvent) => {
    const st = resizeStateRef.current;
    if (!st) return;
    if (st.rafId) window.cancelAnimationFrame(st.rafId);
    resizeStateRef.current = null;
    setResizingCol(null);
    onChangeColumnWidth(st.col, st.currentW);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const rootLabel = formatT(lang, 'allBookmarks');

  const draggedIdSet = useMemo(() => new Set(draggedIds), [draggedIds]);

  // Compute drop gap slot and insertion line Y position within currently rendered slice (O(visible))
  const dropGapSlot = useMemo(() => {
    if (!isDraggingItem || !dragHoverRowId || !dragHoverEdge) return -1;
    const hit = renderedRows.find((r) => r.node.id === dragHoverRowId);
    if (!hit) return -1;
    return dragHoverEdge === 'before' ? hit.actualIdx : hit.actualIdx + 1;
  }, [isDraggingItem, dragHoverRowId, dragHoverEdge, renderedRows]);

  const insertionLineTop = useMemo(() => {
    if (dropGapSlot === -1) return null;
    return dropGapSlot * rowHeight;
  }, [dropGapSlot, rowHeight]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const target = scrollRestoreTopRef.current;
    if (target === null) return;
    scrollRestoreTopRef.current = null;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const clamped = Math.max(0, Math.min(target, maxScroll));
    el.scrollTop = clamped;
    setScrollTop(el.scrollTop);
  }, [scrollRestoreKey, items.length, scrollRestoreTopRef]);

  return (
    <div
      ref={setContainerRef}
      data-list-scroll="true"
      onScroll={(e) => {
        if (!isDraggingRef.current) {
          clearLongPress();
        }
        setScrollTop(e.currentTarget.scrollTop);
      }}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        touchAction: isDraggingItem ? 'none' : isMultiColumnMode ? 'pan-x pan-y' : 'pan-y',
        WebkitTouchCallout: 'none',
      }}
      className="relative flex-1 overflow-auto overscroll-contain"
    >
      {/* Multi-column sticky header on tablets & landscape */}
      {isMultiColumnMode && (
        <div
          data-sticky-header="true"
          className="sticky top-0 z-20 flex h-10 items-center border-b text-xs font-semibold select-none"
          style={{
            width: totalColsWidth,
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {visibleColumns.map((col) => {
            const w = effectiveWidths[col] ?? 150;
            const sortableField = SORTABLE_COLUMNS[col];
            const isSorted = sortableField && sortField === sortableField;
            const isResizingThis = resizingCol?.col === col;
            return (
              <div
                key={col}
                style={{width: w}}
                className="relative flex h-full shrink-0 items-center justify-between pr-1 pl-3"
              >
                <button
                  type="button"
                  disabled={!sortableField}
                  onClick={() => sortableField && onToggleSort(sortableField)}
                  className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <span className="truncate">{formatT(lang, COLUMN_LABEL_KEY[col])}</span>
                  {isSorted &&
                    (sortDirection === 'asc' ? (
                      <ArrowUp className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--accent)'}} />
                    ) : (
                      <ArrowDown className="h-3.5 w-3.5 shrink-0" style={{color: 'var(--accent)'}} />
                    ))}
                </button>

                <div
                  role="separator"
                  aria-orientation="vertical"
                  onPointerDown={(e) => handleResizeStart(col, e)}
                  onPointerMove={handleResizeMove}
                  onPointerUp={handleResizeEnd}
                  onPointerCancel={handleResizeEnd}
                  className="-mr-1.5 flex h-full w-7 cursor-col-resize touch-none items-center justify-center"
                >
                  <span
                    className="h-5 w-[2px] rounded-full transition-colors"
                    style={{
                      backgroundColor: isResizingThis ? 'var(--accent)' : 'var(--border-strong)',
                    }}
                  />
                </div>
              </div>
            );
          })}
          <div className="ml-auto w-[84px] shrink-0 pr-2 text-right font-mono-tabular text-[11px]">
            {items.length.toLocaleString()}
          </div>
        </div>
      )}

      {/* Virtualized Rows Container */}
      <div
        data-rows-container="true"
        className="relative"
        style={{
          height: totalHeight + 12,
          width: isMultiColumnMode ? totalColsWidth : '100%',
        }}
      >
        {renderedRows.map(({node, actualIdx}) => {
          const isAnchored = anchorId === node.id;
          const isChecked = selectedIds.has(node.id);
          const isDraggedSource = isDraggingItem && draggedIdSet.has(node.id);
          const isDropFolderHighlight = isDraggingItem && dragHoverFolderId === node.id;
          const isHighlighted = isChecked || isAnchored || isDropFolderHighlight;

          let yShift = 0;
          if (isDraggingItem && dropGapSlot !== -1) {
            if (actualIdx === dropGapSlot - 1) yShift = -5;
            else if (actualIdx === dropGapSlot) yShift = 5;
            else if (actualIdx < dropGapSlot) yShift = -2;
            else yShift = 2;
          }

          const rowScale = isDraggedSource ? 0.97 : isDropFolderHighlight ? 1.015 : 1;
          const rowOpacity = isDraggedSource ? 0.32 : 1;
          const dragTransition = isDraggingItem
            ? 'transform 170ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease, background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease'
            : undefined;

          if (node.type === 'separator') {
            return (
              <div
                key={node.id}
                data-drop-row-id={node.id}
                data-row-index={actualIdx}
                data-node-type="separator"
                onPointerDown={(e) => handleRowPointerDown(node, e)}
                onPointerMove={handleRowPointerMove}
                onPointerUp={handleRowPointerUpOrCancel}
                onPointerCancel={handleRowPointerUpOrCancel}
                onContextMenu={(e) => e.preventDefault()}
                onClick={(e) => {
                  if (pressOriginRef.current?.startedDrag) return;
                  if (batchMode) onToggleBatchSelect(node.id, e.shiftKey);
                  else onFocusAnchor(node);
                }}
                style={{
                  position: 'absolute',
                  top: actualIdx * rowHeight + 3,
                  left: 6,
                  right: 6,
                  height: rowHeight - 6,
                  backgroundColor: isHighlighted ? 'var(--row-selected)' : 'transparent',
                  borderColor: isDraggedSource
                    ? 'var(--accent)'
                    : isHighlighted
                    ? 'var(--accent)'
                    : 'transparent',
                  borderStyle: isDraggedSource ? 'dashed' : 'solid',
                  transform: `translate3d(0, ${yShift}px, 0) scale(${rowScale})`,
                  opacity: rowOpacity,
                  transition: dragTransition,
                  WebkitTouchCallout: 'none',
                  WebkitUserSelect: 'none',
                }}
                className="flex cursor-pointer items-center gap-2 overflow-hidden rounded-xl border pr-1 pl-2 transition-colors select-none"
              >
                {batchMode && isChecked && (
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                    style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}

                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className="h-[1px] flex-1" style={{backgroundColor: 'var(--border-strong)'}} />
                  <span className="shrink-0 text-[11px] font-medium" style={{color: 'var(--text-muted)'}}>
                    {formatT(lang, 'separatorLine')}
                  </span>
                  <div className="h-[1px] flex-1" style={{backgroundColor: 'var(--border-strong)'}} />
                </div>

                {/* Aligned right action slot matching folders & bookmarks */}
                <div className="flex shrink-0 items-center justify-end">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDetailsMenu(node);
                    }}
                    className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{color: 'var(--text-muted)'}}
                    aria-label={formatT(lang, 'inspectorTitle')}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={node.id}
              data-drop-row-id={node.id}
              data-drop-folder-id={node.type === 'folder' ? node.id : undefined}
              data-row-index={actualIdx}
              data-node-type={node.type}
              onPointerDown={(e) => handleRowPointerDown(node, e)}
              onPointerMove={handleRowPointerMove}
              onPointerUp={handleRowPointerUpOrCancel}
              onPointerCancel={handleRowPointerUpOrCancel}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (pressOriginRef.current?.startedDrag) return;
                if (batchMode) {
                  onToggleBatchSelect(node.id, e.shiftKey);
                  return;
                }
                if (node.type === 'folder') {
                  onFocusAnchor(node);
                  onOpenFolder(node.id);
                } else {
                  onFocusAnchor(node);
                }
              }}
              onDoubleClick={() => {
                if (node.type === 'bookmark') onOpenBookmarkBrowserMenu(node);
              }}
              style={{
                position: 'absolute',
                top: actualIdx * rowHeight + 2,
                left: 6,
                right: 6,
                height: rowHeight - 4,
                backgroundColor: isDropFolderHighlight
                  ? 'var(--accent-soft)'
                  : isHighlighted
                  ? 'var(--row-selected)'
                  : 'var(--bg-elevated)',
                borderColor: isDraggedSource
                  ? 'var(--accent)'
                  : isHighlighted
                  ? 'var(--accent)'
                  : 'var(--border-subtle)',
                borderStyle: isDraggedSource ? 'dashed' : 'solid',
                boxShadow: isDropFolderHighlight
                  ? '0 0 0 2px var(--accent-soft), 0 6px 16px rgba(0, 0, 0, 0.14)'
                  : undefined,
                transform: `translate3d(0, ${yShift}px, 0) scale(${rowScale})`,
                opacity: rowOpacity,
                transition: dragTransition,
                WebkitTouchCallout: 'none',
                WebkitUserSelect: 'none',
              }}
              className="flex cursor-pointer items-center overflow-hidden rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors select-none dark:shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
            >
              {isMultiColumnMode ? (
                <>
                  {visibleColumns.map((col, colIdx) => {
                    const w = effectiveWidths[col] ?? 150;
                    if (col === 'title') {
                      return (
                        <div
                          key={col}
                          style={{width: w}}
                          className="flex shrink-0 items-center gap-2 overflow-hidden px-2.5"
                        >
                          {batchMode && isChecked ? (
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
                            >
                              <Check className="h-4 w-4" />
                            </span>
                          ) : (
                            <FaviconBadge
                              type={node.type}
                              iconHash={node.iconHash}
                              isSpecialPlace={node.isSpecialPlace}
                              size={18}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className="truncate text-sm font-medium"
                              style={{color: 'var(--text-main)'}}
                            >
                              {node.title || node.url || '(untitled)'}
                            </div>
                          </div>
                          {node.type === 'folder' && (
                            <span
                              className="font-mono-tabular shrink-0 text-xs"
                              style={{color: 'var(--text-muted)'}}
                            >
                              {index.subtreeBookmarkCount.get(node.id) ?? 0}
                            </span>
                          )}
                        </div>
                      );
                    }
                    if (col === 'url') {
                      return (
                        <div
                          key={col}
                          style={{width: w, color: 'var(--text-muted)'}}
                          className="font-mono-tabular shrink-0 truncate px-2 text-xs"
                        >
                          {colIdx === 0 && batchMode && isChecked ? '✓ ' : ''}
                          {node.type === 'folder' ? '—' : node.url || '—'}
                        </div>
                      );
                    }
                    if (col === 'addDate') {
                      return (
                        <div
                          key={col}
                          style={{width: w, color: 'var(--text-muted)'}}
                          className="font-mono-tabular shrink-0 truncate px-2 text-xs"
                        >
                          {formatTimestamp(node.addDate, lang)}
                        </div>
                      );
                    }
                    if (col === 'lastModified') {
                      return (
                        <div
                          key={col}
                          style={{width: w, color: 'var(--text-muted)'}}
                          className="font-mono-tabular shrink-0 truncate px-2 text-xs"
                        >
                          {formatTimestamp(node.lastModified, lang)}
                        </div>
                      );
                    }
                    if (col === 'tags') {
                      return (
                        <div
                          key={col}
                          style={{width: w, color: 'var(--accent)'}}
                          className="shrink-0 truncate px-2 text-xs font-medium"
                        >
                          {node.tags?.length ? node.tags.join(', ') : '—'}
                        </div>
                      );
                    }
                    if (col === 'keyword') {
                      return (
                        <div
                          key={col}
                          style={{width: w, color: 'var(--text-muted)'}}
                          className="font-mono-tabular shrink-0 truncate px-2 text-xs"
                        >
                          {node.keyword || '—'}
                        </div>
                      );
                    }
                    if (col === 'charset') {
                      return (
                        <div
                          key={col}
                          style={{width: w, color: 'var(--text-muted)'}}
                          className="font-mono-tabular shrink-0 truncate px-2 text-xs"
                        >
                          {node.charset || '—'}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={col}
                        style={{width: w, color: 'var(--text-muted)'}}
                        className="shrink-0 truncate px-2 text-xs"
                      >
                        {getFolderPathString(index, node.parentId, rootLabel)}
                      </div>
                    );
                  })}

                  {/* Flush right action slot */}
                  <div className="ml-auto flex w-[80px] shrink-0 items-center justify-end gap-0.5 pr-1">
                    {node.type === 'bookmark' ? (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenBookmarkBrowserMenu(node);
                        }}
                        className="flex h-10 w-9 items-center justify-center rounded-xl"
                        style={{color: 'var(--accent)'}}
                        aria-label={formatT(lang, 'openInBrowser')}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </button>
                    ) : (
                      <span className="flex h-10 w-9 items-center justify-center" style={{color: 'var(--text-muted)'}}>
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    )}
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetailsMenu(node);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{color: 'var(--text-muted)'}}
                      aria-label={formatT(lang, 'inspectorTitle')}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                /* Portrait Smartphone: Maximum space for Title & URL, flush right ⋮ identical on folders & bookmarks */
                <div className="flex min-w-0 flex-1 items-center gap-2 pr-1 pl-2">
                  {batchMode && isChecked ? (
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
                    >
                      <Check className="h-4 w-4" />
                    </span>
                  ) : (
                    <FaviconBadge
                      type={node.type}
                      iconHash={node.iconHash}
                      isSpecialPlace={node.isSpecialPlace}
                      size={18}
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-sm font-medium leading-tight"
                      style={{color: 'var(--text-main)'}}
                    >
                      {node.title || node.url || '(untitled)'}
                    </div>
                    <div
                      className="mt-0.5 flex items-center gap-1.5 truncate text-[11px]"
                      style={{color: 'var(--text-muted)'}}
                    >
                      {node.type === 'folder' ? (
                        <span className="font-mono-tabular">
                          {index.subtreeBookmarkCount.get(node.id) ?? 0} {formatT(lang, 'itemsInside')}
                        </span>
                      ) : (
                        <span className="font-mono-tabular truncate">{extractDomain(node.url)}</span>
                      )}
                      {node.tags && node.tags.length > 0 && (
                        <span className="shrink-0 font-medium" style={{color: 'var(--accent)'}}>
                          • {node.tags.join(', ')}
                        </span>
                      )}
                      {isSearchActive && (
                        <span className="flex shrink-0 items-center gap-0.5 opacity-80">
                          <FolderInput className="h-3 w-3 shrink-0" />
                          {getFolderPathString(index, node.parentId, rootLabel)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Identical flush right controls for both folders and bookmarks */}
                  <div className="flex shrink-0 items-center">
                    {node.type === 'folder' ? (
                      <span
                        className="flex h-10 w-8 items-center justify-center"
                        style={{color: 'var(--text-muted)'}}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenBookmarkBrowserMenu(node);
                        }}
                        className="flex h-10 w-8 items-center justify-center rounded-xl"
                        style={{color: 'var(--accent)'}}
                        aria-label={formatT(lang, 'openInBrowser')}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetailsMenu(node);
                      }}
                      className="flex h-10 w-9 items-center justify-center rounded-xl"
                      style={{color: 'var(--text-muted)'}}
                      aria-label={formatT(lang, 'inspectorTitle')}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Insertion Line Indicator between rows when dragging */}
        {insertionLineTop !== null && (
          <div
            className="pointer-events-none absolute right-2 left-2 z-30 flex items-center"
            style={{
              top: insertionLineTop - 2,
              transition: 'top 130ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-white dark:border-stone-900"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 8px var(--accent)',
              }}
            />
            <div
              className="h-[3px] flex-1 rounded-full"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 8px var(--accent)',
              }}
            />
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-white dark:border-stone-900"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 8px var(--accent)',
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
