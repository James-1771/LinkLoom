import React, {useEffect, useState} from 'react';
import {Moon, RotateCcw, Sun, Trash2, X} from 'lucide-react';
import {estimateStorageUsage} from '../db/indexedDb';
import {
  DEFAULT_COLUMN_WIDTHS,
  type AppSettings,
  type ColumnId,
  type Language,
} from '../types/bookmarks';
import {formatBytes} from '../utils/browserLaunch';
import {formatT} from '../utils/i18n';

interface Props {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onClearDatabase: () => void;
}

const ALL_COLUMNS: Array<{id: ColumnId; key: Parameters<typeof formatT>[1]}> = [
  {id: 'title', key: 'colTitle'},
  {id: 'url', key: 'colUrl'},
  {id: 'addDate', key: 'colAddDate'},
  {id: 'lastModified', key: 'colLastModified'},
  {id: 'tags', key: 'colTags'},
  {id: 'keyword', key: 'colKeyword'},
  {id: 'charset', key: 'colCharset'},
  {id: 'folder', key: 'colFolder'},
];

export const SettingsModal: React.FC<Props> = ({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
  onClearDatabase,
}) => {
  const [storageInfo, setStorageInfo] = useState<{usageBytes: number; quotaBytes: number} | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      return;
    }
    void estimateStorageUsage().then(setStorageInfo);
  }, [isOpen]);

  if (!isOpen) return null;
  const lang: Language = settings.language;

  const toggleColumn = (col: ColumnId) => {
    const exists = settings.visibleColumns.includes(col);
    if (exists && settings.visibleColumns.length === 1) return; // keep at least 1 column
    const next = exists
      ? settings.visibleColumns.filter((c) => c !== col)
      : [...settings.visibleColumns, col];
    onUpdateSettings({visibleColumns: next});
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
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
          <h3 className="text-base font-bold">{formatT(lang, 'settings')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{color: 'var(--text-muted)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-safe text-sm">
          {/* UI Scale */}
          <div
            className="rounded-2xl border p-3.5"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            <div className="mb-2 flex items-center justify-between text-xs font-semibold">
              <span>{formatT(lang, 'scaleLabel')}</span>
              <span className="font-mono-tabular" style={{color: 'var(--accent)'}}>
                {Math.round(settings.uiScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={80}
              max={140}
              step={5}
              value={Math.round(settings.uiScale * 100)}
              onChange={(e) => onUpdateSettings({uiScale: Number(e.target.value) / 100})}
              className="h-8 w-full accent-[var(--accent)]"
            />
            <div className="font-mono-tabular flex justify-between text-[10px]" style={{color: 'var(--text-muted)'}}>
              <span>80%</span>
              <span>100%</span>
              <span>140%</span>
            </div>
          </div>

          {/* Language & Theme */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-2xl border p-3"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <div className="mb-2 text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'languageLabel')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['ru', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => onUpdateSettings({language: l})}
                    className="min-h-[40px] rounded-xl border text-xs font-bold uppercase"
                    style={{
                      backgroundColor: settings.language === l ? 'var(--accent)' : 'var(--bg-elevated)',
                      color: settings.language === l ? 'var(--accent-fg)' : 'var(--text-main)',
                      borderColor: settings.language === l ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="rounded-2xl border p-3"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <div className="mb-2 text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'themeLabel')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({theme: 'light'})}
                  className="flex min-h-[40px] items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: settings.theme === 'light' ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: settings.theme === 'light' ? 'var(--accent-fg)' : 'var(--text-main)',
                    borderColor: settings.theme === 'light' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                  aria-label="Light theme"
                >
                  <Sun className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({theme: 'dark'})}
                  className="flex min-h-[40px] items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: settings.theme === 'dark' ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: settings.theme === 'dark' ? 'var(--accent-fg)' : 'var(--text-main)',
                    borderColor: settings.theme === 'dark' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                  aria-label="Dark theme"
                >
                  <Moon className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Columns Visibility & Reset */}
          <div
            className="rounded-2xl border p-3.5"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold">{formatT(lang, 'columns')}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    columnWidths: {...DEFAULT_COLUMN_WIDTHS},
                    sortField: 'order',
                    sortDirection: 'asc',
                  })
                }
                className="flex min-h-[34px] items-center gap-1 rounded-xl px-2 text-[11px] font-semibold"
                style={{color: 'var(--accent)'}}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{formatT(lang, 'resetOrder')}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_COLUMNS.map((c) => {
                const active = settings.visibleColumns.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleColumn(c.id)}
                    className="min-h-[40px] rounded-xl border px-3 text-left text-xs font-medium"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent)' : 'var(--text-main)',
                    }}
                  >
                    {active ? '✓ ' : ''}
                    {formatT(lang, c.key)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Storage & Clear */}
          <div
            className="space-y-2.5 rounded-2xl border p-3.5"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
          >
            {storageInfo && (
              <div className="flex justify-between text-xs">
                <span style={{color: 'var(--text-muted)'}}>{formatT(lang, 'storageStatsLabel')}</span>
                <span className="font-mono-tabular font-semibold">
                  {formatBytes(storageInfo.usageBytes)}
                </span>
              </div>
            )}

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 text-xs font-semibold text-red-600 dark:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
                <span>{formatT(lang, 'clearDbBtn')}</span>
              </button>
            ) : (
              <div className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs">
                <p className="font-medium text-red-700 dark:text-red-300">
                  {formatT(lang, 'clearDbConfirm')}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[40px] flex-1 rounded-xl border font-semibold"
                    style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)'}}
                  >
                    {formatT(lang, 'cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      onClearDatabase();
                      onClose();
                    }}
                    className="min-h-[40px] flex-1 rounded-xl bg-red-600 font-semibold text-white"
                  >
                    {formatT(lang, 'confirm')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
