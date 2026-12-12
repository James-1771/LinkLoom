import React, {useDeferredValue, useEffect, useMemo, useState} from 'react';
import {AlertCircle, Bookmark, Folder, Minus, X} from 'lucide-react';
import type {
  BookmarkNode,
  BookmarkNodeType,
  InsertionPosition,
  Language,
} from '../types/bookmarks';
import {formatT} from '../utils/i18n';
import {
  findDuplicateBookmarksByUrl,
  getFolderPathString,
  type TreeIndex,
} from '../utils/treeIndex';

interface Props {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialType: BookmarkNodeType;
  editingNode?: BookmarkNode | null;
  anchorNode?: BookmarkNode | null;
  prefill?: {title: string; url: string} | null;
  defaultPosition?: InsertionPosition;
  nodes?: BookmarkNode[];
  index?: TreeIndex;
  lang: Language;
  onClose: () => void;
  onSubmit: (payload: {
    type: BookmarkNodeType;
    title: string;
    url: string;
    tags: string[];
    keyword: string;
    description: string;
    iconUri: string;
    position: InsertionPosition;
  }) => void;
}

export const AddEditModal: React.FC<Props> = ({
  isOpen,
  mode,
  initialType,
  editingNode,
  anchorNode,
  prefill = null,
  defaultPosition = 'below-selected',
  nodes,
  index,
  lang,
  onClose,
  onSubmit,
}) => {
  const [type, setType] = useState<BookmarkNodeType>(initialType);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('https://');
  const [tagsText, setTagsText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [description, setDescription] = useState('');
  const [iconUri, setIconUri] = useState('');
  const [position, setPosition] = useState<InsertionPosition>(defaultPosition);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && editingNode) {
      setType(editingNode.type);
      setTitle(editingNode.title || '');
      setUrl(editingNode.url || '');
      setTagsText((editingNode.tags || []).join(', '));
      setKeyword(editingNode.keyword || '');
      setDescription(editingNode.description || '');
      setIconUri(editingNode.iconUri || '');
    } else {
      setType(initialType);
      setTitle(prefill?.title || '');
      setUrl(prefill?.url || 'https://');
      setTagsText('');
      setKeyword('');
      setDescription('');
      setIconUri('');
      setPosition(prefill ? defaultPosition : anchorNode ? defaultPosition : 'folder-end');
    }
  }, [isOpen, mode, initialType, editingNode, anchorNode, prefill, defaultPosition]);

  const deferredUrl = useDeferredValue(url);
  const duplicateMatches = useMemo(() => {
    if (!isOpen || type !== 'bookmark' || !nodes || nodes.length === 0) return [];
    const excludeId = mode === 'edit' ? editingNode?.id : undefined;
    return findDuplicateBookmarksByUrl(nodes, deferredUrl, excludeId);
  }, [isOpen, type, nodes, deferredUrl, mode, editingNode?.id]);

  const duplicateFolderSummary = useMemo(() => {
    if (duplicateMatches.length === 0 || !index) return '';
    const rootLabel = formatT(lang, 'allBookmarks');
    const uniquePaths: string[] = [];
    const seen = new Set<string>();
    for (const m of duplicateMatches) {
      const p = getFolderPathString(index, m.parentId, rootLabel);
      if (!seen.has(p)) {
        seen.add(p);
        uniquePaths.push(p);
        if (uniquePaths.length >= 2) break;
      }
    }
    return formatT(lang, 'shareDuplicateInFolder', {folder: uniquePaths.join(', ')});
  }, [duplicateMatches, index, lang]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onSubmit({
      type,
      title: type === 'separator' ? '───' : title.trim() || url.trim(),
      url: url.trim(),
      tags,
      keyword: keyword.trim(),
      description: description.trim(),
      iconUri: iconUri.trim(),
      position,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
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
          <h3 className="text-base font-bold">
            {mode === 'edit' ? formatT(lang, 'edit') : formatT(lang, 'addItem')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl"
            style={{color: 'var(--text-muted)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
          {mode === 'add' && (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {id: 'bookmark', icon: Bookmark, label: formatT(lang, 'bookmark')},
                  {id: 'folder', icon: Folder, label: formatT(lang, 'folder')},
                  {id: 'separator', icon: Minus, label: formatT(lang, 'separator')},
                ] as const
              ).map((opt) => {
                const active = type === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setType(opt.id)}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent)' : 'var(--text-main)',
                    }}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'add' && (
            <div
              className="rounded-xl border p-3"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <div className="mb-1.5 text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'insertPositionLabel')}
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {anchorNode && (
                  <button
                    type="button"
                    onClick={() => setPosition('below-selected')}
                    className="min-h-[42px] rounded-xl border px-3 py-1.5 text-left text-xs font-medium"
                    style={{
                      backgroundColor:
                        position === 'below-selected' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor:
                        position === 'below-selected' ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {formatT(lang, 'posBelowSelected')}
                    <div className="truncate text-[10px]" style={{color: 'var(--text-muted)'}}>
                      «{anchorNode.title || anchorNode.url || '───'}»
                    </div>
                  </button>
                )}
                {anchorNode?.type === 'folder' && (
                  <button
                    type="button"
                    onClick={() => setPosition('inside-selected-folder')}
                    className="min-h-[42px] rounded-xl border px-3 py-1.5 text-left text-xs font-medium"
                    style={{
                      backgroundColor:
                        position === 'inside-selected-folder'
                          ? 'var(--accent-soft)'
                          : 'var(--bg-elevated)',
                      borderColor:
                        position === 'inside-selected-folder'
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                    }}
                  >
                    {formatT(lang, 'posInsideSelected')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPosition('folder-start')}
                  className="min-h-[42px] rounded-xl border px-3 py-1.5 text-left text-xs font-medium"
                  style={{
                    backgroundColor:
                      position === 'folder-start' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    borderColor:
                      position === 'folder-start' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  {formatT(lang, 'posFolderStart')}
                </button>
                <button
                  type="button"
                  onClick={() => setPosition('folder-end')}
                  className="min-h-[42px] rounded-xl border px-3 py-1.5 text-left text-xs font-medium"
                  style={{
                    backgroundColor:
                      position === 'folder-end' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    borderColor:
                      position === 'folder-end' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  {formatT(lang, 'posFolderEnd')}
                </button>
              </div>
            </div>
          )}

          {type !== 'separator' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                  {formatT(lang, 'titleLabel')}
                </label>
                <input
                  type="text"
                  required={type === 'folder'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-main)',
                  }}
                />
              </div>

              {type === 'bookmark' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                    {formatT(lang, 'urlLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    className="font-mono-tabular min-h-[44px] w-full rounded-xl border px-3 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor:
                        duplicateMatches.length > 0 ? 'rgba(239, 68, 68, 0.7)' : 'var(--border-strong)',
                      color: 'var(--text-main)',
                    }}
                  />
                  {duplicateMatches.length > 0 && (
                    <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-red-600 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate text-[11px] font-bold">
                          {duplicateMatches.length > 1
                            ? formatT(lang, 'shareDuplicateCount', {n: duplicateMatches.length})
                            : formatT(lang, 'shareDuplicateBadge')}
                        </span>
                        {duplicateFolderSummary && (
                          <span className="block truncate text-[10px] opacity-85">
                            {duplicateFolderSummary}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {type === 'bookmark' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                      {formatT(lang, 'tagsLabel')}
                    </label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border px-3 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-main)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                      {formatT(lang, 'keywordLabel')}
                    </label>
                    <input
                      type="text"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      className="font-mono-tabular min-h-[44px] w-full rounded-xl border px-3 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-main)',
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                  {formatT(lang, 'descriptionLabel')}
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border p-3 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-main)',
                  }}
                />
              </div>

              {type === 'bookmark' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                    {formatT(lang, 'iconUriLabel')}
                  </label>
                  <input
                    type="text"
                    value={iconUri}
                    onChange={(e) => setIconUri(e.target.value)}
                    className="font-mono-tabular min-h-[44px] w-full rounded-xl border px-3 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-main)',
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div
          className="flex gap-2 border-t p-3 pb-safe"
          style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] flex-1 rounded-xl border text-sm font-semibold"
            style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
          >
            {formatT(lang, 'cancel')}
          </button>
          <button
            type="submit"
            className="min-h-[46px] flex-1 rounded-xl text-sm font-semibold"
            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
          >
            {formatT(lang, 'save')}
          </button>
        </div>
      </form>
    </div>
  );
};
