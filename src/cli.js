#!/usr/bin/env node
import { canPlay, play } from './terminal.js';
import { createBlossom } from './animations/blossom.js';
import { createEarth } from './animations/earth.js';
import { createEye } from './animations/eye.js';
import { createCamera, listCameras, readChosenCamera, saveChosenCamera } from './camera.js';
import { askForVideo } from './drop.js';
import { listen, stopListening } from './keyboard.js';
import { createVideo, describe, findVideo, hasProgram, listVideos } from './video.js';

const animations = {
  blossom: createBlossom,
  earth: createEarth,
  eye: createEye,
};

// play.cmd and test.cmd pass their own name first, and so does scripts/shell.bash.
const [program = 'test', ...words] = process.argv.slice(2);

// Smaller letters make a sharper picture, but not every terminal zooms with the wheel.
const ZOOM_KEYS = {
  win32: 'Ctrl + mouse wheel, or Ctrl and -',
  darwin: 'Cmd and -',
}[process.platform] ?? 'Ctrl and -  (in some terminals also Ctrl + mouse wheel)';

function showTests() {
  console.log('Test animations:');
  for (const key of Object.keys(animations)) console.log(`  test ${key}`);
}

function showVideos() {
  console.log('Your videos:');
  console.log('  play                      then drop a video into the window');
  console.log('  play video <name or file> for example: play video film');
  for (const video of listVideos()) console.log(`  play video ${video}`);
  console.log('\nYour webcam:');
  console.log('  camera                    to choose your camera');
  console.log('  play camera               to see it');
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

// Waits for one number key between 1 and `most`. Resolves to null for Esc, Q and Ctrl + C.
function askForNumber(most) {
  return new Promise((resolve) => {
    const stopInput = listen((input) => {
      const number = Number(input.trim() || NaN);
      const quit = ['\x1b', '\x03', 'q', 'Q'].includes(input);
      if (!quit && !(number >= 1 && number <= most)) return;
      stopInput();
      resolve(quit ? null : number);
    });
  });
}

async function findCameras() {
  if (!hasProgram('ffmpeg')) {
    fail('The webcam needs FFmpeg. Type this first: setup');
    return [];
  }
  const cameras = (await listCameras()).slice(0, 9);
  if (!cameras.length) fail('No camera was found on this computer.');
  return cameras;
}

// Shows the list and remembers the answer. Resolves to the name, or to null when the user quits.
async function chooseCamera(cameras) {
  if (!canPlay()) return null;
  const chosen = readChosenCamera();
  console.log('Your cameras:\n');
  cameras.forEach((name, i) => console.log(`  ${i + 1} = ${name}${name === chosen ? '   (chosen now)' : ''}`));
  console.log('\nPress the number of the camera you want, or Esc to quit.');
  const number = await askForNumber(cameras.length);
  if (number === null) return null;
  const name = cameras[number - 1];
  saveChosenCamera(name);
  console.log(`\nChosen: ${name}`);
  return name;
}

// "play camera choose" only chooses, and "play camera" then shows the chosen one.
// The window of open-cmd.cmd, open-linux.sh and open-mac.command also knows the short form "camera".
async function setCamera() {
  const cameras = await findCameras();
  if (cameras.length && await chooseCamera(cameras)) console.log('Now type: play camera');
}

// `wanted` can be a number from the list or a part of the name. Without it the chosen camera is
// used, and the first time it asks.
async function playCamera(wanted) {
  const cameras = await findCameras();
  if (!cameras.length) return undefined;
  let name = cameras.find((camera) => camera === readChosenCamera());
  if (wanted) {
    name = cameras[Number(wanted) - 1] ?? cameras.find((camera) => camera.toLowerCase().includes(wanted.toLowerCase()));
    if (!name) return fail(`There is no camera "${wanted}". To see the list, type: play camera choose`);
  }
  name ??= cameras.length === 1 ? cameras[0] : await chooseCamera(cameras);
  if (!name || !canPlay()) return undefined;
  try {
    const { dropped } = await play(() => createCamera(cameras, cameras.indexOf(name)), { zoomLimit: false });
    if (dropped) return playVideos(dropped);
  } catch (error) {
    return fail(error.message);
  }
  return undefined;
}

async function playAnimation(create) {
  if (!canPlay()) return;
  const { dropped } = await play(create);
  if (dropped) await playVideos(dropped);
}

const [first = ''] = words;
if (program === 'play' && first.toLowerCase() === 'camera') {
  const wanted = words.slice(1).join(' ');
  if (wanted.toLowerCase() === 'choose') await setCamera();
  else await playCamera(wanted);
} else if (program === 'play') {
  // Both "play video film" and "play film" work, and so does a file dropped on play.cmd.
  const wanted = first.toLowerCase() === 'video' ? words.slice(1) : words;
  await playVideos(wanted.join(' '));
} else if (program === 'help') {
  showVideos();
  console.log('');
  showTests();
  console.log(`\nSharper picture: zoom out with ${ZOOM_KEYS}`);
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
