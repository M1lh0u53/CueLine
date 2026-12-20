# CueLine

A dark-mode synced lyrics companion web app for VLC Media Player. CueLine polls a local VLC bridge, cleans music video filenames automatically, fetches synced lyrics from `lrclib.net`, and supports optional in-browser video playback behind or beside the lyrics.

## Key Features

- **Real-Time VLC Polling (`500ms`)**: Polls a configurable local bridge endpoint (default: `http://localhost:3006/status`) with optional Basic Auth password support, tolerant retry handling for brief startup stalls, and live **Connected / Paused / Disconnected** status indicators.
- **Smooth Monotonic Playback Clock**: Interpolates playback time at 60fps between polls while preventing backward jumps caused by VLC's integer-second timestamps, so lyric lines never replay unexpectedly.
- **Automatic Filename Cleanup & Lyrics Lookup**: Strips common music video tags (`(Official Music Video)`, `[4K]`, `HD`, codecs, extensions like `.mp4`/`.mkv`, track numbers, and surrounding quotes), infers `Artist - Title` pairs from filenames when metadata is empty, and queries `lrclib.net` (`/api/get` with ranked `/api/search` fallback).
- **Manual Search & Alternative Matching**: Slide-over search drawer displaying `lrclib.net` results with track title, artist, album, duration, and type (`Synced`, `Plain`, or `Instrumental`) so you can swap matches anytime.
- **Local `.lrc` & `.txt` Support**: Full drag-and-drop overlay and file picker supporting standard `[mm:ss.xx]` / `[mm:ss.xxx]` timestamps, multiple timestamps per line, LRC header tags (`[ti:]`, `[ar:]`, `[al:]`, `[offset:]`), and plain unsynced lyrics.
- **Centered Synced Lyrics Stage**: Smooth, GPU-scaled lyrics with custom cubic-eased auto-scrolling, top/bottom fade masks, clean plain-text reading mode, manual scroll pause with a **Sync to current line** button, and click-to-align on any synced lyric line during playback.
- **Timing Offset Controls**: Adjust sync in **`-0.5s` / `+0.5s`** increments or reset to `0.0s` to compensate for long music video intros or skits.
- **Per-Track Browser Memory**: Automatically saves your chosen lyrics match (including local files), timing offset, bridge settings, video mode, and framing preference in `localStorage` (up to 150 saved tracks with automatic pruning).
- **Optional VLC Video Mirroring**: Stream the currently playing VLC video muted right inside Chrome across any folder or drive (via the bridge's `/video` route). Switch between **Off**, **Behind lyrics** (with **Fill screen** or **Original ratio** framing), and **Side by side** mode while VLC handles audio playback.
- **Minimal Now Playing Bar & Theater Mode**: Displays cleaned title, artist, saved/source label, thin progress bar, and tabular elapsed/total timecodes, plus a distraction-free **Theater / Fullscreen** toggle for second monitors or TVs.
- **Keyboard Shortcuts**:
  - `Left Arrow` / `[` — Delay lyrics by `-0.5s`
  - `Right Arrow` / `]` — Advance lyrics by `+0.5s`
  - `0` / `R` — Reset timing offset to `0.0s`
  - `S` / `/` — Toggle lyrics search drawer
  - `V` — Cycle video mode (`Off` → `Behind lyrics` → `Side by side`)
  - `T` / `F` — Toggle Theater / Fullscreen mode
  - `Esc` — Close open drawer or exit Theater mode

## Tech Stack

- **Framework**: React 19, TypeScript
- **Build Tool**: Vite 8
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`), `Plus Jakarta Sans`, `DM Sans`, and `JetBrains Mono` (Google Fonts)
- **Icons**: `lucide-react`
- **External API**: [`lrclib.net`](https://lrclib.net) public lyrics API (`/api/get` and `/api/search`) — no API key required
- **Local Persistence**: Browser `localStorage` (bridge settings, video display mode/framing, saved track lyrics & timing offsets)
- **Template Dependencies**: `express`, `dotenv`, and `@google/genai` are included in `package.json` from the base project template, though CueLine runs purely client-side and does not require a backend or Gemini API key.

## Prerequisites & Local Setup

### Prerequisites

- **Node.js** 18+ (for running the app and optional local VLC bridge script)
- **npm** (included with Node.js)
- **VLC Media Player** (optional — you can still search `lrclib.net` or drop `.lrc`/`.txt` files without VLC running)

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables (Optional)

CueLine runs completely in the browser and **does not require any API keys**. If you want a local `.env` file matching the template:

```bash
cp .env.example .env
```

The template `.env.example` defines:

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```

Neither variable is read by the CueLine frontend.

### 3. Run the Development Server

```bash
npm run dev
```

Open **`http://localhost:3000`** in your browser.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server on `http://localhost:3000` |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist/` and compiled artifacts |

---

## Connecting VLC Media Player

### 1. Enable VLC's Built-In Web Interface

1. Open VLC and go to **Tools → Preferences** (Mac: **VLC → Settings**).
2. Select **All** under **Show settings** (bottom left).
3. Go to **Interface → Main interfaces** and enable **Web**.
4. Expand **Main interfaces → Lua**, set a password under **Lua HTTP → Password** (e.g., `vlcpass`).
5. Click **Save** and **restart VLC**.

### 2. Expected Bridge JSON Format

CueLine polls `http://localhost:3006/status` every `500ms` (configurable in the **Bridge** panel) and expects JSON matching:

```json
{
  "isPlaying": true,
  "title": "",
  "artist": "",
  "currentTime": 42,
  "duration": 215,
  "filename": "Artist - Song Title (Official Music Video).mp4",
  "videoUrl": "http://localhost:3006/video?v=1"
}
```

- `videoUrl` is optional and only needed for **Behind lyrics** / **Side by side** video mirroring.
- Your local bridge must send CORS headers (`Access-Control-Allow-Origin: *`, and `Access-Control-Allow-Private-Network: true` when accessed from an HTTPS origin).

### 3. Sample Local Bridge (`vlc-bridge.mjs`)

Save this standalone script anywhere on your computer (no extra npm packages required), set `VLC_PASSWORD` to match VLC, and run `node vlc-bridge.mjs`:

```js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 3006;
const VLC_BASE = 'http://127.0.0.1:8080';
const VLC_PASSWORD = process.env.VLC_PASSWORD || 'vlcpass';

const authHeader = 'Basic ' + Buffer.from(`:${VLC_PASSWORD}`).toString('base64');
const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
};

let currentFilePath = '';
let lastFilename = '';
let lastPlaylistCheck = 0;
let videoVersion = 0;

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Range');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

function findCurrentNode(node) {
  if (!node || typeof node !== 'object') return null;
  if (node.current === 'current' && typeof node.uri === 'string') return node;
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const found = findCurrentNode(child);
      if (found) return found;
    }
  }
  return null;
}

async function refreshCurrentFilePath(filename) {
  const now = Date.now();
  if (filename === lastFilename && currentFilePath && now - lastPlaylistCheck < 2500) return;
  lastPlaylistCheck = now;
  lastFilename = filename;

  try {
    const res = await fetch(`${VLC_BASE}/requests/playlist.json`, {
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return;
    const node = findCurrentNode(await res.json());
    if (!node?.uri?.startsWith('file://')) {
      currentFilePath = '';
      return;
    }
    const resolved = fileURLToPath(node.uri);
    const ext = path.extname(resolved).toLowerCase();
    if (MIME_TYPES[ext] && fs.existsSync(resolved)) {
      if (resolved !== currentFilePath) {
        currentFilePath = resolved;
        videoVersion += 1;
      }
    } else {
      currentFilePath = '';
    }
  } catch {
    // Keep last known file path on brief VLC stalls
  }
}

function serveCurrentVideo(req, res) {
  if (!currentFilePath || !fs.existsSync(currentFilePath)) {
    res.writeHead(404);
    res.end('No video available');
    return;
  }
  const contentType = MIME_TYPES[path.extname(currentFilePath).toLowerCase()] || 'application/octet-stream';
  const fileSize = fs.statSync(currentFilePath).size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');

  if (range) {
    const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
    const start = Number.parseInt(startStr, 10);
    const end = endStr ? Number.parseInt(endStr, 10) : fileSize - 1;
    if (!Number.isFinite(start) || start >= fileSize || end >= fileSize || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(currentFilePath, { start, end });
    stream.on('error', () => res.destroy());
    req.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Length': fileSize });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(currentFilePath);
  stream.on('error', () => res.destroy());
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.url?.startsWith('/video')) return serveCurrentVideo(req, res);
  if (req.url?.startsWith('/status')) {
    try {
      const vlcRes = await fetch(`${VLC_BASE}/requests/status.json`, {
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(2000),
      });
      if (!vlcRes.ok) throw new Error(`VLC returned ${vlcRes.status}`);
      const data = await vlcRes.json();
      const meta = data?.information?.category?.meta ?? {};
      const filename = meta.filename || '';
      await refreshCurrentFilePath(filename);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          isPlaying: data.state === 'playing',
          title: meta.title || '',
          artist: meta.artist || '',
          currentTime: Number(data.time) || 0,
          duration: Number(data.length) || 0,
          filename,
          videoUrl: currentFilePath ? `http://localhost:${PORT}/video?v=${videoVersion}` : '',
        })
      );
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    }
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`VLC bridge running at http://localhost:${PORT}/status`);
});
```

---

## Project Structure

```text
.
├── .env.example                 # Template environment variables (none required for CueLine)
├── index.html                   # App entry HTML, metadata, and Google Fonts imports
├── metadata.json                # Application name and description
├── package.json                 # Dependencies and npm scripts
├── tsconfig.json                # TypeScript configuration
├── vite.config.ts               # Vite + React + Tailwind v4 configuration
└── src/
    ├── main.tsx                 # React root mount
    ├── index.css                # Tailwind v4 theme tokens, lyrics fade mask, and scrollbars
    ├── App.tsx                  # Main app orchestration, shortcuts, persistence, and theater mode
    ├── components/
    │   ├── ConnectionPanel.tsx  # Collapsible VLC bridge URL and optional password settings
    │   ├── DropOverlay.tsx      # Full-viewport drag-and-drop overlay for .lrc/.txt files
    │   ├── Header.tsx           # Top bar with live status, Video menu, Search, Load File, and Theater toggle
    │   ├── LyricsStage.tsx      # Auto-scrolling synced lyrics viewport, plain mode, and empty/loading states
    │   ├── NowPlayingBar.tsx    # Bottom bar with progress line, timecodes, saved badge, and offset controls
    │   ├── SearchDrawer.tsx     # Manual lrclib.net search slide-over panel
    │   └── VideoLayer.tsx       # Muted VLC-synced video layer (backdrop fill/contain and split modes)
    ├── hooks/
    │   └── useVlcPolling.ts     # 500ms VLC bridge polling hook with smooth monotonic clock interpolation
    ├── types/
    │   └── lyrics.ts            # Shared TypeScript interfaces for VLC status, lyrics, and display modes
    └── utils/
        ├── lrcParser.ts         # LRC parser, plain lyrics builder, binary active-line lookup, formatters
        ├── lrclib.ts            # lrclib.net API client with exact lookup, search, and candidate scoring
        ├── trackCleaner.ts      # Filename noise tag removal, quote stripping, and Artist - Title parsing
        └── trackMemory.ts       # Per-track localStorage persistence for lyrics matches and timing offsets
```

## Notes

- Browser video playback works best with `.mp4`, `.m4v`, `.webm`, and `.mov` files; some `.mkv` audio/video codecs cannot be decoded natively in Chrome.
- If your browser prompts for **Local Network Access** when accessing `http://localhost:3006` from an HTTPS origin, click **Allow**.
