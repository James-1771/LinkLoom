import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, ChevronRight, Folder, FolderHeart, Search, X} from 'lucide-react';
import {ROOT_ID, type Language} from '../types/bookmarks';
import {formatT} from '../utils/i18n';
import {flattenFolderTree, isDescendantOrSelf, type TreeIndex} from '../utils/treeIndex';

interface Props {
  isOpen: boolean;
  index: TreeIndex;
  lang: Language;
  excludedSubtreeIds?: string[];
  onClose: () => void;
  onSelectTargetFolder: (folderId: string) => void;
}

export const FolderPickerModal: React.FC<Props> = ({
  isOpen,
  index,
  lang,
  excludedSubtreeIds = [],
  onClose,
  onSelectTargetFolder,
}) => {
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(420);

  useEffect(() => {
    if (isOpen) {
      setFilter('');
      setScrollTop(0);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const el = scrollRef.current;
    if (!el) return;
    const syncHeight = () => {
      if (el.clientHeight > 0) setViewportH(el.clientHeight);
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen]);

  const allFoldersFlat = useMemo(() => {
    if (!isOpen) return [];
    return flattenFolderTree(index, expanded, filter || undefined);
  }, [isOpen, index, expanded, filter]);

  if (!isOpen) return null;

  const isDisabledFolder = (folderId: string) =>
    excludedSubtreeIds.some((srcId) => isDescendantOrSelf(index, folderId, srcId));

  const rowHeight = 44;
  const overscan = 6;
  const totalHeight = allFoldersFlat.length * rowHeight;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const endIdx = Math.min(
    allFoldersFlat.length,
    Math.ceil((scrollTop + viewportH) / rowHeight) + overscan
  );
  const visibleSlice = allFoldersFlat.slice(startIdx, endIdx);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 pt-safe backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82vh] max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-main)',
        }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <h3 className="text-base font-bold">{formatT(lang, 'chooseTargetFolder')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{color: 'var(--text-muted)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Folder Filter */}
        <div className="shrink-0 border-b p-2.5" style={{borderColor: 'var(--border-subtle)'}}>
          <div
            className="flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5"
            style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)'}}
          >
            <Search className="h-4 w-4 shrink-0" style={{color: 'var(--text-muted)'}} />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`${formatT(lang, 'folders')}...`}
              className="w-full bg-transparent text-xs outline-none"
              style={{color: 'var(--text-main)'}}
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{color: 'var(--text-muted)'}}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Root "All Bookmarks" row (matches FolderTreePane) */}
        <div className="shrink-0 px-2.5 pt-2">
          <button
            type="button"
            onClick={() => onSelectTargetFolder(ROOT_ID)}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition-colors hover:bg-[var(--row-hover)]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <FolderHeart className="h-4 w-4 shrink-0" style={{color: 'var(--accent)'}} />
              <span className="truncate">{formatT(lang, 'allBookmarks')}</span>
            </span>
            <span className="font-mono-tabular shrink-0 text-[11px]" style={{color: 'var(--text-muted)'}}>
              {index.totalBookmarks.toLocaleString()}
            </span>
          </button>
        </div>

        {/* Virtualized Folder Hierarchy (unified with FolderTreePane) */}
        <div
          ref={scrollRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="min-h-0 flex-1 overflow-y-auto px-2.5 py-1 pb-safe"
        >
          <div className="relative w-full" style={{height: totalHeight}}>
            {visibleSlice.map((f, i) => {
              const actualIndex = startIdx + i;
              const disabled = isDisabledFolder(f.id);
              const showChevron = f.hasChildren && !filter;
              return (
                <div
                  key={f.id}
                  style={{
                    position: 'absolute',
                    top: actualIndex * rowHeight,
                    left: 0,
                    right: 0,
                    height: rowHeight,
                    paddingLeft: Math.min(f.depth * 14, 98),
                  }}
                  className="flex items-center"
                >
                  <div
                    className={`flex h-[40px] w-full items-center gap-1 rounded-xl border pr-2 transition-colors ${
                      disabled ? 'opacity-40' : 'hover:bg-[var(--row-hover)]'
                    }`}
                    style={{
                      borderColor: 'transparent',
                    }}
                  >
                    <button
                      type="button"
                      disabled={disabled && !showChevron}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (showChevron) {
                          setExpanded((prev) => {
                            const next = new Set(prev);
                            if (next.has(f.id)) next.delete(f.id);
                            else next.add(f.id);
                            return next;
                          });
                        } else if (!disabled) {
                          onSelectTargetFolder(f.id);
                        }
                      }}
                      className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{color: 'var(--text-muted)'}}
                      aria-label="Toggle folder"
                    >
                      {showChevron ? (
                        f.isExpanded ? (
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
                      disabled={disabled}
                      onClick={() => onSelectTargetFolder(f.id)}
                      className="flex h-10 min-w-0 flex-1 items-center justify-between gap-2 text-left disabled:cursor-not-allowed"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Folder className="h-4 w-4 shrink-0" style={{color: 'var(--text-muted)'}} />
                        <span
                          className="truncate text-xs font-medium"
                          style={{color: 'var(--text-main)'}}
                        >
                          {f.title}
                        </span>
                      </span>
                      <span
                        className="font-mono-tabular shrink-0 text-[11px]"
                        style={{color: 'var(--text-muted)'}}
                      >
                        {f.bookmarkCount}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
