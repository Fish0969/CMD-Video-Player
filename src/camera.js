// Shows a webcam live as coloured characters. The picture only goes to this window: nothing is
// saved and nothing is sent anywhere.

import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawBig } from './font.js';
import { BIG_TEXT_ROWS, LIFT } from './video.js';

// Every camera is brought to this size, so zooming never has to restart it.
const WIDTH = 640;
const HEIGHT = 360;
const FRAME_BYTES = WIDTH * HEIGHT * 3;
const HINT_SECONDS = 5;
const PATIENCE_SECONDS = 12;
const WHITE = [255, 255, 255];
const RED = [255, 70, 70];
// Programs that only pretend to be a camera go to the end of the list.
const VIRTUAL = /virtu|obs|live cam|droidcam|snap/i;

const SETTINGS_HELP = {
  win32: 'Also check Windows Settings > Privacy & security > Camera.',
  darwin: 'Also check System Settings > Privacy & Security > Camera, and allow your terminal there.',
}[process.platform] ?? 'Also check that your user may use it: sudo usermod -aG video $USER';

// Asks ffmpeg which devices there are. This does not switch any camera on.
function askForDevices(...input) {
  return new Promise((done) => {
    const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-list_devices', 'true', ...input], {
      stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true,
    });
    let text = '';
    ffmpeg.stderr.setEncoding('utf8');
    ffmpeg.stderr.on('data', (part) => { text += part; });
    ffmpeg.on('error', () => done(''));
    ffmpeg.on('close', () => done(text));
  });
}

// Each system has its own way to list cameras and to open one.
const SYSTEMS = {
  win32: {
    async names() {
      const text = await askForDevices('-f', 'dshow', '-i', 'dummy');
      return [...text.matchAll(/"([^"]+)" \((?:video|none|audio, video|video, audio)\)/g)].map((match) => match[1]);
    },
    input: (name) => ['-f', 'dshow', '-rtbufsize', '64M', '-i', `video=${name}`],
  },
  darwin: {
    async names() {
      const text = await askForDevices('-f', 'avfoundation', '-i', '');
      const [cameras] = text.split('AVFoundation audio devices');
      return [...cameras.matchAll(/\] \[\d+\] (.+)/g)].map((match) => match[1].trim()).filter((name) => !/^Capture screen/.test(name));
    },
    input: (name) => ['-f', 'avfoundation', '-framerate', '30', '-i', `${name}:none`],
  },
  linux: {
    // Linux keeps a small text file about every camera. Most cameras also have a second device
    // without a picture, which has another number than 0 in its "index" file.
    names() {
      const folder = '/sys/class/video4linux';
      const about = (device, file) => readFileSync(`${folder}/${device}/${file}`, 'utf8').trim();
      try {
        return readdirSync(folder).sort().filter((device) => about(device, 'index') === '0')
          .map((device) => `${about(device, 'name')} (/dev/${device})`);
      } catch {
        return []; // There has never been a camera.
      }
    },
    input: (name) => ['-f', 'v4l2', '-i', name.match(/\((\/dev\/\w+)\)$/)[1]],
  },
};
const system = SYSTEMS[process.platform] ?? SYSTEMS.linux;

export async function listCameras() {
  const names = await system.names();
  return [...names.filter((name) => !VIRTUAL.test(name)), ...names.filter((name) => VIRTUAL.test(name))];
}

// The choice made with "play camera choose" is kept in a small file.
const CHOICE = fileURLToPath(new URL('../.camera-choice.txt', import.meta.url));

export function readChosenCamera() {
  try {
    return readFileSync(CHOICE, 'utf8').trim();
  } catch {
    return ''; // Nothing has been chosen yet.
  }
}

export function saveChosenCamera(name) {
  try {
    writeFileSync(CHOICE, name);
  } catch {
    // Then it has to be chosen again next time.
  }
}

