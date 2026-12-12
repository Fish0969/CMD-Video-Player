#!/usr/bin/env node
import { play } from './terminal.js';
import { createBlossom } from './animations/blossom.js';
import { createEarth } from './animations/earth.js';
import { createEye } from './animations/eye.js';
import { createRide } from './animations/ride.js';
import { createVideo, findVideo, hasFfmpeg, listVideos } from './video.js';

const animations = {
  blossom: createBlossom,
  earth: createEarth,
  eye: createEye,
  ride: createRide,
};

const [name = '', ...rest] = process.argv.slice(2);

function usage() {
  console.log('Usage: test <animation>');
  console.log('       test video <file or name>\n');
  console.log('Animations:');
  for (const key of Object.keys(animations)) console.log(`  ${key}`);
  const videos = listVideos();
  if (videos.length) {
    console.log('\nVideos:');
    for (const video of videos) console.log(`  ${video}`);
  }
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function playVideo(file) {
  if (!file) return fail('Which video? For example: test video film.mp4');
  const path = findVideo(file);
  if (!path) return fail(`There is no video called "${file}".`);
  if (!hasFfmpeg()) return fail('Playing videos needs ffmpeg: https://ffmpeg.org');
  play(() => createVideo(path));
}

const command = name.toLowerCase();
if (command === 'video') {
  playVideo(rest.join(' '));
} else if (Object.hasOwn(animations, command)) {
  play(animations[command]);
} else {
  if (name) fail(`There is no animation called "${name}".\n`);
  usage();
}
