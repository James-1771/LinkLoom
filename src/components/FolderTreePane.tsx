import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderHeart,
  FolderTree,
  Pencil,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {ROOT_ID, type Language} from '../types/bookmarks';
import {formatT} from '../utils/i18n';
import {flattenFolderTree, type TagSummary, type TreeIndex} from '../utils/treeIndex';

interface Props {
  index: TreeIndex;
  lang: Language;
  currentFolderId: string;
  selectedTagKey: string | null;
  expandedFolders: Set<string>;
  dragHoverFolderId: string | null;
  onSelectFolder: (folderId: string) => void;
  onSelectTag: (tag: TagSummary) => void;
  onEditTag: (tag: TagSummary) => void;
  onToggleExpand: (folderId: string) => void;
  onDropIntoFolder?: (folderId: string) => void;
  onDragHoverFolder?: (folderId: string | null) => void;
  uiScale: number;
  isDraggingItem: boolean;
  hideTagsTab?: boolean;
}

export const FolderTreePane: React.FC<Props> = ({
  index,
  lang,
  currentFolderId,
  selectedTagKey,
  expandedFolders,
  dragHoverFolderId,
  onSelectFolder,
  onSelectTag,
  onEditTag,
  onToggleExpand,
  onDropIntoFolder,
  onDragHoverFolder,
  uiScale,
  isDraggingItem,
  hideTagsTab = false,
}) => {
  const [subTab, setSubTab] = useState<'folders' | 'tags'>(() =>
    selectedTagKey && !hideTagsTab ? 'tags' : 'folders'
  );
  const [treeFilter, setTreeFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const tagScrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [tagScrollTop, setTagScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(500);

  const effectiveTab = hideTagsTab || isDraggingItem ? 'folders' : subTab;

  useEffect(() => {
    const el = effectiveTab === 'folders' ? scrollRef.current : tagScrollRef.current;
    if (!el) return;
    const syncHeight = () => {
      if (el.clientHeight > 0) setViewportH(el.clientHeight);
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [effectiveTab]);

  const flatFolders = useMemo(
    () => flattenFolderTree(index, expandedFolders, treeFilter),
    [index, expandedFolders, treeFilter]
  );

  const filteredTags = useMemo(() => {
    const q = tagFilter.trim().toLowerCase();
    if (!q) return index.tagSummaries;
    return index.tagSummaries.filter((t) => t.key.includes(q));
  }, [index.tagSummaries, tagFilter]);

  const rowHeight = Math.max(44, Math.round(44 * uiScale));
  const overscan = 6;

  const totalHeight = flatFolders.length * rowHeight;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const endIdx = Math.min(
    flatFolders.length,
    Math.ceil((scrollTop + viewportH) / rowHeight) + overscan
  );
  const visibleSlice = flatFolders.slice(startIdx, endIdx);

  const totalTagHeight = filteredTags.length * rowHeight;
  const tagStartIdx = Math.max(0, Math.floor(tagScrollTop / rowHeight) - overscan);
  const tagEndIdx = Math.min(
    filteredTags.length,
    Math.ceil((tagScrollTop + viewportH) / rowHeight) + overscan
  );
  const visibleTagsSlice = filteredTags.slice(tagStartIdx, tagEndIdx);

  const activeFilter = effectiveTab === 'folders' ? treeFilter : tagFilter;
  const setActiveFilter = effectiveTab === 'folders' ? setTreeFilter : setTagFilter;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Subsection Switcher: Folders vs Tags */}
      {!hideTagsTab && (
        <div
          className="grid grid-cols-2 gap-1.5 border-b p-2"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <button
            type="button"
            onClick={() => setSubTab('folders')}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor:
                effectiveTab === 'folders' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
              borderColor:
                effectiveTab === 'folders' ? 'var(--accent)' : 'var(--border-subtle)',
              color: effectiveTab === 'folders' ? 'var(--accent)' : 'var(--text-main)',
            }}
          >
            <FolderTree className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{formatT(lang, 'folders')}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('tags')}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor:
                effectiveTab === 'tags' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
              borderColor: effectiveTab === 'tags' ? 'var(--accent)' : 'var(--border-subtle)',
              color: effectiveTab === 'tags' ? 'var(--accent)' : 'var(--text-main)',
            }}
          >
            <Tag className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{formatT(lang, 'tagsTab')}</span>
            <span
              className="font-mono-tabular rounded-md px-1 text-[10px]"
              style={{
                backgroundColor:
                  effectiveTab === 'tags' ? 'var(--bg-surface)' : 'var(--bg-surface)',
                color: effectiveTab === 'tags' ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {index.tagSummaries.length}
            </span>
          </button>
        </div>
      )}

      {/* Filter input for active tab */}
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
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
            placeholder={
              effectiveTab === 'folders'
                ? `${formatT(lang, 'folders')}...`
                : formatT(lang, 'tagsSearchPlaceholder')
            }
            className="w-full bg-transparent text-xs outline-none"
            style={{color: 'var(--text-main)'}}
          />
          {activeFilter && (
            <button
              type="button"
              onClick={() => setActiveFilter('')}
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{color: 'var(--text-muted)'}}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {effectiveTab === 'folders' ? (
        <>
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
                    : !selectedTagKey && currentFolderId === ROOT_ID
                    ? 'var(--row-selected)'
                    : 'transparent',
                borderColor:
                  dragHoverFolderId === ROOT_ID || (!selectedTagKey && currentFolderId === ROOT_ID)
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
                const isSelected = !selectedTagKey && currentFolderId === folder.id;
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
                          <span
                            className="h-1.5 w-1.5 rounded-full opacity-40"
                            style={{backgroundColor: 'var(--text-muted)'}}
                          />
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
        </>
      ) : (
        /* Virtualized Tags List */
        <div
          data-tree-scroll="true"
          ref={tagScrollRef}
          onScroll={(e) => setTagScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 overflow-y-auto px-2 py-2"
        >
          {filteredTags.length === 0 ? (
            <div
              className="flex h-32 items-center justify-center px-4 text-center text-xs"
              style={{color: 'var(--text-muted)'}}
            >
              {index.tagSummaries.length === 0
                ? formatT(lang, 'noTagsYet')
                : formatT(lang, 'noTagsFound')}
            </div>
          ) : (
            <div className="relative w-full" style={{height: totalTagHeight}}>
              {visibleTagsSlice.map((tag, i) => {
                const actualIndex = tagStartIdx + i;
                const isSelected = selectedTagKey === tag.key;
                return (
                  <div
                    key={tag.key}
                    style={{
                      position: 'absolute',
                      top: actualIndex * rowHeight,
                      left: 0,
                      right: 0,
                      height: rowHeight,
                    }}
                    className="flex items-center"
                  >
                    <div
                      className="flex h-[40px] w-full items-center gap-1 rounded-xl border pr-1 pl-2 transition-colors"
                      style={{
                        backgroundColor: isSelected ? 'var(--row-selected)' : 'transparent',
                        borderColor: isSelected ? 'var(--accent)' : 'transparent',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTag(tag)}
                        className="flex h-10 min-w-0 flex-1 items-center justify-between gap-2 text-left"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Tag
                            className="h-3.5 w-3.5 shrink-0"
                            style={{color: isSelected ? 'var(--accent)' : 'var(--text-muted)'}}
                          />
                          <span
                            className="truncate text-xs font-medium"
                            style={{color: 'var(--text-main)'}}
                          >
                            {tag.name}
                          </span>
                        </span>
                        <span
                          className="font-mono-tabular shrink-0 text-[11px]"
                          style={{color: 'var(--text-muted)'}}
                        >
                          {tag.count}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTag(tag);
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:opacity-80"
                        style={{color: 'var(--text-muted)'}}
                        aria-label={formatT(lang, 'editTagTitle')}
                        title={formatT(lang, 'editTagTitle')}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
