<p align="right"><sub>made with AI</sub></p>

# LinkLoom

**LinkLoom** is an offline bookmark manager for Android. The app stores all data locally and supports folders and tags, search, batch editing, drag-and-drop reordering, and backups. Compatible with any browser.

## Screenshots

<p align="center">
  <img src="public/assets/aistudio/2026-12-21-22-28-50-37b4_05a52573.png" alt="LinkLoom tablet layout" width="100%" />
</p>
<p align="center">
  <img src="public/assets/aistudio/2026-12-21-22-31-11-f454_510b31cc.png" alt="Mobile light theme" width="24%" />
  <img src="public/assets/aistudio/2026-12-21-22-31-48-e357_fabbb691.png" alt="Mobile dark theme" width="24%" />
  <img src="public/assets/aistudio/2026-12-21-22-34-37-3ff6_fe7d4e99.png" alt="Bookmark inspector" width="24%" />
  <img src="public/assets/aistudio/2026-12-21-22-38-41-4791_b998f984.png" alt="Settings panel" width="24%" />
</p>

## Features

- Offline bookmark storage in IndexedDB
- HTML bookmark import and export for Firefox (full formatting element compatibility) and Chromium, with pre-export conflict analysis
- Backups in `.bmvault.json` format
- Folders, nested items, separators, and tags
- Search across the entire library or inside the current folder
- Editing: copy, cut, paste, move, delete, and drag-and-drop
- Interface scaling, customizable columns, and sorting in tablet mode
- Light and dark themes
- Russian and English languages
- Receiving bookmarks from browsers via the system Share menu

## Tech Stack

- React 19
- TypeScript
- Vite 8
- Tailwind CSS 4
- IndexedDB
- Web Workers
- PWA / Workbox
- Capacitor 8 for Android
- Lucide React

## Roadmap

- Desktop browser extension and secure data sync
