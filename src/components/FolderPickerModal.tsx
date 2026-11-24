import React, {useMemo, useState} from 'react';
import {Folder, FolderHeart, Search, X} from 'lucide-react';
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

  React.useEffect(() => {
    if (isOpen) setFilter('');
  }, [isOpen]);

  const allFoldersFlat = useMemo(() => {
    if (!isOpen) return [];
    const list = flattenFolderTree(index, expanded, filter || undefined);
    if (!filter) {
      // Expand top level automatically for quick navigation if few
      return flattenFolderTree(index, expanded);
    }
    return list;
  }, [isOpen, index, expanded, filter]);

  if (!isOpen) return null;

  const isDisabledFolder = (folderId: string) =>
    excludedSubtreeIds.some((srcId) => isDescendantOrSelf(index, folderId, srcId));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 pt-safe backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-main)',
        }}
      >
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-3"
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

        <div className="border-b p-3" style={{borderColor: 'var(--border-subtle)'}}>
          <div
            className="flex min-h-[42px] items-center gap-2 rounded-xl border px-3"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            <Search className="h-4 w-4 shrink-0" style={{color: 'var(--text-muted)'}} />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`${formatT(lang, 'folders')}...`}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-3 pb-safe">
          <button
            type="button"
            onClick={() => onSelectTargetFolder(ROOT_ID)}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-3 text-left text-xs font-semibold"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            <FolderHeart className="h-4 w-4 shrink-0" style={{color: 'var(--accent)'}} />
            <span>{formatT(lang, 'allBookmarks')}</span>
          </button>

          {allFoldersFlat.map((f) => {
            const disabled = isDisabledFolder(f.id);
            return (
              <div
                key={f.id}
                style={{paddingLeft: Math.min(f.depth * 14, 70)}}
                className="flex items-center gap-1"
              >
                {f.hasChildren && !filter && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => {
                        const next = new Set(prev);
                        if (next.has(f.id)) next.delete(f.id);
                        else next.add(f.id);
                        return next;
                      })
                    }
                    className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                    style={{color: 'var(--text-muted)'}}
                  >
                    {f.isExpanded ? '▾' : '▸'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectTargetFolder(f.id)}
                  className="flex min-h-[44px] flex-1 items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-medium disabled:opacity-40"
                  style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Folder className="h-4 w-4 shrink-0" style={{color: 'var(--accent)'}} />
                    <span className="truncate">{f.title}</span>
                  </span>
                  <span className="font-mono-tabular text-[11px]" style={{color: 'var(--text-muted)'}}>
                    {f.bookmarkCount}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
