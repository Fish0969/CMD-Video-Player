export const TAU = Math.PI * 2;

export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);

// 0 before `start`, 1 after `end`, smooth in between.
export const between = (value, start, end) => ease(clamp((value - start) / (end - start)));

// Picks a colour from a list of [position, r, g, b] stops.
export function gradient(stops, t) {
  let i = 1;
  while (i < stops.length - 1 && t > stops[i][0]) i++;
  const [from, ...a] = stops[i - 1];
  const [to, ...b] = stops[i];
  const k = clamp((t - from) / (to - from));
  return a.map((v, n) => mix(v, b[n], k));
}
