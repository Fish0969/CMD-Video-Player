// The start screen: drop a video into the window, or type its name.

import { listen } from './keyboard.js';
import { BLACK, cleanPath, isDroppedPath } from './terminal.js';

const ESC = '\x1b[';
const TITLE = 'CMD VIDEO PLAYER';
const HELP = ['Drag a video into this window', 'or type its name and press Enter', '', 'Esc = quit'];

// Resolves to the dropped path or the typed name, or to null when the user quits.
export function askForVideo(message = '') {
  const { stdout } = process;
  return new Promise((resolve) => {
    let typed = '';
    let dropped = '';
    let timer;

    const draw = () => {
      const cols = stdout.columns || 80;
      const rows = stdout.rows || 24;
      const lines = [TITLE, '', ...HELP, '', ...(message ? [...message.split('\n'), ''] : [])];
      const top = Math.max(1, Math.floor((rows - lines.length - 1) / 2));
      let out = `${BLACK}${ESC}2J`;
      lines.forEach((line, i) => {
        const text = line.slice(0, cols - 1);
        const color = i === 0 ? '38;5;211' : i < HELP.length + 3 ? '97' : '93';
        out += `${ESC}${top + i};${Math.max(1, Math.floor((cols - text.length) / 2))}H${ESC}${color}m${text}`;
      });
      out += `${ESC}${top + lines.length};${Math.max(1, Math.floor(cols / 2) - 20)}H${ESC}97m> ${typed.slice(-(cols - 4))}`;
      stdout.write(out);
    };

    const finish = (answer) => {
      clearTimeout(timer);
      stopInput();
      stdout.off('resize', draw);
      stdout.write(`${ESC}?2004l${ESC}0m${ESC}?1049l`);
      resolve(answer);
    };

    function onInput(input) {
      if (dropped || isDroppedPath(input)) {
        // A long path can arrive in pieces, so wait a moment for the rest.
        dropped += input;
        clearTimeout(timer);
        timer = setTimeout(() => finish(cleanPath(dropped)), 120);
        return;
      }
      if (input === '\x1b') return finish(null);
      for (const char of input.replace(/\x1b(?:\[[\d;?<]*[A-Za-z~]|O[A-Z])/g, '')) {
        if (char === '\x03') return finish(null);
        if (char === '\r' || char === '\n') {
          if (typed.trim()) return finish(cleanPath(typed));
        } else if (char === '\x7f' || char === '\b') typed = [...typed].slice(0, -1).join('');
        else if (char >= ' ') typed += char;
      }
      return draw();
    }

    const stopInput = listen(onInput);
    stdout.on('resize', draw);
    stdout.write(`${ESC}?1049h${ESC}?2004h`);
    draw();
  });
}
