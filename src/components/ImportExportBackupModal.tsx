import React, {useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  FolderArchive,
  Smartphone,
  X,
} from 'lucide-react';
import {
  DEFAULT_EXPORT_OPTIONS,
  type BrowserTarget,
  type ExportConflictOptions,
  type ExportConflictReport,
  type ImportReport,
  type Language,
} from '../types/bookmarks';
import {formatT} from '../utils/i18n';

export type IEBTab = 'import' | 'export' | 'backup' | 'apk';

interface Props {
  isOpen: boolean;
  initialTab: IEBTab;
  lang: Language;
  hasData: boolean;
  isBusy: boolean;
  progressPercent: number;
  progressProcessed: number;
  lastImportReport: ImportReport | null;
  conflictReport: ExportConflictReport | null;
  onClose: () => void;
  onImportFile: (file: File, mode: 'replace' | 'append') => void;
  onAnalyzeExport: (target: BrowserTarget) => void;
  onRunExport: (target: BrowserTarget, options: ExportConflictOptions) => void;
  onExportBackup: () => void;
  onImportBackupFile: (file: File, mode: 'replace' | 'append') => void;
}

export const ImportExportBackupModal: React.FC<Props> = ({
  isOpen,
  initialTab,
  lang,
  hasData,
  isBusy,
  progressPercent,
  progressProcessed,
  lastImportReport,
  conflictReport,
  onClose,
  onImportFile,
  onAnalyzeExport,
  onRunExport,
  onExportBackup,
  onImportBackupFile,
}) => {
  const [tab, setTab] = useState<IEBTab>(initialTab);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [exportTarget, setExportTarget] = useState<BrowserTarget>('firefox');
  const [exportOptions, setExportOptions] = useState<ExportConflictOptions>(
    DEFAULT_EXPORT_OPTIONS.firefox
  );
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleTargetChange = (t: BrowserTarget) => {
    setExportTarget(t);
    setExportOptions({...DEFAULT_EXPORT_OPTIONS[t]});
    setExpandedCategory(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !isBusy && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-main)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-3"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <h3 className="text-base font-bold">{formatT(lang, 'importExport')}</h3>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl disabled:opacity-40"
            style={{color: 'var(--text-muted)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="grid grid-cols-4 gap-1 border-b p-2"
          style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}}
        >
          {(
            [
              {id: 'import', label: lang === 'ru' ? 'Импорт' : 'Import'},
              {id: 'export', label: lang === 'ru' ? 'Экспорт' : 'Export'},
              {id: 'backup', label: formatT(lang, 'backupTab')},
              {id: 'apk', label: 'APK / PWA'},
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={isBusy}
                onClick={() => setTab(t.id)}
                className="min-h-[42px] rounded-xl px-2 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-muted)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Progress Bar */}
        {isBusy && (
          <div className="border-b px-4 py-3" style={{borderColor: 'var(--border-subtle)'}}>
            <div className="mb-1.5 flex justify-between text-xs font-semibold">
              <span>{formatT(lang, 'processing')}</span>
              <span className="font-mono-tabular">
                {progressPercent}% {progressProcessed > 0 ? `(${progressProcessed.toLocaleString()})` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full" style={{backgroundColor: 'var(--bg-surface)'}}>
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${Math.max(6, progressPercent)}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-safe text-sm">
          {tab === 'import' && (
            <>
              <p className="text-xs leading-relaxed" style={{color: 'var(--text-muted)'}}>
                {formatT(lang, 'importSupports')}
              </p>

              {/* Replace vs Append */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className="min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-semibold"
                  style={{
                    backgroundColor: importMode === 'replace' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: importMode === 'replace' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  {formatT(lang, 'importReplace')}
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('append')}
                  className="min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-semibold"
                  style={{
                    backgroundColor: importMode === 'append' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: importMode === 'append' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  {formatT(lang, 'importAppend')}
                </button>
              </div>

              <label
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
              >
                <FileUp className="h-4 w-4" />
                <span>{formatT(lang, 'importFileBtn')}</span>
                <input
                  type="file"
                  accept=".html,.htm,.json,text/html,application/json"
                  disabled={isBusy}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportFile(f, importMode);
                    e.target.value = '';
                  }}
                />
              </label>

              {lastImportReport && (
                <div
                  className="space-y-2 rounded-2xl border p-3.5 text-xs"
                  style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)'}}
                >
                  <div className="flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{formatT(lang, 'importSuccessTitle')}</span>
                    <span className="font-mono-tabular ml-auto text-[11px]" style={{color: 'var(--text-muted)'}}>
                      {lastImportReport.durationMs} ms
                    </span>
                  </div>
                  <div className="font-mono-tabular">
                    {formatT(lang, 'importSummaryStats', {
                      b: lastImportReport.bookmarksCount.toLocaleString(),
                      f: lastImportReport.foldersCount.toLocaleString(),
                      s: lastImportReport.separatorsCount.toLocaleString(),
                      i: lastImportReport.iconsDeduplicated.toLocaleString(),
                    })}
                  </div>
                  {lastImportReport.warnings.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="font-semibold text-amber-600 dark:text-amber-400">
                        {formatT(lang, 'warningsTitle', {n: lastImportReport.warnings.length})}
                      </div>
                      {lastImportReport.warnings.map((w) => (
                        <div
                          key={w.code}
                          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-[11px]"
                        >
                          <div className="font-medium">
                            {lang === 'ru' ? w.messageRu : w.messageEn} (×{w.count})
                          </div>
                          {w.sample && (
                            <div className="font-mono-tabular mt-0.5 truncate opacity-80">{w.sample}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'export' && (
            <>
              <div>
                <div className="mb-1.5 text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                  {formatT(lang, 'exportTargetLabel')}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleTargetChange('firefox')}
                    className="min-h-[48px] rounded-xl border px-3 py-2 text-left text-xs font-semibold"
                    style={{
                      backgroundColor: exportTarget === 'firefox' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: exportTarget === 'firefox' ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {formatT(lang, 'firefoxTarget')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTargetChange('chromium')}
                    className="min-h-[48px] rounded-xl border px-3 py-2 text-left text-xs font-semibold"
                    style={{
                      backgroundColor: exportTarget === 'chromium' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: exportTarget === 'chromium' ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {formatT(lang, 'chromiumTarget')}
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!hasData || isBusy}
                onClick={() => onAnalyzeExport(exportTarget)}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border px-4 text-xs font-semibold disabled:opacity-40"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)'}}
              >
                <AlertTriangle className="h-4 w-4" style={{color: 'var(--accent)'}} />
                <span>{formatT(lang, 'analyzeExportBtn')}</span>
              </button>

              {conflictReport && conflictReport.target === exportTarget && (
                <div
                  className="space-y-3 rounded-2xl border p-3.5 text-xs"
                  style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)'}}
                >
                  <div className="font-bold">{formatT(lang, 'conflictReportTitle')}</div>

                  {!conflictReport.hasAnyConflicts ? (
                    <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {formatT(lang, 'noConflictsText', {
                          b: conflictReport.totalBookmarks.toLocaleString(),
                          f: conflictReport.totalFolders.toLocaleString(),
                          s: conflictReport.totalSeparators.toLocaleString(),
                        })}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p style={{color: 'var(--text-muted)'}}>{formatT(lang, 'conflictsDetectedText')}</p>

                      {conflictReport.tags.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictTags')}
                          count={conflictReport.tags.count}
                          samples={conflictReport.tags.samples}
                          expanded={expandedCategory === 'tags'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'tags' ? null : 'tags')
                          }
                        >
                          <select
                            value={exportOptions.tagsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                tagsStrategy: e.target.value as ExportConflictOptions['tagsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="append-to-title">{formatT(lang, 'strategyAppendTitle')}</option>
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep-raw">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.keywords.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictKeywords')}
                          count={conflictReport.keywords.count}
                          samples={conflictReport.keywords.samples}
                          expanded={expandedCategory === 'keywords'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'keywords' ? null : 'keywords')
                          }
                        >
                          <select
                            value={exportOptions.keywordsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                keywordsStrategy: e.target
                                  .value as ExportConflictOptions['keywordsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="append-to-title">{formatT(lang, 'strategyAppendTitle')}</option>
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep-raw">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.separators.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictSeparators')}
                          count={conflictReport.separators.count}
                          samples={conflictReport.separators.samples}
                          expanded={expandedCategory === 'separators'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'separators' ? null : 'separators')
                          }
                        >
                          <select
                            value={exportOptions.separatorsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                separatorsStrategy: e.target
                                  .value as ExportConflictOptions['separatorsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="convert-folder">{formatT(lang, 'strategyConvertFolder')}</option>
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep-raw">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.placeUrls.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictPlace')}
                          count={conflictReport.placeUrls.count}
                          samples={conflictReport.placeUrls.samples}
                          expanded={expandedCategory === 'place'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'place' ? null : 'place')
                          }
                        >
                          <select
                            value={exportOptions.placeUrlsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                placeUrlsStrategy: e.target
                                  .value as ExportConflictOptions['placeUrlsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.descriptions.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictDescriptions')}
                          count={conflictReport.descriptions.count}
                          samples={conflictReport.descriptions.samples}
                          expanded={expandedCategory === 'desc'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'desc' ? null : 'desc')
                          }
                        >
                          <select
                            value={exportOptions.descriptionsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                descriptionsStrategy: e.target
                                  .value as ExportConflictOptions['descriptionsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.charsetOrIconUri.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictMeta')}
                          count={conflictReport.charsetOrIconUri.count}
                          samples={conflictReport.charsetOrIconUri.samples}
                          expanded={expandedCategory === 'meta'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'meta' ? null : 'meta')
                          }
                        >
                          <select
                            value={exportOptions.metaStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                metaStrategy: e.target.value as ExportConflictOptions['metaStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep-raw">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.fileUrls.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictFileUrls')}
                          count={conflictReport.fileUrls.count}
                          samples={conflictReport.fileUrls.samples}
                          expanded={expandedCategory === 'file'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'file' ? null : 'file')
                          }
                        >
                          <select
                            value={exportOptions.fileUrlsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                fileUrlsStrategy: e.target
                                  .value as ExportConflictOptions['fileUrlsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="keep">{formatT(lang, 'strategyKeepRaw')}</option>
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}

                      {conflictReport.invalidOrEmptyUrls.count > 0 && (
                        <ConflictOptionRow
                          title={formatT(lang, 'conflictInvalidUrls')}
                          count={conflictReport.invalidOrEmptyUrls.count}
                          samples={conflictReport.invalidOrEmptyUrls.samples}
                          expanded={expandedCategory === 'invalid'}
                          onToggleSamples={() =>
                            setExpandedCategory(expandedCategory === 'invalid' ? null : 'invalid')
                          }
                        >
                          <select
                            value={exportOptions.invalidUrlsStrategy}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                invalidUrlsStrategy: e.target
                                  .value as ExportConflictOptions['invalidUrlsStrategy'],
                              }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <option value="omit">{formatT(lang, 'strategyOmit')}</option>
                            <option value="keep">{formatT(lang, 'strategyKeepRaw')}</option>
                          </select>
                        </ConflictOptionRow>
                      )}
                    </div>
                  )}

                  {conflictReport.duplicateUrls.count > 0 && (
                    <ConflictOptionRow
                      title={formatT(lang, 'conflictDuplicates')}
                      count={conflictReport.duplicateUrls.count}
                      samples={conflictReport.duplicateUrls.samples}
                      expanded={expandedCategory === 'dup'}
                      onToggleSamples={() =>
                        setExpandedCategory(expandedCategory === 'dup' ? null : 'dup')
                      }
                    >
                      <select
                        value={exportOptions.duplicateUrlsStrategy}
                        onChange={(e) =>
                          setExportOptions((prev) => ({
                            ...prev,
                            duplicateUrlsStrategy: e.target
                              .value as ExportConflictOptions['duplicateUrlsStrategy'],
                          }))
                        }
                        className="mt-1.5 min-h-[40px] w-full rounded-xl border px-2.5 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                        }}
                      >
                        <option value="keep">{formatT(lang, 'strategyKeepDuplicates')}</option>
                        <option value="deduplicate">{formatT(lang, 'strategyDeduplicate')}</option>
                      </select>
                    </ConflictOptionRow>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={!hasData || isBusy}
                onClick={() => onRunExport(exportTarget, exportOptions)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-40"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
              >
                <Download className="h-4 w-4" />
                <span>{formatT(lang, 'downloadExportBtn')}</span>
              </button>
            </>
          )}

          {tab === 'backup' && (
            <div className="space-y-3.5">
              {/* Group 1: Export / Create Backup */}
              <div
                className="space-y-3 rounded-2xl border p-3.5 text-xs leading-relaxed"
                style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
              >
                <div>
                  <div className="mb-1 flex items-center gap-2 text-sm font-bold">
                    <FolderArchive className="h-4 w-4" style={{color: 'var(--accent)'}} />
                    <span>{formatT(lang, 'backupTitle')}</span>
                  </div>
                  <p style={{color: 'var(--text-muted)'}}>{formatT(lang, 'backupDesc')}</p>
                </div>

                <button
                  type="button"
                  disabled={!hasData || isBusy}
                  onClick={onExportBackup}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-40"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-fg)'}}
                >
                  <Download className="h-4 w-4" />
                  <span>{formatT(lang, 'exportBackupBtn')}</span>
                </button>
              </div>

              {/* Group 2: Restore from Backup (3 grouped controls) */}
              <div
                className="space-y-2.5 rounded-2xl border p-3.5"
                style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)'}}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className="min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor:
                        importMode === 'replace' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor:
                        importMode === 'replace' ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {formatT(lang, 'importReplace')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('append')}
                    className="min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor:
                        importMode === 'append' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor:
                        importMode === 'append' ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {formatT(lang, 'importAppend')}
                  </button>
                </div>

                <label
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  <FileUp className="h-4 w-4" style={{color: 'var(--accent)'}} />
                  <span>{formatT(lang, 'importBackupBtn')}</span>
                  <input
                    type="file"
                    accept=".json,.bmvault.json,application/json"
                    disabled={isBusy}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportBackupFile(f, importMode);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'apk' && (
            <div className="space-y-3 text-xs leading-relaxed">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Smartphone className="h-4 w-4" style={{color: 'var(--accent)'}} />
                <span>{formatT(lang, 'apkGuideTitle')}</span>
              </div>
              <p style={{color: 'var(--text-muted)'}}>{formatT(lang, 'apkGuideIntro')}</p>

              <div
                className="rounded-2xl border p-3.5"
                style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
              >
                <div className="font-bold">{formatT(lang, 'apkPwaTitle')}</div>
                <p className="mt-1" style={{color: 'var(--text-muted)'}}>
                  {formatT(lang, 'apkPwaDesc')}
                </p>
              </div>

              <div
                className="rounded-2xl border p-3.5"
                style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
              >
                <div className="font-bold">{formatT(lang, 'apkNativeTitle')}</div>
                <p className="mt-1" style={{color: 'var(--text-muted)'}}>
                  {formatT(lang, 'apkNativeDesc')}
                </p>
                <pre
                  className="font-mono-tabular mt-2 overflow-x-auto rounded-xl border p-2.5 text-[11px]"
                  style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)'}}
                >
{`npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init LinkLoom dev.linkloom.app --web-dir=dist
npx cap add android
npx cap sync android
# In android/: ./gradlew assembleRelease`}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ConflictRowProps {
  title: string;
  count: number;
  samples: ExportConflictReport['tags']['samples'];
  expanded: boolean;
  onToggleSamples: () => void;
  children?: React.ReactNode;
}

const ConflictOptionRow: React.FC<ConflictRowProps> = ({
  title,
  count,
  samples,
  expanded,
  onToggleSamples,
  children,
}) => (
  <div
    className="rounded-xl border p-2.5"
    style={{backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)'}}
  >
    <div className="flex items-center justify-between gap-2">
      <span className="font-semibold">{title}</span>
      <button
        type="button"
        onClick={onToggleSamples}
        className="font-mono-tabular min-h-[32px] rounded-lg px-2 text-[11px] font-semibold"
        style={{backgroundColor: 'var(--accent-soft)', color: 'var(--accent)'}}
      >
        {count.toLocaleString()} {expanded ? '▴' : '▾'}
      </button>
    </div>
    {children}
    {expanded && samples.length > 0 && (
      <div
        className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-xl border p-2 text-[11px]"
        style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
      >
        {samples.map((s) => (
          <div key={s.id} className="truncate">
            <span className="font-medium">{s.title}</span>{' '}
            <span className="font-mono-tabular opacity-75">({s.detail})</span>
          </div>
        ))}
      </div>
    )}
  </div>
);
