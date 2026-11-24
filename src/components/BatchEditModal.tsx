import React, {useState} from 'react';
import {Tag, X} from 'lucide-react';
import type {Language} from '../types/bookmarks';
import {formatT} from '../utils/i18n';

interface Props {
  isOpen: boolean;
  selectedCount: number;
  lang: Language;
  onClose: () => void;
  onApplyTags: (addTags: string[], removeTags: string[]) => void;
}

export const BatchEditModal: React.FC<Props> = ({
  isOpen,
  selectedCount,
  lang,
  onClose,
  onApplyTags,
}) => {
  const [addText, setAddText] = useState('');
  const [removeText, setRemoveText] = useState('');

  if (!isOpen) return null;

  const parseList = (s: string) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl border p-4 pb-safe shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-main)',
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">
            {formatT(lang, 'batchEditTitle', {n: selectedCount})}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{color: 'var(--text-muted)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold" style={{color: 'var(--text-muted)'}}>
              {formatT(lang, 'addTagsPlaceholder')}
            </label>
            <input
              type="text"
              value={addText}
              onChange={(e) => setAddText(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border px-3 outline-none"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold" style={{color: 'var(--text-muted)'}}>
              {formatT(lang, 'removeTagsPlaceholder')}
            </label>
            <input
              type="text"
              value={removeText}
              onChange={(e) => setRemoveText(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border px-3 outline-none"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              onApplyTags(parseList(addText), parseList(removeText));
              setAddText('');
              setRemoveText('');
              onClose();
            }}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
          >
            <Tag className="h-4 w-4" />
            <span>{formatT(lang, 'applyTags')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
