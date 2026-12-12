// Big letters made of characters, for when the normal text is too small to read.
// Every letter is 3 dots wide and 5 dots tall.

const LETTERS = {
  0: '### #.# #.# #.# ###', 1: '.#. ##. .#. .#. ###', 2: '### ..# ### #.. ###', 3: '### ..# .## ..# ###',
  4: '#.# #.# ### ..# ..#', 5: '### #.. ### ..# ###', 6: '### #.. ### #.# ###', 7: '### ..# ..# .#. .#.',
  8: '### #.# ### #.# ###', 9: '### #.# ### ..# ###', ':': '... .#. ... .#. ...', '/': '..# ..# .#. #.. #..',
  '%': '#.# ..# .#. #.. #.#', '>': '#.. ##. ### ##. #..', '|': '#.# #.# #.# #.# #.#', '?': '### ..# .## ... .#.',
  A: '.#. #.# ### #.# #.#', D: '##. #.# #.# #.# ##.', G: '### #.. #.# #.# ###', I: '### .#. .#. .#. ###',
  L: '#.. #.. #.. #.. ###', N: '##. #.# #.# #.# #.#', O: '### #.# #.# #.# ###', S: '### #.. ### ..# ###',
  U: '#.# #.# #.# #.# ###', V: '#.# #.# #.# #.# .#.', ' ': '... ... ... ... ...',
};

// Characters are twice as tall as wide, so a square dot is twice as many columns as rows.
const DOT_COLS = 2;

export const bigWidth = (text, dot) => (text.length * 4 - 1) * dot * DOT_COLS;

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
