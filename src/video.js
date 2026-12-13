// Plays a real video or film as coloured characters, with sound. ffmpeg decodes the picture,
// ffplay plays the sound, and the picture follows the sound.

import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { delimiter, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Sound } from './audio.js';
import { VIDEO_FILE, searchComputer } from './find.js';
import { bigWidth, drawBig } from './font.js';
import { clamp } from './math.js';

const MOST_FPS = 30;
// Short clips start over at the end, longer videos just finish.
const LOOP_BELOW = 60;
const BAR_SECONDS = 2.5;
// From this many rows on, normal text is too small to read.
export const BIG_TEXT_ROWS = 100;
const WHITE = [255, 255, 255];
const GRAY = [110, 110, 110];
// Brightness for each colour value: nearly black becomes empty, and dark scenes get lighter.
export const LIFT = Float32Array.from({ length: 256 }, (_, v) => (Math.max(0, v - 14) / 241) ** 0.75);
const LIBRARY = fileURLToPath(new URL('../videos', import.meta.url));

// Looks for a program without starting it.
export const hasProgram = (name) => (process.env.PATH ?? '').split(delimiter).some((folder) => (
  folder && existsSync(join(folder.replace(/"/g, ''), process.platform === 'win32' ? `${name}.exe` : name))
));

const library = () => (existsSync(LIBRARY) ? readdirSync(LIBRARY).filter((file) => VIDEO_FILE.test(file)) : []);

export const listVideos = () => library().map((file) => parse(file).name);

// Accepts a path, the name of a file in the videos folder, or the name of a video anywhere on
// the computer. Returns { path }, or { suggestions } when only similar names were found.
export async function findVideo(name, isCancelled) {
  const path = resolve(name);
  if (existsSync(path) && statSync(path).isFile()) return { path };
  const wanted = name.toLowerCase();
  const file = library().find((f) => f.toLowerCase() === wanted || parse(f).name.toLowerCase() === wanted);
  return file ? { path: resolve(LIBRARY, file) } : searchComputer(name, isCancelled);
}

// Asks ffmpeg to describe a file. It prints everything at once but then needs a second to close,
// so this takes the answer as soon as it is complete.
function askFfmpeg(path) {
  return new Promise((done) => {
    const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-i', `file:${path}`], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let text = '';
    const finish = () => {
      done(text);
      ffmpeg.kill();
    };
    ffmpeg.stderr.setEncoding('utf8');
    ffmpeg.stderr.on('data', (part) => {
      text += part;
      if (text.includes('At least one output file')) finish();
    });
    ffmpeg.on('error', finish);
    ffmpeg.on('close', finish);
  });
}

// Reads the length, the frame rate and the kind of streams.
export async function describe(path) {
  const stderr = await askFfmpeg(path);
  const picture = stderr.match(/Stream #.*Video:.*/)?.[0];
  if (!picture) throw new Error(`This file cannot be played as a video: ${path}`);
  const length = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const [, width, height] = picture.match(/ (\d{2,5})x(\d{2,5})/) ?? [0, 16, 9];
  const [, wide, tall] = picture.match(/DAR (\d+):(\d+)/) ?? [0, width, height];
  const turned = /rotation of -?(90|270)/.test(stderr);
  return {
    aspect: turned ? tall / wide : wide / tall,
    duration: length ? length[1] * 3600 + length[2] * 60 + Number(length[3]) : Infinity,
    fps: clamp(Number(picture.match(/([\d.]+) fps/)?.[1] ?? 25), 1, MOST_FPS),
    sound: /Stream #.*Audio:/.test(stderr),
    hdr: /smpte2084|arib-std-b67/.test(picture),
  };
}

// Decodes frames for this canvas, starting at `start` seconds.
class Decoder {
  constructor(path, { fps, hdr, aspect }, { width, height, tiny }, start) {
    Object.assign(this, { width, height, start, fps, frames: [], ended: false, error: '', count: 0 });
    // Tiny characters are one pixel each, and twice as tall as wide.
    const tall = tiny ? 2 : 1;
    const w = Math.max(1, Math.round(Math.min(width, height * tall * aspect)));
    const h = Math.max(1, Math.min(height, Math.round(w / aspect / tall)));
    const size = width * height * 3;
    let frame = Buffer.allocUnsafe(size);
    let filled = 0;

    const filters = [
      `fps=${fps}`,
      `scale=${w}:${h}:flags=area`,
      // HDR films would look grey without this.
      hdr && 'format=yuv444p10le,zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable,zscale=t=bt709:m=bt709:r=tv,format=yuv444p',
      // Film grain would make the characters flicker.
      'hqdn3d=1.5:1.5:4:4',
      // In this format odd sizes are fine too.
      'format=rgb24',
      `pad=${width}:${height}:${Math.floor((width - w) / 2)}:${Math.floor((height - h) / 2)}`,
    ].filter(Boolean);
    this.process = spawn('ffmpeg', [
      '-v', 'error', '-ss', start.toFixed(3), '-i', `file:${path}`,
      '-map', '0:V:0', '-an', '-sn', '-vf', filters.join(','), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

    this.process.stdout.on('data', (chunk) => {
      for (let at = 0; at < chunk.length;) {
        const taken = chunk.copy(frame, filled, at, at + size - filled);
        at += taken;
        filled += taken;
        if (filled === size) {
          this.frames.push(frame);
          frame = Buffer.allocUnsafe(size);
          filled = 0;
        }
      }
      // Do not decode the whole film ahead of time.
      if (this.frames.length > 20) this.process.stdout.pause();
    });
    this.process.stderr.on('data', (text) => { this.error += text; });
    this.process.on('error', (error) => { this.error = error.message; this.ended = true; });
    this.process.stdout.on('end', () => { this.ended = true; });
  }

  // When the next picture is due.
  get nextAt() {
    return this.start + this.count / this.fps;
  }

  // Skips to the picture that belongs to this moment. Returns undefined when there is no newer one.
  frameAt(time) {
    let newest;
    while (this.frames.length && (this.count === 0 || this.nextAt <= time)) {
      newest = this.frames.shift();
      this.count++;
    }
    if (this.frames.length < 10) this.process.stdout.resume();
    return newest;
  }

  stop() {
    this.process.kill();
    this.process.stdout?.destroy();
    this.process.stderr?.destroy();
  }
}

const clock = (seconds) => {
  const s = Math.floor(seconds);
  const two = (n) => String(n).padStart(2, '0');
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};

// `info` comes from describe(). `state` is kept between videos, so the volume stays as it was.
export function createVideo(path, info, state = { volume: 80 }) {
  const last = Math.max(0, info.duration - 1);
  const canPlaySound = info.sound && hasProgram('ffplay');
  let decoder; // Gives the pictures we show.
  let coming; // Takes over from the decoder once its first picture is ready.
  let sound;
  let frame;
  let time = 0;
  let paused = false;
  let wantSize = '';
  let sizeChangedAt = 0;
  let shownFor = 0;
  let barUntil = 4;
  let seekTo = null;
  let seekAt = 0;
  let bar; // Where the time bar is on screen, for the mouse.
  let dragging = false;

  function replaceDecoder(canvas, start) {
    const old = coming;
    coming = new Decoder(path, info, canvas, start);
    old?.stop();
  }

  function jump(to, canvas) {
    time = clamp(to, 0, last);
    // Windows starts a program much faster while another copy of it is still running.
    const old = [decoder, coming];
    decoder = new Decoder(path, info, canvas, time);
    if (canPlaySound) {
      sound ??= new Sound(path, state.volume);
      sound.seek(time);
    }
    for (const one of old) one?.stop();
    coming = undefined;
  }

  function moveClock(seconds) {
    if (paused || decoder.count === 0) return;
    if (!sound?.playing) {
      time += seconds;
      return;
    }
    const heard = sound.time;
    if (heard === null) return; // Wait for the sound to start.
    // Follow the sound, gently when the picture is only a little off.
    const off = heard - (time + seconds);
    time = Math.abs(off) > 0.3 ? heard : time + seconds + off * 0.15;
  }

  function drawFrame({ rgb, width, height }) {
    const { data, width: w, height: h } = frame;
    if (w === width && h === height) {
      for (let i = 0; i < rgb.length; i++) rgb[i] = LIFT[data[i]];
      return;
    }
    // The window has just changed size: stretch the old picture until the new one is ready.
    for (let y = 0, i = 0; y < height; y++) {
      const row = Math.floor((y * h) / height) * w;
      for (let x = 0; x < width; x++) {
        const from = (row + Math.floor((x * w) / width)) * 3;
        rgb[i++] = LIFT[data[from]];
        rgb[i++] = LIFT[data[from + 1]];
        rgb[i++] = LIFT[data[from + 2]];
      }
    }
  }

  function drawBar(canvas) {
    const { cols, rows } = canvas;
    const known = Number.isFinite(info.duration);
    const times = `${paused ? '||' : '>'} ${clock(time)} / ${known ? clock(info.duration) : '?'}`;
    const part = known ? clamp(time / info.duration) : 0;
    if (rows < BIG_TEXT_ROWS) {
      const left = ` ${times} `;
      const right = canPlaySound ? ` vol ${state.volume}% ` : ' no sound ';
      const room = cols - left.length - right.length - 2;
      const line = known && room > 4
        ? `${left}[${'='.repeat(Math.round(room * part)).padEnd(room, '-')}]${right}`
        : left;
      canvas.text(0, rows - 1, line.padEnd(cols), WHITE);
      bar = known && room > 4 ? { top: rows - 2, from: left.length + 1, width: room } : undefined;
      return;
    }
    // The letters are tiny, so draw everything with bigger ones.
    const right = canPlaySound ? `VOL ${state.volume}` : 'NO SOUND';
    let dot = Math.max(1, Math.round((rows * 0.06) / 5));
    while (dot > 1 && bigWidth(`${times} ${right}`, dot) > cols * 0.94) dot--;
    const top = rows - 11 * dot;
    const margin = 4 * dot;
    const width = cols - 2 * margin;
    for (let row = top; row < rows; row++) canvas.text(0, row, ' '.repeat(cols), WHITE);
    const filled = Math.round(width * part);
    for (let i = 0; i < 2 * dot; i++) {
      canvas.text(margin, top + dot + i, '@'.repeat(filled), WHITE);
      canvas.text(margin + filled, top + dot + i, '@'.repeat(width - filled), GRAY);
    }
    drawBig(canvas, margin, top + 5 * dot, times, dot, WHITE);
    drawBig(canvas, cols - margin - bigWidth(right, dot), top + 5 * dot, right, dot, WHITE);
    bar = known ? { top: top - dot, bottom: top + 4 * dot, from: margin, width } : undefined;
  }

  const showBar = () => { barUntil = shownFor + BAR_SECONDS; };

  // Jumps after a short moment, so several quick wishes become one jump.
  function wish(to, delay) {
    time = clamp(to, 0, last);
    seekTo = time;
    seekAt = performance.now() + delay;
  }

  return {
    finished: false,
    // Colour changes this small are noise and not worth sending.
    tolerance: 10,
    // Videos get more detail than drawings when the letters are tiny.
    mostDetail: 250000,
    tinyLetters: true,

    draw(canvas, seconds) {
      const now = performance.now();
      const size = `${canvas.width}x${canvas.height}`;
      shownFor += seconds;
      if (!decoder) {
        wantSize = size;
        jump(0, canvas);
      } else if (size !== wantSize) {
        wantSize = size;
        sizeChangedAt = now;
      }
      if (seekTo !== null && now >= seekAt) {
        jump(seekTo, canvas);
        seekTo = null;
      }

      // While zooming the size changes many times, so wait until it settles.
      const newest = coming ?? decoder;
      const wrongSize = newest.width !== canvas.width || newest.height !== canvas.height;
      if (wrongSize && now - sizeChangedAt > 200) replaceDecoder(canvas, time);
      // If the computer cannot keep up, skip ahead instead of falling further behind.
      if (!coming && !decoder.ended && decoder.count > 0 && time - decoder.nextAt > 3) replaceDecoder(canvas, time + 0.7);
      if (coming && (coming.frames.length || coming.ended)) {
        decoder.stop();
        decoder = coming;
        coming = undefined;
      }

      if (seekTo === null) moveClock(seconds);
      const data = decoder.frameAt(time);
      if (data) frame = { data, width: decoder.width, height: decoder.height };

      if (decoder.ended && !decoder.frames.length && !coming && seekTo === null) {
        if (!frame) throw new Error(`This video cannot be played.\n${decoder.error.trim()}`);
        // Sound often runs a little longer than the picture.
        if (!paused && time >= decoder.nextAt && (!sound?.playing || time >= info.duration)) {
          if (info.duration < LOOP_BELOW) jump(0, canvas);
          else this.finished = true;
        }
      }

      if (frame) drawFrame(canvas);
      else canvas.clear();
      canvas.toCharacters();
      const { cols, rows } = canvas;
      if (!frame && rows < BIG_TEXT_ROWS) {
        canvas.text(Math.floor(cols / 2) - 5, Math.floor(rows / 2), 'Loading ...', WHITE);
      } else if (!frame) {
        const dot = Math.max(1, Math.round(rows * 0.01));
        drawBig(canvas, Math.floor((cols - bigWidth('LOADING', dot)) / 2), Math.floor(rows / 2), 'LOADING', dot, WHITE);
      }
      if (paused || dragging || seekTo !== null || shownFor < barUntil) drawBar(canvas);
      else bar = undefined;
    },

    // Returns true when the key means something here.
    key(name) {
      const steps = { left: -10, right: 10, pagedown: -60, pageup: 60 };
      if (Object.hasOwn(steps, name)) {
        wish((seekTo ?? time) + steps[name], 250);
      } else if (name === 'up' || name === 'down') {
        state.volume = clamp(state.volume + (name === 'up' ? 10 : -10), 0, 100);
      } else if (name === 'm') {
        [state.volume, state.before] = state.volume > 0 ? [0, state.volume] : [state.before || 80, 0];
      } else if (name === ' ') {
        paused = !paused;
      } else if (name === 'r') {
        wish(0, 0);
      } else {
        return false;
      }
      if (sound) Object.assign(sound, { volume: state.volume, paused });
      showBar();
      return true;
    },

    // Moving the mouse shows the bar, clicking or dragging on it jumps, and the wheel sets the
    // volume. `col` and `row` count in characters of the canvas.
    mouse({ type, col, row }) {
      if (type === 'wheelup' || type === 'wheeldown') {
        this.key(type === 'wheelup' ? 'up' : 'down');
        return;
      }
      showBar();
      if (type === 'up') dragging = false;
      if (type === 'down') dragging = Boolean(bar) && row >= bar.top && row <= (bar.bottom ?? Infinity);
      if (dragging && bar) wish(((col - bar.from) / Math.max(1, bar.width - 1)) * info.duration, type === 'down' ? 0 : 150);
    },

    stop() {
      decoder?.stop();
      coming?.stop();
      sound?.stop();
    },

    // Where the picture and the sound are, for testing.
    get status() {
      return { time, heard: sound?.playing ? sound.time : null, picture: decoder?.nextAt, paused, volume: state.volume };
    },
  };
}
