// Big letters made of characters, for when the normal text is too small to read.
// Every letter is 3 dots wide and 5 dots tall.

const LETTERS = {
  0: '### #.# #.# #.# ###', 1: '.#. ##. .#. .#. ###', 2: '### ..# ### #.. ###', 3: '### ..# .## ..# ###',
  4: '#.# #.# ### ..# ..#', 5: '### #.. ### ..# ###', 6: '### #.. ### #.# ###', 7: '### ..# ..# .#. .#.',
  8: '### #.# ### #.# ###', 9: '### #.# ### ..# ###', ':': '... .#. ... .#. ...', '/': '..# ..# .#. #.. #..',
  '%': '#.# ..# .#. #.. #.#', '>': '#.. ##. ### ##. #..', '|': '#.# #.# #.# #.# #.#', '?': '### ..# .## ... .#.',
  A: '.#. #.# ### #.# #.#', D: '##. #.# #.# #.# ##.', E: '### #.. ##. #.. ###', G: '### #.. #.# #.# ###', I: '### .#. .#. .#. ###',
  L: '#.. #.. #.. #.. ###', N: '##. #.# #.# #.# #.#', O: '### #.# #.# #.# ###', Q: '.#. #.# #.# #.# .##', S: '### #.. ### ..# ###',
  T: '### .#. .#. .#. .#.', U: '#.# #.# #.# #.# ###', V: '#.# #.# #.# #.# .#.', W: '#.# #.# ### ### #.#', Y: '#.# #.# .#. .#. .#.', ' ': '... ... ... ... ...',
  B: '##. #.# ##. #.# ##.', C: '### #.. #.. #.. ###', F: '### #.. ##. #.. #..', H: '#.# #.# ### #.# #.#',
  J: '..# ..# ..# #.# ###', K: '#.# #.# ##. #.# #.#', M: '#.# ### ### #.# #.#', P: '### #.# ### #.. #..',
  R: '### #.# ##. #.# #.#', X: '#.# #.# .#. #.# #.#', Z: '### ..# .#. #.. ###', '=': '... ### ... ### ...',
  '+': '... .#. ### .#. ...', '-': '... ... ### ... ...', _: '... ... ... ... ###', '.': '... ... ... ... .#.',
  ',': '... ... ... .#. #..', '(': '.#. #.. #.. #.. .#.', ')': '.#. ..# ..# ..# .#.', "'": '.#. .#. ... ... ...',
  '"': '#.# #.# ... ... ...', '!': '.#. .#. .#. ... .#.', '\\': '#.. #.. .#. ..# ..#',
};

// Characters are twice as tall as wide, so a square dot is twice as many columns as rows.
const DOT_COLS = 2;

export const bigWidth = (text, dot) => (text.length * 4 - 1) * dot * DOT_COLS;

// The same letters for the menus, as lines of text. Half blocks make them small enough for whole
// sentences: with scale 1 a letter takes 4 columns and 3 rows, with the space around it.
export function blockText(text, scale) {
  const letters = [...text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()].map((letter) => (LETTERS[letter] ?? LETTERS['?']).split(' '));
  return Array.from({ length: 3 * scale }, (_, row) => {
    const upper = Math.floor((row * 2) / scale);
    const lower = Math.floor((row * 2 + 1) / scale);
    return letters.map((letter) => [0, 1, 2, 3].map((x) => {
      const filled = (y) => letter[y]?.[x] === '#';
      return ' ▄▀█'[(filled(upper) ? 2 : 0) + (filled(lower) ? 1 : 0)].repeat(scale);
    }).join('')).join('');
  });
}

export function drawBig(canvas, col, row, text, dot, color) {
  [...text].forEach((letter, n) => {
    const lines = (LETTERS[letter] ?? LETTERS['?']).split(' ');
    lines.forEach((line, y) => {
      [...line].forEach((filled, x) => {
        if (filled !== '#') return;
        for (let i = 0; i < dot; i++) {
          canvas.text(col + (n * 4 + x) * dot * DOT_COLS, row + y * dot + i, '@'.repeat(dot * DOT_COLS), color);
        }
      });
    });
  });
}
