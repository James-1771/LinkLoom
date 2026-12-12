import React, {useEffect, useState} from 'react';
import {Check, Tag, Trash2, X} from 'lucide-react';
import type {Language} from '../types/bookmarks';
import {formatT} from '../utils/i18n';
import type {TagSummary} from '../utils/treeIndex';

interface Props {
  tag: TagSummary | null;
  existingTagKeys: Set<string>;
  lang: Language;
  onClose: () => void;
  onRenameTag: (oldKey: string, nextNames: string[]) => void;
  onDeleteTag: (tagKey: string) => void;
}

export const TagEditModal: React.FC<Props> = ({
  tag,
  existingTagKeys,
  lang,
  onClose,
  onRenameTag,
  onDeleteTag,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (tag) {
      setNameInput(tag.name);
      setConfirmDelete(false);
    }
  }, [tag]);

  if (!tag) return null;

  const parsedNames = nameInput
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const uniqueNames: string[] = [];
  const seenLower = new Set<string>();
  for (const n of parsedNames) {
    const low = n.toLowerCase();
    if (!seenLower.has(low)) {
      seenLower.add(low);
      uniqueNames.push(n);
    }
  }

  const isUnchanged = uniqueNames.length === 1 && uniqueNames[0] === tag.name;
  const canSave = uniqueNames.length > 0 && !isUnchanged;

  const mergeTarget =
    uniqueNames.length === 1 &&
    uniqueNames[0].toLowerCase() !== tag.key &&
    existingTagKeys.has(uniqueNames[0].toLowerCase())
      ? uniqueNames[0]
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onRenameTag(tag.key, uniqueNames);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl border p-4 pb-safe shadow-2xl sm:rounded-2xl sm:p-5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-main)',
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{backgroundColor: 'var(--accent-soft)', color: 'var(--accent)'}}
            >
              <Tag className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold">{formatT(lang, 'editTagTitle')}</h3>
              <p className="truncate text-[11px]" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'tagAffectedBookmarks', {n: tag.count})}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{color: 'var(--text-muted)'}}
            aria-label={formatT(lang, 'close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold" style={{color: 'var(--text-muted)'}}>
              {formatT(lang, 'tagNameLabel')}
            </label>
            <input
              type="text"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border px-3 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {mergeTarget && (
            <div
              className="rounded-xl border px-3 py-2 text-[11px] leading-snug"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--text-main)',
              }}
            >
              {formatT(lang, 'tagMergeHint', {name: mergeTarget})}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              {formatT(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              <Check className="h-4 w-4" />
              <span>{formatT(lang, 'save')}</span>
            </button>
          </div>
        </form>

        <div className="mt-3 border-t pt-3" style={{borderColor: 'var(--border-subtle)'}}>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 text-xs font-semibold text-red-600 dark:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
              <span>{formatT(lang, 'deleteTagBtn')}</span>
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3">
              <p className="text-xs font-medium text-red-700 dark:text-red-300">
                {formatT(lang, 'deleteTagConfirm', {name: tag.name, n: tag.count})}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] flex-1 rounded-lg border text-xs font-semibold"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  {formatT(lang, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTag(tag.key);
                    onClose();
                  }}
                  className="min-h-[38px] flex-1 rounded-lg bg-red-600 text-xs font-semibold text-white"
                >
                  {formatT(lang, 'delete')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
