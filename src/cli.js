#!/usr/bin/env node
import { canPlay, play } from './terminal.js';
import { createBlossom } from './animations/blossom.js';
import { createEarth } from './animations/earth.js';
import { createEye } from './animations/eye.js';
import { createPills } from './animations/pills.js';
import { createCamera, listCameras, readChosenCamera, saveChosenCamera } from './camera.js';
import { askForChoice, askForVideo } from './drop.js';
import { listen, stopListening } from './keyboard.js';
import { createVideo, describe, findVideo, hasProgram, listVideos } from './video.js';

const animations = {
  blossom: createBlossom,
  earth: createEarth,
  eye: createEye,
};

// player.cmd always passes "menu" first, and scripts/shell.bash passes "play" or "test".
let [program = 'test', ...words] = process.argv.slice(2);

// Smaller letters make a sharper picture, but not every terminal zooms with the wheel.
const ZOOM_KEYS = {
  win32: 'Ctrl + mouse wheel, or Ctrl and -',
  darwin: 'Cmd and -',
}[process.platform] ?? 'Ctrl and -  (in some terminals also Ctrl + mouse wheel)';

// Everything that works while something is playing, for the menu.
const PLAYING_KEYS = [
  [''],
  ['Space', 'pause'],
  ['Left / Right', '10 seconds back / forward'],
  ['Page Down / Page Up', '1 minute back / forward'],
  ['Up / Down or mouse wheel', 'volume'],
  ['M', 'mute, or mirror the webcam'],
  ['Move the mouse', 'show the time bar'],
  ['Click on the time bar', 'jump there'],
  ['R', 'restart'],
  ['C', 'next webcam'],
  [{ win32: 'Ctrl + mouse wheel/ + / -', darwin: 'Cmd and + / -' }[process.platform] ?? 'Ctrl and + / -', 'zoom, smaller is sharper'],
  ...(process.platform === 'darwin' ? [] : [['F11', 'full screen']]),
  ['Q, Esc or Backspace', 'back to the menu'],
];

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

// Every problem is thrown as an Error: the menu shows it on its screen, otherwise it is printed.
function fail(message) {
  throw new Error(message);
}

const GET_FFMPEG = process.platform === 'win32' ? 'Close this, open player.cmd again and let it download FFmpeg.' : 'Type this first: setup';

function notFound(wanted, suggestions) {
  if (!suggestions.length) return `No video called "${wanted}" was found on this computer.`;
  return `No video is called exactly "${wanted}". Did you mean one of these?\n\n${suggestions.map((s) => `  ${s}`).join('\n')}`;
}

// Plays one video. Without a name it asks for one, and asks again after each video.
async function playVideos(first) {
  if (!hasProgram('ffmpeg')) fail(`Playing videos needs FFmpeg.\n${GET_FFMPEG}`);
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
      if (!keepAsking) fail(notFound(wanted, suggestions));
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
      if (!keepAsking) throw error;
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

async function findCameras() {
  if (!hasProgram('ffmpeg')) fail(`The webcam needs FFmpeg.\n${GET_FFMPEG}`);
  const cameras = (await listCameras()).slice(0, 9);
  if (!cameras.length) fail('No camera was found on this computer.');
  return cameras;
}

// Shows the list and remembers the answer. Resolves to the name, or to null when the user quits.
async function chooseCamera(cameras) {
  if (!canPlay()) return null;
  const name = cameras[await askForChoice(cameras, { title: 'Which camera?', first: cameras.indexOf(readChosenCamera()) })];
  if (!name) return null;
  saveChosenCamera(name);
  return name;
}

// "play camera choose" only chooses, and "play camera" then shows the chosen one.
// The window of open-linux.sh and open-mac.command also knows the short form "camera".
async function setCamera() {
  const name = await chooseCamera(await findCameras());
  if (name) console.log(`Chosen: ${name}\nNow type: play camera`);
}

async function showCamera(cameras, name) {
  if (!name || !canPlay()) return;
  const { dropped } = await play(() => createCamera(cameras, cameras.indexOf(name)), { zoomLimit: false });
  if (dropped) await playVideos(dropped);
}

// `wanted` can be a number from the list or a part of the name. Without it the chosen camera is
// used, and the first time it asks.
async function playCamera(wanted) {
  const cameras = await findCameras();
  let name = cameras.find((camera) => camera === readChosenCamera());
  if (wanted) {
    name = cameras[Number(wanted) - 1] ?? cameras.find((camera) => camera.toLowerCase().includes(wanted.toLowerCase()));
    if (!name) fail(`There is no camera "${wanted}". To see the list, type: play camera choose`);
  }
  await showCamera(cameras, name ?? (cameras.length === 1 ? cameras[0] : await chooseCamera(cameras)));
}

async function playAnimation(create) {
  if (!canPlay()) return;
  const { dropped } = await play(create);
  if (dropped) await playVideos(dropped);
}

async function showTestMenu() {
  const names = Object.keys(animations);
  for (let first = 0; ;) {
    const answer = await askForChoice(names.map((name) => name[0].toUpperCase() + name.slice(1)), { title: 'Test animations', first });
    if (answer === null) return;
    if (answer.dropped) await playVideos(answer.dropped);
    else {
      await playAnimation(animations[names[answer]]);
      first = answer;
    }
  }
}

async function showMenu() {
  const items = [
    ['Test animations', showTestMenu],
    ['Your own video', () => playVideos('')],
    ['Webcam', async () => {
      const cameras = await findCameras();
      await showCamera(cameras, cameras.length === 1 ? cameras[0] : await chooseCamera(cameras));
    }],
  ];
  if (!canPlay()) return;
  for (let first = 0, message = ''; ;) {
    let answer = await askForChoice(items.map(([name]) => name), { message, first, quit: 'quit', keys: PLAYING_KEYS });
    message = '';
    if (answer === null) {
      const pill = {};
      const { dropped, stopped } = await play(() => createPills(pill), { zoomLimit: false });
      if (pill.quit || stopped) return;
      if (!dropped) continue;
      answer = { dropped };
    }
    try {
      if (answer.dropped) await playVideos(answer.dropped);
      else {
        first = answer;
        await items[answer][1]();
      }
    } catch (error) {
      message = error.message;
    }
  }
}

async function run() {
  if (program === 'menu') {
    if (!words.length) return showMenu();
    // "player test eye", "player camera" and "player film" skip the menu.
    const known = words[0].toLowerCase();
    if (known === 'test' || known === 'play') [program, ...words] = [known, ...words.slice(1)];
    else program = 'play';
  }
  const [first = ''] = words;
  if (program === 'play' && first.toLowerCase() === 'camera') {
    const wanted = words.slice(1).join(' ');
    return wanted.toLowerCase() === 'choose' ? setCamera() : playCamera(wanted);
  }
  if (program === 'play') {
    // Both "play video film" and "play film" work, and so does a file dropped on player.cmd.
    return playVideos((first.toLowerCase() === 'video' ? words.slice(1) : words).join(' '));
  }
  if (program === 'help') {
    showVideos();
    console.log('');
    showTests();
    console.log(`\nSharper picture: zoom out with ${ZOOM_KEYS}`);
    return undefined;
  }
  if (Object.hasOwn(animations, first.toLowerCase())) return playAnimation(animations[first.toLowerCase()]);
  showTests();
  if (first.toLowerCase() === 'video') fail(`\nFor videos use: play ${words.join(' ')}`);
  if (first) fail(`\nThere is no test called "${first}".`);
  return undefined;
}

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

stopListening();
// Anything still running in the background does not matter any more.
process.exit();