// Reads pictures and keeps only the newest one, because live means no waiting.
class Feed {
  constructor(input) {
    Object.assign(this, { newest: null, ended: false, error: '' });
    let frame = Buffer.allocUnsafe(FRAME_BYTES);
    let filled = 0;
    this.process = spawn('ffmpeg', [
      '-v', 'error', '-fflags', 'nobuffer', '-flags', 'low_delay', ...input, '-an', '-vf',
      `fps=30,scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease:flags=area,format=rgb24,pad=${WIDTH}:${HEIGHT}:-1:-1`,
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    this.process.stdout.on('data', (chunk) => {
      for (let at = 0; at < chunk.length;) {
        const taken = chunk.copy(frame, filled, at, at + FRAME_BYTES - filled);
        at += taken;
        filled += taken;
        if (filled === FRAME_BYTES) {
          this.newest = frame;
          frame = Buffer.allocUnsafe(FRAME_BYTES);
          filled = 0;
        }
      }
    });
    this.process.stderr.on('data', (text) => { this.error += text; });
    this.process.on('error', (error) => { this.error = error.message; this.ended = true; });
    this.process.on('close', () => { this.ended = true; });
  }

  stop() {
    this.process.kill();
    this.process.stdout?.destroy();
    this.process.stderr?.destroy();
  }
}

// For each place on the canvas: which part of the camera picture belongs there.
function ranges(size, offset, length, source) {
  return Array.from({ length: size }, (_, i) => {
    const from = Math.floor(((i - offset) * source) / length);
    const to = Math.max(from + 1, Math.floor(((i + 1 - offset) * source) / length));
    return from < 0 || to > source ? null : [from, to];
  });
}

// `cameras` is the list of names, `first` the place of the one to start with. Tests can pass
// their own `input` for ffmpeg instead of a real camera.
export function createCamera(cameras, first = 0, input = system.input) {
  let current = first;
  let feed = new Feed(input(cameras[current]));
  let picture = null;
  let mirrored = true;
  let frozen = false;
  let shownFor = 0;
  let hintUntil = HINT_SECONDS;
  let waited = 0;
  let layout;

  function buildLayout({ width, height, tiny }) {
    // Tiny characters are one pixel each, and twice as tall as wide.
    const tall = tiny ? 2 : 1;
    const w = Math.min(width, (height * tall * WIDTH) / HEIGHT);
    const h = (w * HEIGHT) / WIDTH / tall;
    return {
      size: `${width}x${height}`,
      across: ranges(width, (width - w) / 2, w, WIDTH),
      down: ranges(height, (height - h) / 2, h, HEIGHT),
    };
  }

  function drawPicture({ rgb, width, height }) {
    for (let y = 0, i = 0; y < height; y++) {
      const rows = layout.down[y];
      for (let x = 0; x < width; x++, i += 3) {
        const cols = layout.across[mirrored ? width - 1 - x : x];
        if (!rows || !cols) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        for (let row = rows[0]; row < rows[1]; row++) {
          for (let p = (row * WIDTH + cols[0]) * 3, end = (row * WIDTH + cols[1]) * 3; p < end; p += 3) {
            r += picture[p];
            g += picture[p + 1];
            b += picture[p + 2];
          }
        }
        const count = (rows[1] - rows[0]) * (cols[1] - cols[0]);
        rgb[i] = LIFT[Math.round(r / count)];
        rgb[i + 1] = LIFT[Math.round(g / count)];
        rgb[i + 2] = LIFT[Math.round(b / count)];
      }
    }
  }

  function drawHint(canvas) {
    const { cols, rows } = canvas;
    const state = picture ? (frozen ? 'PAUSED' : 'LIVE') : 'LOADING';
    if (rows >= BIG_TEXT_ROWS) {
      const dot = Math.max(1, Math.round((rows * 0.06) / 5));
      drawBig(canvas, 4 * dot, rows - 7 * dot, state, dot, picture && !frozen ? RED : WHITE);
      return;
    }
    const keys = `space pause   m mirror${cameras.length > 1 ? '   c next camera' : ''}   q quit`;
    const line = ` ${state}  ${cameras[current]}   ${keys}`;
    // Only plain letters fit into one character each.
    canvas.text(0, rows - 1, line.replace(/[^\x20-\x7e]/g, '?').slice(0, cols).padEnd(cols), WHITE);
    canvas.text(1, rows - 1, state, picture && !frozen ? RED : WHITE);
  }

  return {
    finished: false,
    // Cameras are noisy, so small colour changes are not worth sending.
    tolerance: 14,
    mostDetail: 250000,
    tinyLetters: true,

    draw(canvas, seconds) {
      shownFor += seconds;
      if (layout?.size !== `${canvas.width}x${canvas.height}`) layout = buildLayout(canvas);
      if (feed.newest && !frozen) picture = feed.newest;
      if (!picture) {
        waited += seconds;
        if (feed.ended || waited > PATIENCE_SECONDS) {
          const reason = feed.error.trim().split('\n').pop();
          throw new Error(`The camera "${cameras[current]}" gives no picture. Is another program using it?\n`
            + `${SETTINGS_HELP}${reason ? `\n(${reason})` : ''}`);
        }
      } else if (feed.ended) {
        this.finished = true;
      }
      canvas.clear();
      if (picture) drawPicture(canvas);
      canvas.toCharacters();
      if (!picture || frozen || shownFor < hintUntil) drawHint(canvas);
    },

    // Returns true when the key means something here.
    key(name) {
      if (name === ' ') frozen = !frozen;
      else if (name === 'm') mirrored = !mirrored;
      else if (name === 'c' && cameras.length > 1) {
        // A camera can be busy until it is really switched off, so stop the old one first.
        feed.stop();
        current = (current + 1) % cameras.length;
        feed = new Feed(input(cameras[current]));
        picture = null;
        frozen = false;
        waited = 0;
      } else if (name !== 'r') return false;
      hintUntil = shownFor + HINT_SECONDS;
      return true;
    },

    stop() {
      feed.stop();
    },
  };
}
