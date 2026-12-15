import { fileURLToPath } from 'node:url';
import { Canvas } from './canvas.js';
import { listen } from './keyboard.js';

const ESC = '\x1b[';
const WINDOWS = process.platform === 'win32';
// Terminals on Linux and macOS are often white or see-through, and the pictures need black.
export const BLACK = WINDOWS ? '' : `${ESC}48;5;16m`;
// The Terminal app of macOS only got all the colours recently, and says so in COLORTERM.
const ALL_COLORS = /truecolor|24bit/.test(process.env.COLORTERM ?? '')
  || !(process.env.TERM_PROGRAM === 'Apple_Terminal' || process.env.TERM === 'linux');
// Full-screen programs normally get the mouse wheel as arrow keys (mode 1007).
// Turning that off leaves Ctrl + wheel free for the terminal's own zoom.
// Mode 2004 marks pasted text, which is how a dropped file arrives.
const ENTER = `${ESC}?1049h${ESC}?1007l${ESC}?2004h${ESC}?25l${ESC}?7l${BLACK}${ESC}2J`;
const LEAVE = `${ESC}0m${ESC}?7h${ESC}?25h${ESC}?1049l`;
const FRAME_MS = 1000 / 30;

// Ctrl + wheel zooms the terminal itself. Once the letters are so small that this many fit in
// the window, the program asks for the wheel (mode 1000), so the terminal stops zooming out.
const ZOOM_STOP = 60000;
const HOLD_WHEEL = `${ESC}?1000h${ESC}?1006h`;
const FREE_WHEEL = `${ESC}?1003l${ESC}?1000l${ESC}?1006l`;
// Videos want to know about every mouse movement (mode 1003).
const HOLD_MOUSE = `${ESC}?1003h${ESC}?1006h`;
const MOUSE_EVENT = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g;
// The button number is made of bits.
const CTRL = 16;
const MOVING = 32;
const WHEEL = 64;
const REGRIP_MS = 1200;
// Videos take the mouse back sooner, because a free mouse selects text by accident.
const REGRIP_MOUSE_MS = 700;
// Older versions of Node.js cannot read the wheel on Windows and would never let go of it.
const [major, minor] = process.versions.node.split('.').map(Number);
const CAN_READ_WHEEL = !WINDOWS || major > 24 || (major === 24 && minor >= 2);

// Beyond this the picture is drawn with bigger dots instead of more detail.
const MOST_DETAIL = 80000;
// Letters are tiny when this many fit in the window.
const TINY = 40000;
// Drawings stand still when there are more characters than this. Videos keep playing.
const MOST_MOVING = 250000;

