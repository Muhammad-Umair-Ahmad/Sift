<div align="center">
  <img src="public/app-icon.png" alt="Sift Icon" width="96" height="96" />
  <h1>Sift</h1>
  <p><strong>Offline macOS file triage &amp; organization studio</strong> — swipe, bucket, and analyze any media or document.</p>

  <p>
    <img src="https://img.shields.io/badge/platform-macOS-black?style=flat-square&logo=apple" alt="macOS" />
    <img src="https://img.shields.io/badge/Electron-34-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron 34" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  </p>
</div>

---

## Overview

**Sift** is a fast, 100% offline desktop studio for macOS built to help you clean up, sort, and organize large folders of photos, videos, documents, and mixed files without uploading anything to the cloud.

## Features

- **Swipe Triage Deck** — Rapidly sort files into **Save**, **Think**, or **Delete** zones with keyboard shortcuts or mouse/trackpad gestures.
- **Custom Buckets** — Route saved files directly into nested custom buckets as you triage.
- **Rich Previews & Quick Look** — Inspect images, videos, audio, text files, or trigger native macOS Quick Look (`Space`) right inside the app.
- **Library Table & Bulk Actions** — Switch to table view to filter, search, rename, or bulk-move files across zones.
- **Analytics Dashboard** — Visualize storage reclaimed, file type breakdowns, and session progress.
- **Safe Staging & Undo** — Undo triage actions, restore files to their original locations, or export sorted buckets when you're ready.

## Getting Started

### Prerequisites

- **macOS** (Apple Silicon / Intel)
- **Node.js** 18+ and **npm**

### Development

```bash
# Install dependencies
npm install

# Run Vite + Electron in development mode
npm run dev
```

### Build

```bash
# Type-check and build frontend + Electron main process
npm run build

# Package Sift.app into release/
npm run dist:mac
```

## Tech Stack

- **Desktop:** Electron 34, `electron-builder`
- **Frontend:** React 19, TypeScript, Vite
- **UI & Charts:** `lucide-react`, `recharts`
