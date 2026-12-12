// Plays the sound of a video, and knows exactly where the sound is.
//
// One ffplay runs as long as the video does. ffmpeg decodes the sound, and this hands it to ffplay
// in small portions, just before it is needed. That way the volume, a pause or a jump only changes
// what is handed over next, and there is never more than one sound at a time.

import { spawn } from 'node:child_process';

const RATE = 48000;
const BYTES_PER_SECOND = RATE * 4; // Stereo, 16 bits.
const SLICE = BYTES_PER_SECOND / 50;
const PUMP_MS = 15;
// Without any sound device ffplay may never start. Then the video goes on silently.
const PATIENCE_MS = 6000;
// ffplay keeps printing its position, for example "  99.80 M-A:  0.000 fd= ...".
const POSITION = /(-?\d+\.\d+)\s+(?:M-A|A-V|M-V):/g;

export class Sound {
  constructor(path, volume) {
    Object.assign(this, {
      path, volume, paused: false, dead: false, source: null, waiting: [], waitingBytes: 0, sourceEnded: false,
      written: 0, part: { start: 0, from: 0 }, position: null, measuredAt: 0, ahead: 0.3,
      startedAt: performance.now(), pumpedAt: performance.now(),
    });

    this.player = spawn('ffplay', [
      '-nodisp', '-loglevel', 'error', '-stats', '-probesize', '32', '-analyzeduration', '0',
      '-f', 's16le', '-ar', String(RATE), '-ch_layout', 'stereo', '-i', '-',
    ], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    this.player.stdin.on('error', () => {});
    this.player.stderr.setEncoding('utf8');
    this.player.stderr.on('data', (text) => {
      const newest = [...text.matchAll(POSITION)].pop();
      if (!newest) return;
      this.position = Number(newest[1]);
      this.measuredAt = performance.now();
    });
    const die = () => { this.dead = true; };
    this.player.on('error', die);
    this.player.on('exit', die);
    this.timer = setInterval(() => this.pump(), PUMP_MS);
  }

  // Continues from another moment of the video.
  seek(start) {
    const old = this.source;
    this.waiting = [];
    this.waitingBytes = 0;
    this.sourceEnded = false;
    this.part = { start, from: this.written };
    const source = spawn('ffmpeg', [
      '-v', 'error', '-ss', start.toFixed(3), '-i', `file:${this.path}`,
      '-map', '0:a:0', '-vn', '-sn', '-ac', '2', '-ar', String(RATE), '-f', 's16le', '-',
    ], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    this.source = source;
    source.stdout.on('data', (chunk) => {
      if (source !== this.source) return;
      this.waiting.push(chunk);
      this.waitingBytes += chunk.length;
      if (this.waitingBytes > BYTES_PER_SECOND * 2) source.stdout.pause();
    });
    const ended = () => { if (source === this.source) this.sourceEnded = true; };
    source.stdout.on('end', ended);
    source.stdout.on('error', ended);
    source.on('error', ended);
    Sound.close(old);
  }

  // Takes up to `size` bytes of what ffmpeg has decoded, always whole samples.
  take(size) {
    if (this.waitingBytes < size && !this.sourceEnded) return null;
    const whole = Math.min(size, this.waitingBytes - (this.waitingBytes % 4));
    if (whole === 0) return null;
    const all = Buffer.concat(this.waiting);
    this.waiting = whole < all.length ? [all.subarray(whole)] : [];
    this.waitingBytes = all.length - whole;
    if (this.waitingBytes < BYTES_PER_SECOND) this.source.stdout.resume();
    return Buffer.from(all.subarray(0, whole));
  }

  pump() {
    const now = performance.now();
    // When drawing keeps the computer busy, this runs late. Then hand over a bit more at once.
    const late = (now - this.pumpedAt) / 1000;
    this.pumpedAt = now;
    this.ahead = Math.min(1, Math.max(0.3, late * 2.5, this.ahead * 0.998));
    if (this.paused || this.dead) return;
    while (this.written / BYTES_PER_SECOND - (this.played ?? 0) < this.ahead) {
      const slice = this.take(SLICE);
      if (!slice) return;
      // Ears hear loudness roughly as the square of the volume.
      const gain = (this.volume / 100) ** 2;
      for (let i = 0; i < slice.length; i += 2) slice.writeInt16LE(Math.round(slice.readInt16LE(i) * gain), i);
      this.player.stdin.write(slice);
      this.written += slice.length;
    }
  }

  // Seconds of sound that have come out of the speakers, or null before the first one.
  get played() {
    if (this.position === null) return null;
    const now = this.position + Math.min(0.5, (performance.now() - this.measuredAt) / 1000);
    // ffplay's clock runs on when it has nothing to play.
    return Math.min(now, this.written / BYTES_PER_SECOND);
  }

  // The moment of the video that can be heard now, or null while waiting for the sound.
  get time() {
    const { played } = this;
    const from = this.part.from / BYTES_PER_SECOND;
    if (played === null || this.written === this.part.from || played < from) return null;
    return this.part.start + played - from;
  }

  // False when there is nothing more to hear.
  get playing() {
    if (this.dead || (this.position === null && performance.now() - this.startedAt > PATIENCE_MS)) return false;
    return !(this.sourceEnded && this.waitingBytes < 4 && (this.played ?? 0) >= this.written / BYTES_PER_SECOND - 0.02);
  }

  stop() {
    clearInterval(this.timer);
    this.dead = true;
    Sound.close(this.source);
    Sound.close(this.player);
  }

  // Does not wait for what is still in the pipes.
  static close(program) {
    program?.kill();
    program?.stdin?.destroy();
    program?.stdout?.destroy();
    program?.stderr?.destroy();
  }
}
