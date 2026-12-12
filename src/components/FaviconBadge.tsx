import React, {useEffect, useState} from 'react';
import {Folder, Globe, Sparkles} from 'lucide-react';
import {getIconsByHashes} from '../db/indexedDb';
import {isSafeIconDataUri} from '../utils/browserLaunch';

const iconMemoryCache = new Map<string, string>();
const MAX_CACHE = 2500;
let queuedHashes = new Set<string>();
let flushTimer: number | null = null;
const waiters = new Map<string, Array<(uri: string | undefined) => void>>();

function enqueueIconFetch(hash: string, cb: (uri: string | undefined) => void) {
  if (iconMemoryCache.has(hash)) {
    cb(iconMemoryCache.get(hash));
    return;
  }
  let list = waiters.get(hash);
  if (!list) {
    list = [];
    waiters.set(hash, list);
  }
  list.push(cb);
  queuedHashes.add(hash);

  if (flushTimer === null) {
    flushTimer = window.setTimeout(async () => {
      flushTimer = null;
      const batch = Array.from(queuedHashes);
      queuedHashes = new Set();
      try {
        const fetched = await getIconsByHashes(batch);
        for (const h of batch) {
          const rawUri = fetched[h];
          const uri = isSafeIconDataUri(rawUri) ? rawUri : undefined;
          if (uri) {
            if (iconMemoryCache.size >= MAX_CACHE) {
              const firstKey = iconMemoryCache.keys().next().value;
              if (firstKey) iconMemoryCache.delete(firstKey);
            }
            iconMemoryCache.set(h, uri);
          }
          const cbs = waiters.get(h);
          waiters.delete(h);
          if (cbs) cbs.forEach((fn) => fn(uri));
        }
      } catch {
        for (const h of batch) {
          const cbs = waiters.get(h);
          waiters.delete(h);
          if (cbs) cbs.forEach((fn) => fn(undefined));
        }
      }
    }, 20);
  }
}

export function clearIconMemoryCache() {
  iconMemoryCache.clear();
}

interface Props {
  type: 'folder' | 'bookmark' | 'separator';
  iconHash?: string;
  isSpecialPlace?: boolean;
  size?: number;
}

export const FaviconBadge: React.FC<Props> = ({type, iconHash, isSpecialPlace, size = 20}) => {
  const [src, setSrc] = useState<string | undefined>(() =>
    iconHash ? iconMemoryCache.get(iconHash) : undefined
  );

  useEffect(() => {
    if (!iconHash) {
      setSrc(undefined);
      return;
    }
    const cached = iconMemoryCache.get(iconHash);
    if (cached) {
      setSrc(cached);
      return;
    }
    let alive = true;
    enqueueIconFetch(iconHash, (uri) => {
      if (alive) setSrc(uri);
    });
    return () => {
      alive = false;
    };
  }, [iconHash]);

  if (type === 'folder') {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-lg"
        style={{
          width: size + 10,
          height: size + 10,
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent)',
        }}
      >
        <Folder className="h-4 w-4" />
      </span>
    );
  }

  if (src) {
    return (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border"
        style={{
          width: size + 10,
          height: size + 10,
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-elevated)',
        }}
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          className="h-4 w-4 object-contain"
          onError={() => setSrc(undefined)}
        />
      </span>
    );
  }

  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-lg border"
      style={{
        width: size + 10,
        height: size + 10,
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-surface)',
        color: 'var(--text-muted)',
      }}
    >
      {isSpecialPlace ? <Sparkles className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
    </span>
  );
};
