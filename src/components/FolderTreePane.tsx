import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, ChevronRight, Folder, FolderHeart, Search, X} from 'lucide-react';
import {ROOT_ID, type Language} from '../types/bookmarks';
import {formatT} from '../utils/i18n';
import {flattenFolderTree, type TreeIndex} from '../utils/treeIndex';

interface Props {
  index: TreeIndex;
  lang: Language;
  currentFolderId: string;
  expandedFolders: Set<string>;
  dragHoverFolderId: string | null;
  onSelectFolder: (folderId: string) => void;
  onToggleExpand: (folderId: string) => void;
  onDropIntoFolder?: (folderId: string) => void;
  onDragHoverFolder?: (folderId: string | null) => void;
  uiScale: number;
  isDraggingItem: boolean;
}

export const FolderTreePane: React.FC<Props> = ({
  index,
  lang,
  currentFolderId,
  expandedFolders,
  dragHoverFolderId,
  onSelectFolder,
  onToggleExpand,
  onDropIntoFolder,
  onDragHoverFolder,
  uiScale,
  isDraggingItem,
}) => {
  const [treeFilter, setTreeFilter] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(500);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const syncHeight = () => {
      if (el.clientHeight > 0) setViewportH(el.clientHeight);
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const flatFolders = useMemo(
    () => flattenFolderTree(index, expandedFolders, treeFilter),
    [index, expandedFolders, treeFilter]
  );

  const rowHeight = Math.max(44, Math.round(44 * uiScale));
  const totalHeight = flatFolders.length * rowHeight;
  const overscan = 6;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const endIdx = Math.min(
    flatFolders.length,
    Math.ceil((scrollTop + viewportH) / rowHeight) + overscan
  );
  const visibleSlice = flatFolders.slice(startIdx, endIdx);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Tree filter input */}
      <div className="border-b p-2" style={{borderColor: 'var(--border-subtle)'}}>
        <div
          className="flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Search className="h-4 w-4 shrink-0" style={{color: 'var(--text-muted)'}} />
          <input
            type="text"
            value={treeFilter}
            onChange={(e) => setTreeFilter(e.target.value)}
            placeholder={`${formatT(lang, 'folders')}...`}
            className="w-full bg-transparent text-xs outline-none"
            style={{color: 'var(--text-main)'}}
          />
          {treeFilter && (
            <button
              type="button"
              onClick={() => setTreeFilter('')}
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{color: 'var(--text-muted)'}}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Root "All Bookmarks" row */}
      <div className="px-2 pt-2">
        <button
          type="button"
          data-drop-folder-id={ROOT_ID}
          onClick={() => onSelectFolder(ROOT_ID)}
          onDragOver={(e) => {
            if (!isDraggingItem) return;
            e.preventDefault();
            onDragHoverFolder?.(ROOT_ID);
          }}
          onDrop={(e) => {
            e.preventDefault();
            onDropIntoFolder?.(ROOT_ID);
          }}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition-colors"
          style={{
            backgroundColor:
              dragHoverFolderId === ROOT_ID
                ? 'var(--accent-soft)'
                : currentFolderId === ROOT_ID
                ? 'var(--row-selected)'
                : 'transparent',
            borderColor:
              dragHoverFolderId === ROOT_ID || currentFolderId === ROOT_ID
                ? 'var(--accent)'
                : 'transparent',
            color: 'var(--text-main)',
          }}
        >
          <span className="flex items-center gap-2 truncate">
            <FolderHeart className="h-4 w-4 shrink-0" style={{color: 'var(--accent)'}} />
            <span className="truncate">{formatT(lang, 'allBookmarks')}</span>
          </span>
          <span className="font-mono-tabular text-[11px]" style={{color: 'var(--text-muted)'}}>
            {index.totalBookmarks.toLocaleString()}
          </span>
        </button>
      </div>

      {/* Virtualized Folder List */}
      <div
        data-tree-scroll="true"
        ref={scrollRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto px-2 py-1"
      >
        <div className="relative w-full" style={{height: totalHeight}}>
          {visibleSlice.map((folder, i) => {
            const actualIndex = startIdx + i;
            const isSelected = currentFolderId === folder.id;
            const isDropTarget = dragHoverFolderId === folder.id;
            return (
              <div
                key={folder.id}
                data-drop-folder-id={folder.id}
                onDragOver={(e) => {
                  if (!isDraggingItem) return;
                  e.preventDefault();
                  onDragHoverFolder?.(folder.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  onDropIntoFolder?.(folder.id);
                }}
                style={{
                  position: 'absolute',
                  top: actualIndex * rowHeight,
                  left: 0,
                  right: 0,
                  height: rowHeight,
                  paddingLeft: Math.min(folder.depth * 14, 98),
                }}
                className="flex items-center"
              >
                <div
                  className="flex h-[40px] w-full items-center gap-1 rounded-xl border pr-2 transition-colors"
                  style={{
                    backgroundColor: isDropTarget
                      ? 'var(--accent-soft)'
                      : isSelected
                      ? 'var(--row-selected)'
                      : 'transparent',
                    borderColor: isDropTarget || isSelected ? 'var(--accent)' : 'transparent',
                  }}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (folder.hasChildren) onToggleExpand(folder.id);
                      else onSelectFolder(folder.id);
                    }}
                    className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{color: 'var(--text-muted)'}}
                    aria-label="Toggle folder"
                  >
                    {folder.hasChildren ? (
                      folder.isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full opacity-40" style={{backgroundColor: 'var(--text-muted)'}} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectFolder(folder.id)}
                    className="flex h-10 min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Folder
                        className="h-4 w-4 shrink-0"
                        style={{color: isSelected ? 'var(--accent)' : 'var(--text-muted)'}}
                      />
                      <span
                        className="truncate text-xs font-medium"
                        style={{color: 'var(--text-main)'}}
                      >
                        {folder.title}
                      </span>
                    </span>
                    <span
                      className="font-mono-tabular shrink-0 text-[11px]"
                      style={{color: 'var(--text-muted)'}}
                    >
                      {folder.bookmarkCount}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
