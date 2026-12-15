// Brings the letters back to their normal size for the menus. Terminals have no command for that,
// so a small helper presses their key for it, Ctrl + 0. Only Windows Terminal is supported:
// elsewhere the menus just use big letters.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/zoom-key.ps1', import.meta.url));
let helper;
let normal;

// Called with the window size whenever a menu opens. The first time nothing is zoomed yet.
export function resetZoom([cols, rows]) {
  if (process.platform !== 'win32') return;
  if (!helper) {
    // PowerShell needs a second to start, so it waits in the background from the beginning.
    normal = cols * rows;
    helper = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT], {
      stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true,
    });
    helper.on('error', () => {});
    helper.stdin.on('error', () => {});
  } else if (cols * rows > normal * 1.1) {
    helper.stdin.write('\n');
  }
}
