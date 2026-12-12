// The Earth turning in space, with its real continents and islands.
//
// The map is NASA's "Blue Marble" (NASA Earth Observatory, public domain), shrunk to
// 1024 x 512 colours. Its left edge is 180 degrees west and its top edge the North Pole.

import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { TAU, between, clamp, mix } from '../math.js';

const MAP_W = 1024;
const MAP_H = 512;
const TURN_SECONDS = 45;
const TILT = (23.4 * Math.PI) / 180;
// Looking slightly down on the north makes room for more land.
const PITCH = 0.2;
const START = 18;

const unit = (v) => {
  const length = Math.hypot(...v);
  return v.map((n) => n / length);
};
const SUN = unit([-0.62, 0.3, 0.74]);

// Big cities as [latitude, longitude], for the lights on the night side.
const CITIES = [
  [47.5, 19], [48.9, 2.4], [51.5, -0.1], [40.4, -3.7], [41.9, 12.5], [52.5, 13.4], [55.8, 37.6], [41, 29],
  [50.1, 14.4], [52.2, 21], [59.3, 18.1], [53.3, -6.3], [38, 23.7], [44.4, 26.1], [50.5, 30.5], [59.9, 30.3],
  [45.5, 9.2], [41.4, 2.2], [50.9, 4.4], [53.5, 10], [30, 31.2], [6.5, 3.4], [-26.2, 28], [-33.9, 18.4],
  [-1.3, 36.8], [-4.3, 15.3], [33.6, -7.6], [36.8, 3.1], [9, 38.7], [14.7, -17.4], [5.6, -0.2], [25.2, 55.3],
  [24.7, 46.7], [35.7, 51.4], [33.3, 44.4], [32.1, 34.8], [24.9, 67], [28.6, 77.2], [19.1, 72.9], [13, 77.6],
  [22.6, 88.4], [23.8, 90.4], [13.1, 80.3], [41.3, 69.2], [13.8, 100.5], [10.8, 106.7], [21, 105.8], [3.1, 101.7],
  [1.4, 103.8], [-6.2, 106.8], [14.6, 121], [22.3, 114.2], [23.1, 113.3], [31.2, 121.5], [39.9, 116.4], [30.6, 104.1],
  [37.6, 127], [35.7, 139.7], [34.7, 135.5], [43.1, 141.4], [25, 121.5], [-33.9, 151.2], [-37.8, 145], [-27.5, 153],
  [-32, 115.9], [-36.8, 174.8], [40.7, -74], [42.4, -71.1], [38.9, -77], [41.9, -87.6], [43.7, -79.4], [45.5, -73.6],
  [33.7, -84.4], [25.8, -80.2], [29.8, -95.4], [32.8, -96.8], [39.7, -105], [33.4, -112], [34.1, -118.2], [37.8, -122.4],
  [47.6, -122.3], [49.3, -123.1], [19.4, -99.1], [20.7, -103.3], [23.1, -82.4], [4.7, -74.1], [10.5, -66.9], [-12, -77],
  [-33.4, -70.7], [-34.6, -58.4], [-23.5, -46.6], [-22.9, -43.2], [-15.8, -47.9], [-8.1, -34.9], [-3.1, -60], [21.3, -157.9],
];

function loadMap() {
  const raw = inflateSync(readFileSync(new URL('../../assets/earth-1024x512.bin', import.meta.url)));
  const colors = new Float32Array(raw.length);
  const land = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < land.length; i++) {
    const [r, g, b] = [raw[i * 3] / 255, raw[i * 3 + 1] / 255, raw[i * 3 + 2] / 255];
    // Land pixels were marked with an odd red value when the map was shrunk.
    land[i] = raw[i * 3] & 1;
    if (land[i]) {
      // The satellite colours are dark, so lift and enrich them.
      const gray = (r + g + b) / 3;
      const rich = (v) => clamp(gray + (v - gray) * 1.35) ** 0.62;
      colors[i * 3] = rich(r) * 0.98;
      colors[i * 3 + 1] = rich(g) * 1.02;
      colors[i * 3 + 2] = rich(b) * 0.9;
    } else {
      const shallow = clamp((g - 0.03) * 1.8);
      colors[i * 3] = mix(0.015, 0.1, shallow);
      colors[i * 3 + 1] = mix(0.12, 0.72, shallow);
      colors[i * 3 + 2] = mix(0.42, 0.85, shallow);
    }
  }
  return { colors, land };
}

// Smooth random clouds, as a map that wraps around from east to west.
function makeClouds(width, height) {
  const clouds = new Float32Array(width * height);
  for (const [cells, weight] of [[6, 0.5], [12, 0.3], [26, 0.2], [52, 0.12]]) {
    const rows = cells;
    const columns = cells * 2;
    const grid = Array.from({ length: (rows + 2) * columns }, Math.random);
    for (let y = 0; y < height; y++) {
      const gy = (y / height) * rows;
      const j = Math.floor(gy);
      const v = between(gy - j, 0, 1);
      for (let x = 0; x < width; x++) {
        const gx = (x / width) * columns;
        const i = Math.floor(gx);
        const u = between(gx - i, 0, 1);
        const at = (a, b) => grid[(j + b) * columns + ((i + a) % columns)];
        clouds[y * width + x] += weight * mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
      }
    }
  }
  // Only the thickest parts count as clouds, so the continents stay visible.
  return clouds.map((v) => between(v, 0.67, 0.88));
}

