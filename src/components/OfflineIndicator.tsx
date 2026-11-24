import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import type {Language} from '../types/bookmarks';
import {formatT} from '../utils/i18n';

interface Props {
  lang: Language;
}

export const OfflineIndicator: React.FC<Props> = ({lang}) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="flex items-center gap-2 border-b px-3 py-1.5 text-xs font-medium"
      style={{
        backgroundColor: 'rgba(217, 119, 6, 0.14)',
        borderColor: 'rgba(217, 119, 6, 0.35)',
        color: 'var(--text-main)',
      }}
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
      <span className="truncate">{formatT(lang, 'offlineMode')}</span>
    </div>
  );
};
