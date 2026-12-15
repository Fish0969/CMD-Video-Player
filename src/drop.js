// The screens in the middle of the window: choose from a list, or drop a video and type its name.

import { blockText } from './font.js';
import { listen } from './keyboard.js';
import { BLACK, cleanPath, isDroppedPath, screenSize } from './terminal.js';
import { resetZoom } from './zoom.js';

const ESC = '\x1b[';
const PINK = '38;5;211';
const WHITE = '97';
const YELLOW = '93';
const GRAY = '90';
const CHOSEN = '48;5;211;30';
// The first menu has this many lines. If it fits with big letters, every screen uses them.
const MENU_LINES = 23;
const isBackspace = (input) => input === '\x7f' || input === '\b';

// Shows the lines of `view()`, each with its colour, and after them what has been typed so far.
// `onInput(input, finish)` gets the keys. A dropped file always ends the screen with { dropped }.
function openScreen(view, onInput) {
  const { stdout } = process;
  return new Promise((resolve) => {
    let dropped = '';
    let timer;
    let shownSize;

    const draw = () => {
      const [cols, rows] = screenSize();
      shownSize = `${cols}x${rows}`;
      const { lines, typed } = view();
      // What does not fit into a small window is left out at the bottom.
      const all = [['CMD VIDEO PLAYER', PINK], [''], ...lines];
      let out = `${ESC}0m${BLACK}${ESC}2J`;

      // After zooming out, normal letters are too small to read.
      const longest = Math.max(...all.map(([line]) => line.length));
      const scale = Math.floor(Math.min(rows / (3 * Math.max(MENU_LINES, all.length + 1)), (cols * 0.96) / (4 * longest)));
      if (scale > 0) {
        if (typed !== undefined) all.push([`> ${typed.slice(-Math.floor(cols / (4 * scale)) + 4)}_`]);
        const first = Math.floor((rows - all.length * 3 * scale) / 2) + 1;
        all.forEach(([line, color = WHITE], i) => {
          const left = Math.max(1, Math.floor((cols - line.length * 4 * scale) / 2));
          blockText(line, scale).forEach((text, n) => {
            if (text.trim() || color === CHOSEN) out += `${ESC}${first + i * 3 * scale + n};${left}H${ESC}0m${BLACK}${ESC}${color}m${text}`;
          });
        });
        stdout.write(`${out}${ESC}0m${BLACK}${ESC}?25l`);
        return;
      }

      all.splice(rows);
      const top = Math.max(1, Math.floor((rows - all.length - 1) / 2));
      all.forEach(([line, color = WHITE], i) => {
        const text = line.slice(0, cols - 1);
        out += `${ESC}${top + i};${Math.max(1, Math.floor((cols - text.length) / 2))}H${ESC}0m${BLACK}${ESC}${color}m${text}`;
      });
      out += `${ESC}0m${BLACK}`;
      if (typed !== undefined) out += `${ESC}${top + all.length};${Math.max(1, Math.floor(cols / 2) - 20)}H${ESC}97m> ${typed.slice(-(cols - 4))}`;
      stdout.write(`${out}${ESC}?25${typed === undefined ? 'l' : 'h'}`);
    };

    const finish = (answer) => {
      clearTimeout(timer);
      stopInput();
      clearInterval(sizeTimer);
      stdout.write(`${ESC}?1007h${ESC}?2004l${ESC}?25h${ESC}0m${ESC}?1049l`);
      resolve(answer);
      return true;
    };

    const stopInput = listen((input) => {
      if (dropped || isDroppedPath(input)) {
        // A long path can arrive in pieces, so wait a moment for the rest.
        dropped += input;
        clearTimeout(timer);
        timer = setTimeout(() => finish({ dropped: cleanPath(dropped) }), 120);
      } else if (input === '\x03') {
        // Ctrl + C always ends the whole program, without any question.
        finish(null);
        process.exit();
      } else if (input === '\x1b') finish(null);
      else if (!onInput(input, finish)) draw();
    });
    // The resize event can arrive late on Windows, so look at the size now and then.
    const sizeTimer = setInterval(() => {
      if (screenSize().join('x') !== shownSize) draw();
    }, 150);
    // Without mode 1007 the wheel is free, so Ctrl + wheel can zoom here too.
    stdout.write(`${ESC}?1049h${ESC}?1007l${ESC}?2004h`);
    resetZoom(screenSize());
    draw();
  });
}

const messageLines = (message) => (message ? [...message.split('\n').map((line) => [line, YELLOW]), ['']] : []);

// Resolves to the dropped path or the typed name, or to null when the user quits.
// `names` are videos that are ready to play.
export async function askForVideo(message = '', names = []) {
  let typed = '';
  const answer = await openScreen(() => ({
    lines: [['Drag a video into this window'], ['or type its name and press Enter'], [''], ['Esc or Backspace = back'], [''], ...(names.length ? [[`Ready to play: ${names.slice(0, 6).join(', ')}`, GRAY], ['']] : []), ...messageLines(message)],
    typed,
  }), (input, finish) => {
    if (isBackspace(input) && !typed) return finish(null);
    for (const char of input.replace(/\x1b(?:\[[\d;?<]*[A-Za-z~]|O[A-Z])/g, '')) {
      if (char === '\x03') return finish(null);
      if (char === '\r' || char === '\n') {
        if (typed.trim()) return finish(cleanPath(typed));
      } else if (isBackspace(char)) typed = [...typed].slice(0, -1).join('');
      else if (char >= ' ') typed += char;
    }
    return false;
  });
  return answer?.dropped ?? answer;
}

// Lines like "Space = pause" below each other, with all the "=" in one column.
function keyLines(keys) {
  const wide = Math.max(...keys.map(([key]) => key.length));
  const lines = keys.map(([key, action]) => (key ? `${key.padEnd(wide)} = ${action}` : ''));
  const width = Math.max(...lines.map((line) => line.length));
  return lines.map((line) => [line.padEnd(width), GRAY]);
}

// Resolves to the place of the chosen item, to { dropped }, or to null when the user quits.
// `keys` are more [key, action] pairs to show under the ones of the menu itself.
export function askForChoice(items, { title = '', message = '', quit = 'back', first = 0, keys = [] } = {}) {
  let chosen = Math.max(0, first);
  const width = Math.max(...items.map((item) => item.length));
  return openScreen(() => ({
    lines: [
      ...(title ? [[title], ['']] : []),
      ...items.map((item, i) => [`  ${i + 1}  ${item.padEnd(width)}  `, i === chosen ? CHOSEN : WHITE]),
      [''],
      ...messageLines(message),
      ...keyLines([
        ['Up / Down or W / S', 'move'],
        ['Enter or a number', 'open'],
        [quit === 'back' ? 'Esc or Backspace' : 'Esc', quit],
        ...keys,
      ]),
    ],
  }), (input, finish) => {
    if (/^(\x1b[[O]A|w)$/i.test(input)) chosen = (chosen + items.length - 1) % items.length;
    else if (/^(\x1b[[O]B|s)$/i.test(input)) chosen = (chosen + 1) % items.length;
    else if (input === '\r' || input === '\n') return finish(chosen);
    // In the first menu there is nothing to go back to, so Backspace does not close it by accident.
    else if (isBackspace(input) && quit === 'back') return finish(null);
    else if (/^[1-9]$/.test(input) && items[input - 1]) return finish(input - 1);
    return false;
  });
}