const SPECIAL_KEYS = {
  '\x1b[A': 'up', '\x1b[B': 'down', '\x1b[C': 'right', '\x1b[D': 'left',
  '\x1bOA': 'up', '\x1bOB': 'down', '\x1bOC': 'right', '\x1bOD': 'left',
  '\x1b[5~': 'pageup', '\x1b[6~': 'pagedown',
};
const KEY = /\x1b(?:\[[\d;?]*[A-Za-z~]|O[A-Z])|[^]/g;

// Turns a dropped or pasted path into a plain one: no quotes, no line breaks.
export function cleanPath(text) {
  const path = text.replace(/\x1b\[20[01]~/g, '').trim();
  if (/^file:\/\//i.test(path)) {
    try {
      return fileURLToPath(path);
    } catch {
      return path;
    }
  }
  if (WINDOWS) return path.replace(/^(["'])(.*)\1$/s, '$2').trim();
  // Other terminals write My\ Film.mp4 or 'My Film.mp4', just like a shell would want it.
  return path.replace(/'([^']*)'|"([^"]*)"|\\(.)/gs, (_, single, double, escaped) => single ?? double ?? escaped);
}
export const isDroppedPath = (text) => /^\s*(?:\x1b\[200~)?\s*["']?(?:[a-z]:[\\/]|\\\\|\/[^\s/]|file:\/\/)/i.test(text) && text.length > 4;

export function canPlay() {
  if (process.stdout.isTTY && process.stdin.isTTY) return true;
  console.error(`Run this in a terminal window${WINDOWS ? ', for example cmd' : ''}.`);
  process.exitCode = 1;
  return false;
}

export function screenSize() {
  // Ask Windows for the live size: the resize event can arrive late there.
  process.stdout._refreshSize?.();
  return [Math.max(1, process.stdout.columns || 80), Math.max(1, process.stdout.rows || 24)];
}

// The closest of the 256 colours that every terminal knows: a 6x6x6 cube and 24 grays.
const LEVELS = [0, 95, 135, 175, 215, 255];
const closest = (value) => (value < 48 ? 0 : value < 115 ? 1 : Math.round((value - 55) / 40));
function simpleColor(r, g, b) {
  const cube = [closest(r), closest(g), closest(b)];
  const gray = Math.max(0, Math.min(23, Math.round(((r + g + b) / 3 - 8) / 10)));
  const distance = (...color) => (color[0] - r) ** 2 + (color[1] - g) ** 2 + (color[2] - b) ** 2;
  const shade = 8 + gray * 10;
  if (distance(shade, shade, shade) < distance(...cube.map((i) => LEVELS[i]))) return 232 + gray;
  return 16 + cube[0] * 36 + cube[1] * 6 + cube[2];
}
const penColor = (r, g, b) => (ALL_COLORS ? `${ESC}38;2;${r};${g};${b}m` : `${ESC}38;5;${simpleColor(r, g, b)}m`);

// Sends only the characters that changed since the last frame.
class Screen {
  constructor(size) {
    this.chars = new Uint8Array(size).fill(32);
    this.colors = new Uint8Array(size * 3);
  }

  // `dot` is how many characters wide and tall one character of the picture becomes.
  // Colour differences up to `tolerance` are left as they are.
  diff(canvas, cols, rows, dot, tolerance) {
    const { chars, colors } = canvas;
    const near = (a, b) => (a > b ? a - b : b - a) <= tolerance;
    let out = '';
    let pen = false;
    let penR = 0;
    let penG = 0;
    let penB = 0;
    let cursor = -1;
    for (let row = 0, cell = 0; row < rows; row++) {
      const sourceRow = Math.floor(row / dot) * canvas.cols;
      for (let col = 0; col < cols; col++, cell++) {
        const source = sourceRow + (dot === 1 ? col : Math.floor(col / dot));
        const char = chars[source];
        const c = cell * 3;
        // Rounding the colours a little saves a lot of output.
        const r = colors[source * 3] & 0xf8;
        const g = colors[source * 3 + 1] & 0xf8;
        const b = colors[source * 3 + 2] & 0xf8;
        if (char === this.chars[cell]
          && (char === 32 || (near(this.colors[c], r) && near(this.colors[c + 1], g) && near(this.colors[c + 2], b)))) continue;
        if (cursor !== cell || col === 0) out += `${ESC}${row + 1};${col + 1}H`;
        if (char !== 32 && !(pen && near(penR, r) && near(penG, g) && near(penB, b))) {
          out += penColor(r, g, b);
          pen = true;
          penR = r;
          penG = g;
          penB = b;
        }
        this.chars[cell] = char;
        this.colors[c] = penR;
        this.colors[c + 1] = penG;
        this.colors[c + 2] = penB;
        out += String.fromCharCode(char);
        cursor = cell + 1;
      }
    }
    return out;
  }
}

// Plays an animation until it ends or the user quits. Resolves to { dropped } when another
// file was dropped into the window, to { stopped: true } after Ctrl + C, and to {} otherwise. Rejects when the animation fails.
// With `zoomLimit`, Ctrl + wheel stops before the letters get too small.
export function play(createAnimation, { zoomLimit = true } = {}) {
  const { stdout } = process;
  return new Promise((resolve, reject) => {
    let animation = createAnimation();
    const canvas = new Canvas(1, 1);
    let screen;
    let size = [0, 0];
    let dot = 1;
    // How many letters fitted into the window before zooming, for animations with a `zoomOut`.
    let unzoomed = 0;
    const zoomStop = () => (animation.zoomOut ? Math.min(ZOOM_STOP, unzoomed * animation.zoomOut) : ZOOM_STOP);
    let holding = false;
    let freeSince = -Infinity;
    let paused = false;
    let last = performance.now();
    let timer;
    let dropped = '';
    let dropTimer;
    let done = false;

    const quit = (result = {}, error = null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(dropTimer);
      stopInput();
      animation.stop?.();
      // Give the wheel back first: some terminals forget this when it comes with the rest.
      stdout.write(`${FREE_WHEEL}${ESC}?1007h${ESC}?2004l`);
      stdout.write(LEAVE);
      if (error) reject(error);
      else resolve(result);
    };

    const holdWheel = (hold) => {
      if (hold === holding || !CAN_READ_WHEEL) return;
      holding = hold;
      freeSince = performance.now();
      if (!hold) stdout.write(FREE_WHEEL);
      else stdout.write(animation.mouse ? HOLD_MOUSE : HOLD_WHEEL);
    };

    const tick = () => {
      const start = performance.now();
      const [cols, rows] = screenSize();
      const cells = cols * rows;
      let out = '';
      const resized = cols !== size[0] || rows !== size[1];
      if (resized) {
        // While the program holds the wheel, only the window itself can have changed its size.
        if (size[0] === 0) unzoomed = cells;
        else if (holding) unzoomed *= cells / (size[0] * size[1]);
        if ((zoomLimit || animation.zoomOut) && cells >= zoomStop() && cells > size[0] * size[1]) holdWheel(true);
        else if (size[0] > 0) freeSince = start;
        size = [cols, rows];
        dot = Math.ceil(Math.sqrt(cells / (animation.mostDetail ?? MOST_DETAIL)));
        canvas.resize(Math.ceil(cols / dot), Math.ceil(rows / dot), Boolean(animation.tinyLetters) && cells > TINY);
        screen = new Screen(cells);
        out = `${ESC}0m${BLACK}${ESC}2J`;
      }
      if (zoomLimit) {
        if (cells < ZOOM_STOP) holdWheel(false);
        else if (!holding && start - freeSince > REGRIP_MS) holdWheel(true);
        if (cells > MOST_MOVING && !resized) {
          last = start;
          timer = setTimeout(tick, 100);
          return;
        }
      } else if (animation.mouse && !holding && start - freeSince > REGRIP_MOUSE_MS) {
        // Ctrl + wheel has finished zooming, so the mouse belongs to the video again.
        holdWheel(true);
      }
      // After a hiccup, continue smoothly instead of jumping ahead.
      const seconds = paused ? 0 : Math.min(0.1, (start - last) / 1000);
      last = start;
      try {
        animation.draw(canvas, seconds);
      } catch (error) {
        quit({}, error);
        return;
      }
      if (animation.finished) {
        quit({ finished: true });
        return;
      }
      out += screen.diff(canvas, cols, rows, dot, animation.tolerance ?? 0);
      if (out) stdout.write(out);
      timer = setTimeout(tick, Math.max(1, FRAME_MS - (performance.now() - start)));
    };

    const press = (key) => {
      if (['q', '\x03', '\x1b', '\x7f', '\b'].includes(key)) {
        quit({ stopped: key === '\x03' });
      } else if (animation.key?.(key)) {
        // The animation has its own use for this key.
      } else if (key === ' ') {
        paused = !paused;
      } else if (key === 'r') {
        animation.stop?.();
        animation = createAnimation();
      }
    };

    function onMouse(button, x, y, released) {
      const down = Boolean(button & 1);
      if (!animation.mouse) {
        // Scrolling up may zoom in again.
        if (button & WHEEL && !down) holdWheel(false);
        return;
      }
      if (button & WHEEL && button & CTRL) {
        // Let the terminal zoom for a moment.
        if (!(animation.zoomOut && down && size[0] * size[1] >= zoomStop())) holdWheel(false);
        return;
      }
      let type = released ? 'up' : 'down';
      if (button & WHEEL) type = down ? 'wheeldown' : 'wheelup';
      else if (button & MOVING) type = 'move';
      animation.mouse({ type, col: Math.floor(x / dot), row: Math.floor(y / dot) });
    }

    function onInput(input) {
      const text = input.replace(MOUSE_EVENT, (_, button, x, y, end) => {
        onMouse(Number(button), x - 1, y - 1, end === 'm');
        return '';
      });
      if (dropped || isDroppedPath(text)) {
        // A long path can arrive in pieces, so wait a moment for the rest.
        dropped += text;
        clearTimeout(dropTimer);
        dropTimer = setTimeout(() => quit({ dropped: cleanPath(dropped) }), 120);
        return;
      }
      for (const key of text.match(KEY) ?? []) {
        if (!done) press(SPECIAL_KEYS[key] ?? key.toLowerCase());
      }
    }

    const stopInput = listen(onInput);
    stdout.write(ENTER);
    tick();
  });
}
