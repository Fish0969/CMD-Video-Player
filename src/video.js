// Plays a real video file as coloured characters. ffmpeg does the decoding.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FPS = 30;
// Brightness for each colour value: nearly black becomes empty, the rest gets a little lighter.
const LIFT = Float32Array.from({ length: 256 }, (_, v) => (Math.max(0, v - 16) / 239) ** 0.85);
const LIBRARY = fileURLToPath(new URL('../videos', import.meta.url));

export const hasFfmpeg = () => !spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error;

export const listVideos = () => (existsSync(LIBRARY) ? readdirSync(LIBRARY).map((file) => parse(file).name) : []);

// Accepts a path, or the name of a file in the videos folder without its extension.
export function findVideo(name) {
  const path = resolve(name);
  if (existsSync(path) && statSync(path).isFile()) return path;
  const file = existsSync(LIBRARY) && readdirSync(LIBRARY).find((f) => parse(f).name.toLowerCase() === name.toLowerCase());
  return file ? resolve(LIBRARY, file) : null;
}

// Decodes frames of exactly width x height pixels, starting at `start` seconds.
class Decoder {
  constructor(path, width, height, start) {
    this.frames = [];
    this.ended = false;
    this.error = '';
    const size = width * height * 3;
    let frame = Buffer.allocUnsafe(size);
    let filled = 0;

    this.process = spawn('ffmpeg', [
      '-v', 'error', '-ss', start.toFixed(3), '-i', `file:${path}`, '-an', '-sn',
      '-vf', `fps=${FPS},scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=area,pad=${width}:${height}:-1:-1`,
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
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

  next() {
    if (this.frames.length < 10) this.process.stdout.resume();
    return this.frames.shift();
  }

  stop() {
    this.process.kill();
  }
}

export function createVideo(path) {
  let decoder;
  let width = 0;
  let height = 0;
  let time = 0;
  let shown = 0;
  let frame;
  let everShown = false;

  function start(canvas, from) {
    decoder?.stop();
    width = canvas.width;
    height = canvas.height;
    time = from;
    shown = from;
    frame = undefined;
    decoder = new Decoder(path, width, height, from);
  }

  return {
    draw(canvas, seconds) {
      if (canvas.width !== width || canvas.height !== height) start(canvas, time);
      // The clock waits until the first picture arrives.
      if (frame) time += seconds;
      while (decoder.frames.length && (!frame || shown + 1 / FPS <= time)) {
        if (frame) shown += 1 / FPS;
        frame = decoder.next();
        everShown = true;
      }
      if (decoder.ended && !decoder.frames.length) {
        if (!everShown) throw new Error(`This video cannot be played.\n${decoder.error.trim()}`);
        if (time > shown + 1 / FPS) start(canvas, 0);
      }

      canvas.clear();
      if (frame) {
        for (let i = 0; i < frame.length; i++) canvas.rgb[i] = LIFT[frame[i]];
      }
      canvas.toCharacters();
    },
    stop: () => decoder?.stop(),
  };
}
