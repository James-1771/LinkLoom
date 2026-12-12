import type {AppSettings, BookmarkNode, IconRecord} from '../types/bookmarks';

const DB_NAME = 'markvault_offline_db';
const DB_VERSION = 1;
const STORE_NODES = 'nodes';
const STORE_ICONS = 'icons';
const STORE_SETTINGS = 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NODES)) {
        const nodeStore = db.createObjectStore(STORE_NODES, {keyPath: 'id'});
        nodeStore.createIndex('parentId', 'parentId', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_ICONS)) {
        db.createObjectStore(STORE_ICONS, {keyPath: 'hash'});
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, {keyPath: 'key'});
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB blocked by another open tab'));
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

export async function estimateStorageUsage(): Promise<{usageBytes: number; quotaBytes: number} | null> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function getAllNodes(): Promise<BookmarkNode[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NODES, 'readonly');
    const store = tx.objectStore(STORE_NODES);
    const req = store.getAll();
    let result: BookmarkNode[] = [];
    req.onsuccess = () => {
      result = (req.result as BookmarkNode[]) || [];
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? req.error ?? new Error('Failed to read bookmarks'));
    tx.onabort = () => reject(tx.error ?? req.error ?? new Error('Bookmark read was aborted'));
  });
}

export async function getAllIcons(): Promise<IconRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ICONS, 'readonly');
    const store = tx.objectStore(STORE_ICONS);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as IconRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getIconsByHashes(hashes: string[]): Promise<Record<string, string>> {
  if (hashes.length === 0) return {};
  const db = await openDb();
  const result: Record<string, string> = {};
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ICONS, 'readonly');
    const store = tx.objectStore(STORE_ICONS);
    for (const h of hashes) {
      const req = store.get(h);
      req.onsuccess = () => {
        const rec = req.result as IconRecord | undefined;
        if (rec) result[h] = rec.dataUri;
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return result;
}

export async function putNodesBatch(
  nodes: BookmarkNode[],
  onProgress?: (percent: number) => void
): Promise<void> {
  if (nodes.length === 0) return;
  const db = await openDb();
  const chunkSize = 2500;
  for (let i = 0; i < nodes.length; i += chunkSize) {
    const slice = nodes.slice(i, i + chunkSize);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NODES, 'readwrite');
      const store = tx.objectStore(STORE_NODES);
      for (const node of slice) {
        store.put(node);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (onProgress) {
      onProgress(Math.min(100, Math.round(((i + slice.length) / nodes.length) * 100)));
    }
  }
}

export async function putIconsBatch(icons: IconRecord[]): Promise<void> {
  if (icons.length === 0) return;
  const db = await openDb();
  const chunkSize = 1000;
  for (let i = 0; i < icons.length; i += chunkSize) {
    const slice = icons.slice(i, i + chunkSize);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ICONS, 'readwrite');
      const store = tx.objectStore(STORE_ICONS);
      for (const icon of slice) {
        store.put(icon);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

export async function deleteNodesBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDb();
  const chunkSize = 2500;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const slice = ids.slice(i, i + chunkSize);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NODES, 'readwrite');
      const store = tx.objectStore(STORE_NODES);
      for (const id of slice) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

async function writeBookmarkDataAtomically(
  nodes: BookmarkNode[],
  icons: IconRecord[],
  options: {replace: boolean; onProgress?: (percent: number) => void}
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_NODES, STORE_ICONS], 'readwrite');
    const nodeStore = tx.objectStore(STORE_NODES);
    const iconStore = tx.objectStore(STORE_ICONS);
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      reject(tx.error ?? new Error('IndexedDB transaction failed'));
    };

    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    tx.onerror = fail;
    tx.onabort = fail;

    if (options.replace) {
      nodeStore.clear();
      iconStore.clear();
    }

    const total = icons.length + nodes.length;
    let written = 0;
    const reportProgress = () => {
      written += 1;
      if (options.onProgress && (written % 500 === 0 || written === total)) {
        options.onProgress(total === 0 ? 100 : Math.round((written / total) * 100));
      }
    };

    try {
      for (const icon of icons) {
        iconStore.put(icon);
        reportProgress();
      }
      for (const node of nodes) {
        nodeStore.put(node);
        reportProgress();
      }
      if (total === 0) options.onProgress?.(100);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        // The transaction may already have been aborted by IndexedDB.
      }
      if (!settled) {
        settled = true;
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    }
  });
  void requestPersistentStorage();
}

/** Replaces nodes and icons in one read-write transaction, so a failed restore rolls back. */
export async function replaceAllBookmarkData(
  nodes: BookmarkNode[],
  icons: IconRecord[],
  onProgress?: (percent: number) => void
): Promise<void> {
  await writeBookmarkDataAtomically(nodes, icons, {replace: true, onProgress});
}

/** Adds imported nodes and icons in one transaction without exposing a partial import. */
export async function appendBookmarkData(
  nodes: BookmarkNode[],
  icons: IconRecord[],
  onProgress?: (percent: number) => void
): Promise<void> {
  await writeBookmarkDataAtomically(nodes, icons, {replace: false, onProgress});
}

export async function clearAllBookmarkData(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_NODES, STORE_ICONS], 'readwrite');
    tx.objectStore(STORE_NODES).clear();
    tx.objectStore(STORE_ICONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put({key: 'app_settings', value: settings});
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSettings(): Promise<Partial<AppSettings> | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get('app_settings');
    let result: Partial<AppSettings> | null = null;
    req.onsuccess = () => {
      const row = req.result as {key: string; value: Partial<AppSettings>} | undefined;
      result = row?.value ?? null;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? req.error ?? new Error('Failed to read settings'));
    tx.onabort = () => reject(tx.error ?? req.error ?? new Error('Settings read was aborted'));
  });
}
