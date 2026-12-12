// Reads the keyboard key by key. It stays on until the program ends: on Windows, pausing and
// resuming in between loses the first key that is pressed afterwards.

let listener = null;
let started = false;

// Sends all input to `onInput` until the returned function is called.
export function listen(onInput) {
  const { stdin } = process;
  listener = onInput;
  if (!started) {
    started = true;
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.on('data', (input) => listener?.(input));
    stdin.resume();
  }
  return () => {
    if (listener === onInput) listener = null;
  };
}

export function stopListening() {
  if (!started) return;
  process.stdin.setRawMode(false);
  process.stdin.pause();
}
