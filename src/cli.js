#!/usr/bin/env node
import { canPlay, play } from './terminal.js';
import { createBlossom } from './animations/blossom.js';
import { createEarth } from './animations/earth.js';
import { createEye } from './animations/eye.js';
import { askForVideo } from './drop.js';
import { listen, stopListening } from './keyboard.js';
import { createVideo, describe, findVideo, hasProgram, listVideos } from './video.js';

const animations = {
  blossom: createBlossom,
  earth: createEarth,
  eye: createEye,
};

// play.cmd and test.cmd pass their own name first.
const [program = 'test', ...words] = process.argv.slice(2);

function showTests() {
  console.log('Test animations:');
  for (const key of Object.keys(animations)) console.log(`  test ${key}`);
}

function showVideos() {
  console.log('Your videos:');
  console.log('  play                      then drop a video into the window');
  console.log('  play video <name or file> for example: play video film');
  for (const video of listVideos()) console.log(`  play video ${video}`);
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function notFound(wanted, suggestions) {
  if (!suggestions.length) return `No video called "${wanted}" was found on this computer.`;
  return `No video is called exactly "${wanted}". Did you mean one of these?\n\n${suggestions.map((s) => `  ${s}`).join('\n')}`;
}

// Plays one video. Without a name it asks for one, and asks again after each video.
async function playVideos(first) {
  if (!hasProgram('ffmpeg')) return fail('Playing videos needs FFmpeg. Type this first: setup');
  const keepAsking = !first;
  const state = { volume: 80 };
  let wanted = first;
  let message = '';
  for (;;) {
    if (!wanted) {
      if (!canPlay()) return undefined;
      wanted = await askForVideo(message);
      message = '';
      if (wanted === null) return undefined;
    }
    let cancelled = false;
    const stopInput = keepAsking ? listen((key) => { cancelled ||= key === '\x03' || key === '\x1b'; }) : () => {};
    const { path, suggestions } = await findVideo(wanted, () => cancelled);
    stopInput();
    if (cancelled) {
      wanted = '';
      continue;
    }
    if (!path) {
      if (!keepAsking) return fail(notFound(wanted, suggestions));
      message = notFound(wanted, suggestions);
      wanted = '';
      continue;
    }
    if (!canPlay()) return undefined;
    let result;
    try {
      const info = await describe(path);
      result = await play(() => createVideo(path, info, state), { zoomLimit: false });
    } catch (error) {
      if (!keepAsking) return fail(error.message);
      result = { error };
    }
    if (result.dropped) wanted = result.dropped;
    else if (!keepAsking) return undefined;
    else {
      wanted = '';
      message = result.error?.message ?? '';
    }
  }
}

async function playAnimation(create) {
  if (!canPlay()) return;
  const { dropped } = await play(create);
  if (dropped) await playVideos(dropped);
}

const [first = ''] = words;
if (program === 'play') {
  // Both "play video film" and "play film" work, and so does a file dropped on play.cmd.
  const wanted = first.toLowerCase() === 'video' ? words.slice(1) : words;
  await playVideos(wanted.join(' '));
} else if (program === 'help') {
  showVideos();
  console.log('');
  showTests();
} else if (Object.hasOwn(animations, first.toLowerCase())) {
  await playAnimation(animations[first.toLowerCase()]);
} else {
  if (first.toLowerCase() === 'video') fail(`For videos use: play ${words.join(' ')}\n`);
  else if (first) fail(`There is no test called "${first}".\n`);
  showTests();
}

stopListening();
// Anything still running in the background does not matter any more.
process.exit();
