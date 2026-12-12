import React, {useState} from 'react';
import {AlertTriangle, Check, Copy, ExternalLink, Share2, X} from 'lucide-react';
import type {BookmarkNode, Language} from '../types/bookmarks';
import {isSafeHttpUrl} from '../utils/browserLaunch';
import {formatT} from '../utils/i18n';

interface Props {
  node: BookmarkNode | null;
  lang: Language;
  onClose: () => void;
}

export const BrowserChooserModal: React.FC<Props> = ({node, lang, onClose}) => {
  const [copied, setCopied] = useState(false);

  if (!node || !node.url) return null;

  const url = node.url.trim();
  const isPlace = url.startsWith('place:');
  const isFile = url.startsWith('file:');
  const isSafeWebUrl = isSafeHttpUrl(url);
  const canWebShare =
    isSafeWebUrl && typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShare = async () => {
    if (!canWebShare) return;
    try {
      await navigator.share({title: node.title || url, url});
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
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
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold">{formatT(lang, 'openInBrowser')}</h3>
            <p className="font-mono-tabular truncate text-xs" style={{color: 'var(--text-muted)'}}>
              {url}
            </p>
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

        <div className="space-y-2.5 overflow-y-auto p-4 pb-safe">
          {(isPlace || isFile || !isSafeWebUrl) && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {formatT(
                  lang,
                  isPlace ? 'placeWarning' : isFile ? 'fileUrlWarning' : 'unsafeUrlWarning'
                )}
              </span>
            </div>
          )}

          {isSafeWebUrl && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setTimeout(onClose, 150)}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 text-sm font-semibold"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span>{formatT(lang, 'browserDefaultTab')}</span>
            </a>
          )}

          {canWebShare && (
            <button
              type="button"
              onClick={() => void handleShare()}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-4 text-left text-sm font-medium"
              style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
            >
              <Share2 className="h-4 w-4 shrink-0" style={{color: 'var(--accent)'}} />
              <span>{formatT(lang, 'browserShareSheet')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-4 text-left text-sm font-medium"
            style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
          >
            <span className="flex items-center gap-3">
              {copied ? (
                <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4 shrink-0" style={{color: 'var(--accent)'}} />
              )}
              <span>{copied ? formatT(lang, 'copiedToClipboard') : formatT(lang, 'browserCopyUrl')}</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