export function createEarth() {
  const map = loadMap();
  const clouds = makeClouds(512, 256);
  const stars = Array.from({ length: 170 }, () => ({
    x: Math.random(), y: Math.random(), phase: Math.random() * TAU, bright: 0.12 + 0.6 * Math.random() ** 3,
  }));
  let time = 0;
  let globe;

  // Works out once per window size which place on Earth each pixel looks at.
  function buildGlobe(canvas) {
    const { width, height } = canvas;
    const radius = Math.min(width * 0.46, height * 0.46);
    const cx = width / 2;
    const cy = height / 2;
    const pixels = [];
    const air = [];
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const x = (px + 0.5 - cx) / radius;
        const y = (cy - py - 0.5) / radius;
        const d = Math.hypot(x, y);
        const i = py * width + px;
        if (d >= 1) {
          const glow = Math.exp(-(d - 1) * 17) * clamp(0.55 + (x * SUN[0] + y * SUN[1]) * 0.75, 0.04);
          if (glow > 0.02) air.push(i, glow);
          continue;
        }
        const z = Math.sqrt(1 - d * d);
        // Undo the tilt of the axis to find the latitude and longitude.
        const ax = x * Math.cos(TILT) - y * Math.sin(TILT);
        const ay = x * Math.sin(TILT) + y * Math.cos(TILT);
        const by = ay * Math.cos(PITCH) + z * Math.sin(PITCH);
        const bz = z * Math.cos(PITCH) - ay * Math.sin(PITCH);
        const day = x * SUN[0] + y * SUN[1] + z * SUN[2];
        const shine = Math.max(0, 2 * day * z - SUN[2]) ** 26;
        pixels.push({
          i,
          lat: Math.asin(clamp(by, -1, 1)) / Math.PI,
          lon: Math.atan2(ax, bz) / TAU,
          light: between(day, -0.12, 0.3) * (0.5 + 0.62 * Math.max(0, day)),
          night: 1 - between(day, -0.16, 0.06),
          rim: (1 - z) ** 2.6 * clamp(0.35 + day),
          shine,
        });
      }
    }
    return { size: `${width}x${height}`, radius, cx, cy, pixels, air };
  }

  // Where a place is on screen, or null when it is on the far side.
  function project(lat, lon, turn) {
    const a = (lat * Math.PI) / 180;
    const b = (lon * Math.PI) / 180 - turn * TAU;
    const bx = Math.cos(a) * Math.sin(b);
    const by = Math.sin(a);
    const bz = Math.cos(a) * Math.cos(b);
    const ay = by * Math.cos(PITCH) - bz * Math.sin(PITCH);
    const z = bz * Math.cos(PITCH) + by * Math.sin(PITCH);
    if (z < 0.08) return null;
    return [bx * Math.cos(TILT) + ay * Math.sin(TILT), ay * Math.cos(TILT) - bx * Math.sin(TILT), z];
  }

  return {
    draw(canvas, seconds) {
      time += seconds;
      canvas.clear();
      if (globe?.size !== `${canvas.width}x${canvas.height}`) globe = buildGlobe(canvas);
      const { rgb, width, height } = canvas;

      for (const star of stars) {
        const glow = star.bright * (0.7 + 0.3 * Math.sin(time * 1.7 + star.phase));
        canvas.dot(star.x * width, star.y * height, -5, glow, glow, glow * 1.15);
      }
      for (let n = 0; n < globe.air.length; n += 2) {
        const i = globe.air[n] * 3;
        const glow = globe.air[n + 1];
        rgb[i] = glow * 0.16;
        rgb[i + 1] = glow * 0.5;
        rgb[i + 2] = glow;
      }

      // The longitude in the middle of the picture. It goes down, so the ground moves east.
      const turn = START / 360 - time / TURN_SECONDS;
      const drift = time / (TURN_SECONDS * 9);
      const wrap = (v) => v - Math.floor(v);
      for (const p of globe.pixels) {
        const u = wrap(p.lon + turn + 0.5);
        const v = 0.5 - p.lat;
        const m = Math.min(MAP_H - 1, Math.floor(v * MAP_H)) * MAP_W + Math.floor(u * MAP_W);
        const c = Math.min(255, Math.floor(v * 256)) * 512 + Math.floor(wrap(u - drift) * 512);
        const cloud = clouds[c] * 0.72;
        const glint = map.land[m] ? 0 : p.shine * 0.8 * (1 - cloud);
        const light = p.light + 0.035;
        const i = p.i * 3;
        rgb[i] = mix(map.colors[m * 3], 0.92, cloud) * light + p.rim * 0.2 + glint;
        rgb[i + 1] = mix(map.colors[m * 3 + 1], 0.95, cloud) * light + p.rim * 0.5 + glint * 0.9;
        rgb[i + 2] = mix(map.colors[m * 3 + 2], 1, cloud) * light + p.rim * 0.95 + glint * 0.75;
      }

      for (const [lat, lon] of CITIES) {
        const p = project(lat, lon, turn);
        if (!p) continue;
        const night = 1 - between(p[0] * SUN[0] + p[1] * SUN[1] + p[2] * SUN[2], -0.16, 0.04);
        if (night > 0.05) canvas.dot(globe.cx + p[0] * globe.radius, globe.cy - p[1] * globe.radius, 1, night * 0.85, night * 0.6, night * 0.22);
      }
      canvas.toCharacters();
    },
  };
}
