// Finds a video anywhere on the computer by its name.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VIDEO_FILE = /\.(mp4|webm|mkv|mov|avi|wmv|m4v|ogv|gif)$/i;

// System, program and game folders: many files, but nobody keeps videos there.
const SKIP = new Set([
  'windows', 'program files', 'program files (x86)', 'programdata', 'appdata', 'node_modules',
  '$recycle.bin', 'system volume information', 'recovery', '$winreagent', 'steamapps', 'xboxgames',
  'riot games', 'epic games', 'curseforge', 'windowsapps', 'msocache', 'onedrivetemp',
  'library', 'lost+found',
]);
// The last one is the photo library of macOS, which is a folder too.
const isSkipped = (folder) => folder.startsWith('.') || SKIP.has(folder.toLowerCase()) || folder.endsWith('.photoslibrary');

const MOST_SUGGESTIONS = 10;
// After looking through everything, trust that list for an hour.
const LIST_LASTS_MS = 60 * 60 * 1000;
const LIST_FILE = fileURLToPath(new URL('../.video-cache.json', import.meta.url));

// Every video seen while searching is remembered, so most later searches are instant.
function readList() {
  try {
    const { videos, completeAt } = JSON.parse(readFileSync(LIST_FILE, 'utf8'));
    return { videos: new Set(videos), completeAt: completeAt ?? 0 };
  } catch {
    return { videos: new Set(), completeAt: 0 };
  }
}

function saveList(videos, completeAt) {
  try {
    writeFileSync(LIST_FILE, JSON.stringify({ completeAt, videos: [...videos] }, null, 1));
  } catch {
    // Without the list it only has to search again.
  }
}

// The likely places first, then every drive.
function places() {
  const home = homedir();
  const likely = ['Videos', 'Movies', 'Downloads', 'Desktop', 'Pictures', 'Documents'].map((folder) => join(home, folder));
  const drives = process.platform === 'win32'
    ? [...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter) => `${letter}:\\`)
    // USB sticks, other disks and shared folders show up here on macOS and Linux.
    : [home, '/Volumes', '/media', '/run/media', '/mnt'];
  return [...likely, ...drives].filter((folder) => existsSync(folder));
}

// Returns { path } for an exact match, or { suggestions } with similar names.
// `isCancelled` is asked now and then, so a long search can be stopped.
export async function searchComputer(wanted, isCancelled = () => false) {
  const name = wanted.toLowerCase();
  const isExact = (path) => {
    const { base, name: withoutExtension } = parse(path.toLowerCase());
    return base === name || withoutExtension === name;
  };
  const similar = (paths) => [...paths]
    .filter((path) => parse(path).base.toLowerCase().includes(name) && existsSync(path))
    .slice(0, MOST_SUGGESTIONS);

  const list = readList();
  const known = [...list.videos].find((path) => isExact(path) && existsSync(path));
  if (known) return { path: known };
  if (Date.now() - list.completeAt < LIST_LASTS_MS) {
    const suggestions = similar(list.videos);
    if (suggestions.length) return { suggestions };
  }

  const found = new Set();
  const visited = new Set();
  const live = process.stdout.isTTY;
  let shown = performance.now();
  const clearLine = () => live && process.stdout.write('\r\x1b[K');

  // All places at once, one folder level at a time, because videos are rarely buried deep.
  let level = places();
  while (level.length) {
    const next = [];
    for (const folder of level) {
      if (visited.has(folder)) continue;
      visited.add(folder);
      let entries;
      try {
        entries = readdirSync(folder, { withFileTypes: true });
      } catch {
        continue; // Not allowed to look in here.
      }
      let match;
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (!isSkipped(entry.name)) next.push(join(folder, entry.name));
        } else if (VIDEO_FILE.test(entry.name)) {
          const path = join(folder, entry.name);
          found.add(path);
          if (!match && isExact(path)) match = path;
        }
      }
      if (match) {
        clearLine();
        saveList(new Set([...list.videos, ...found]), list.completeAt);
        return { path: match };
      }
      if (performance.now() - shown > 200) {
        shown = performance.now();
        if (live) process.stdout.write(`\r\x1b[KSearching ${process.platform === 'win32' ? parse(folder).root : 'this computer'} ... ${found.size} videos seen (Ctrl + C to stop)`);
        await new Promise((resolve) => { setImmediate(resolve); });
        if (isCancelled()) {
          clearLine();
          return { suggestions: [], cancelled: true };
        }
      }
    }
    level = next;
  }
  clearLine();
  saveList(found, Date.now());
  return { suggestions: similar(found) };
}
