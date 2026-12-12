import React, {useEffect, useState} from 'react';
import {
  Copy,
  ExternalLink,
  FolderInput,
  FolderOpen,
  Minus,
  Pencil,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import {getIconsByHashes} from '../db/indexedDb';
import type {BookmarkNode, BookmarkNodeType, Language} from '../types/bookmarks';
import {formatTimestamp, isSafeIconDataUri} from '../utils/browserLaunch';
import {formatT} from '../utils/i18n';
import {getFolderPathString, type TreeIndex} from '../utils/treeIndex';

interface Props {
  node: BookmarkNode | null;
  index: TreeIndex;
  lang: Language;
  onClose: () => void;
  onOpenBrowser: (node: BookmarkNode) => void;
  onOpenFolder: (folderId: string) => void;
  onEdit: (node: BookmarkNode) => void;
  onMove: (node: BookmarkNode) => void;
  onCopy: (node: BookmarkNode) => void;
  onCut: (node: BookmarkNode) => void;
  onDelete: (node: BookmarkNode) => void;
  onAddBelow: (anchorNode: BookmarkNode, type: BookmarkNodeType) => void;
}

export const InspectorSheet: React.FC<Props> = ({
  node,
  index,
  lang,
  onClose,
  onOpenBrowser,
  onOpenFolder,
  onEdit,
  onMove,
  onCopy,
  onCut,
  onDelete,
  onAddBelow,
}) => {
  const [iconPreview, setIconPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!node?.iconHash) {
      setIconPreview(null);
      return;
    }
    let alive = true;
    void getIconsByHashes([node.iconHash]).then((map) => {
      if (alive && node.iconHash) {
        const candidate = map[node.iconHash];
        setIconPreview(isSafeIconDataUri(candidate) ? candidate : null);
      }
    });
    return () => {
      alive = false;
    };
  }, [node]);

  if (!node) return null;

  const rootLabel = formatT(lang, 'allBookmarks');
  const folderPath = getFolderPathString(index, node.parentId, rootLabel);
  const rawEntries = node.rawAttributes ? Object.entries(node.rawAttributes) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-main)',
        }}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1.5 w-10 rounded-full opacity-40" style={{backgroundColor: 'var(--text-muted)'}} />
        </div>

        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-4 py-3"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <div className="flex min-w-0 items-center gap-3">
            {iconPreview ? (
              <img
                src={iconPreview}
                alt=""
                className="h-9 w-9 shrink-0 rounded-xl border p-1 object-contain"
                style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}}
              />
            ) : null}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide" style={{color: 'var(--accent)'}}>
                {formatT(lang, 'inspectorTitle')}
              </div>
              <h3 className="mt-0.5 break-words text-base font-bold leading-snug">
                {node.type === 'separator'
                  ? formatT(lang, 'separatorLine')
                  : node.title || node.url || '(untitled)'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{color: 'var(--text-muted)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
          {node.url && (
            <div
              className="rounded-xl border p-3"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <div className="text-[11px] font-semibold" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'urlLabel')}
              </div>
              <div className="font-mono-tabular mt-1 break-all text-xs select-all">{node.url}</div>
            </div>
          )}

          {node.description && (
            <div
              className="rounded-xl border p-3"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <div className="text-[11px] font-semibold" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'descriptionLabel')}
              </div>
              <div className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed">
                {node.description}
              </div>
            </div>
          )}

          <div
            className="divide-y rounded-xl border text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex justify-between gap-3 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
              <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'colFolder')}</span>
              <span className="text-right font-medium">{folderPath}</span>
            </div>

            {node.tags && node.tags.length > 0 && (
              <div className="flex justify-between gap-3 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
                <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'colTags')}</span>
                <span className="text-right font-semibold" style={{color: 'var(--accent)'}}>
                  {node.tags.join(', ')}
                </span>
              </div>
            )}

            {node.keyword && (
              <div className="flex justify-between gap-3 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
                <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'colKeyword')}</span>
                <span className="font-mono-tabular text-right">{node.keyword}</span>
              </div>
            )}

            <div className="flex justify-between gap-3 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
              <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'addedDate')}</span>
              <span className="font-mono-tabular text-right">{formatTimestamp(node.addDate, lang, true)}</span>
            </div>

            <div className="flex justify-between gap-3 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
              <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'modifiedDate')}</span>
              <span className="font-mono-tabular text-right">{formatTimestamp(node.lastModified, lang, true)}</span>
            </div>

            {node.charset && (
              <div className="flex justify-between gap-3 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
                <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'colCharset')}</span>
                <span className="font-mono-tabular text-right">{node.charset}</span>
              </div>
            )}

            {node.iconUri && (
              <div className="flex flex-col gap-1 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
                <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'iconUriLabel')}</span>
                <span className="font-mono-tabular break-all text-[11px]">{node.iconUri}</span>
              </div>
            )}

            {(rawEntries.length > 0 || (node.extraIcons && node.extraIcons.length > 0)) && (
              <div className="flex flex-col gap-1 px-3 py-2.5" style={{borderColor: 'var(--border-subtle)'}}>
                <span className="font-semibold" style={{color: 'var(--text-muted)'}}>
                  {formatT(lang, 'rawAttributes')}
                </span>
                {rawEntries.map(([k, v]) => (
                  <div key={k} className="font-mono-tabular flex justify-between gap-2 text-[11px]">
                    <span style={{color: 'var(--text-muted)'}}>{k}</span>
                    <span className="break-all text-right">{v}</span>
                  </div>
                ))}
                {node.extraIcons && node.extraIcons.length > 0 && (
                  <div className="font-mono-tabular text-[11px]" style={{color: 'var(--text-muted)'}}>
                    EXTRA ICON ATTRIBUTES: {node.extraIcons.length}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Add Below This Element */}
          <div
            className="rounded-xl border p-3"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            <div className="mb-2 text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
              {formatT(lang, 'addBelowSelected')}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAddBelow(node, 'bookmark');
                }}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
              >
                <Plus className="h-3.5 w-3.5" />
                {formatT(lang, 'bookmark')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAddBelow(node, 'folder');
                }}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
              >
                <Plus className="h-3.5 w-3.5" />
                {formatT(lang, 'folder')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAddBelow(node, 'separator');
                }}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
              >
                <Minus className="h-3.5 w-3.5" />
                HR
              </button>
            </div>
          </div>
        </div>

        {/* Footer contextual actions */}
        <div
          className="grid grid-cols-2 gap-2 border-t p-3 pb-safe sm:grid-cols-3"
          style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}}
        >
          {node.type === 'bookmark' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBrowser(node);
              }}
              className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold sm:col-span-3"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
            >
              <ExternalLink className="h-4 w-4" />
              {formatT(lang, 'openInBrowser')}
            </button>
          )}
          {node.type === 'folder' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFolder(node.id);
              }}
              className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold sm:col-span-3"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
            >
              <FolderOpen className="h-4 w-4" />
              {formatT(lang, 'open')}
            </button>
          )}

          {node.type !== 'separator' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(node);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
              style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
            >
              <Pencil className="h-4 w-4" />
              {formatT(lang, 'edit')}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onMove(node);
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
          >
            <FolderInput className="h-4 w-4" />
            {formatT(lang, 'move')}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onCopy(node);
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
          >
            <Copy className="h-4 w-4" />
            {formatT(lang, 'copy')}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onCut(node);
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)'}}
          >
            <Scissors className="h-4 w-4" />
            {formatT(lang, 'cut')}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(node);
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 text-xs font-semibold text-red-600 dark:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
            {formatT(lang, 'delete')}
          </button>
        </div>
      </div>
    </div>
  );
};
