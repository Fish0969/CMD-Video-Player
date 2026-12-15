#!/usr/bin/env python3
"""Runs the player in an invisible terminal, presses keys, and looks at what it draws.

Works on macOS and Linux: python3 tests/terminal-test.py
Setup downloads Node.js and FFmpeg into the "tools" folder first, if they are not there yet.
"""
import fcntl
import os
import pty
import re
import select
import signal
import struct
import subprocess
import sys
import tempfile
import termios
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
LAUNCHER = os.path.join(ROOT, 'open-mac.command' if sys.platform == 'darwin' else 'open-linux.sh')
# Only the programs of the system itself, so setup really has to bring the rest.
PATH = '/usr/bin:/bin:/usr/sbin:/sbin'
LEFT, LEAVE = '\x1b[D', '\x1b[?1049l'
failed = []


class Terminal:
    def __init__(self, *args, cols=120, rows=35, **env):
        self.grid = {}
        self.pid, self.fd = pty.fork()
        if self.pid == 0:
            everything = {**os.environ, 'PATH': PATH, 'TERM': 'xterm-256color', 'COLORTERM': 'truecolor', **env}
            os.execve('/bin/bash', ['bash', LAUNCHER, *args], everything)
        self.resize(cols, rows)

    def resize(self, cols, rows):
        fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))

    def send(self, keys):
        os.write(self.fd, keys.encode())

    def read(self, seconds):
        """Everything that was printed during this time."""
        data, end = b'', time.time() + seconds
        while time.time() < end:
            if not select.select([self.fd], [], [], 0.05)[0]:
                continue
            try:
                part = os.read(self.fd, 1 << 20)
            except OSError:
                break
            if not part:
                break
            data += part
        text = data.decode('utf8', 'replace')
        self.draw(text)
        return text

    def wait_for(self, wanted, seconds):
        seen, end = '', time.time() + seconds
        while time.time() < end and not re.search(wanted, plain(seen)):
            seen += self.read(0.3)
        return seen

    def draw(self, text):
        row = col = 0
        for move in re.finditer(r'\x1b\[(\d+);(\d+)H|\x1b\[[0-9;?]*[a-zA-Z]|([^\x1b])', text):
            if move[1]:
                row, col = int(move[1]), int(move[2])
            elif move[3]:
                self.grid[row, col] = move[3]
                col += 1

    def clock(self):
        """The time on the time bar, in seconds. Moving the mouse shows the bar."""
        self.send(f'\x1b[<35;60;{20 + int(time.time()) % 5}M')
        self.read(1.2)
        for row in range(1, 60):
            line = ''.join(self.grid.get((row, col), ' ') for col in range(1, 200))
            found = re.search(r'(\d+):(\d\d) / \d', line)
            if found:
                return int(found[1]) * 60 + int(found[2])
        return None

    def closed(self, seconds=8):
        end = time.time() + seconds
        while time.time() < end:
            self.read(0.1)
            if os.waitpid(self.pid, os.WNOHANG)[0]:
                return True
        os.kill(self.pid, signal.SIGKILL)
        os.waitpid(self.pid, 0)
        return False


def plain(text):
    return re.sub(r'\x1b\[[0-9;?]*[a-zA-Z]|\r', '', text)


def check(name, good, details=''):
    print(f'{"OK  " if good else "FAIL"}  {name}  {details}', flush=True)
    if not good:
        failed.append(name)


def drawn(text):
    return len(re.findall(r'\x1b\[38;[25];', text)) > 200


def running():
    processes = subprocess.run(['ps', '-axo', 'args'], capture_output=True, text=True).stdout
    return [line[:90] for line in processes.splitlines() if re.match(r'(\S*/)?(ffmpeg|ffplay) ', line)]


print('System:', *os.uname()[::2], flush=True)
setup = subprocess.run(['/bin/bash', LAUNCHER, 'setup', '--yes'], env={**os.environ, 'PATH': PATH}, capture_output=True, text=True)
print(plain(setup.stdout))
check('setup', setup.returncode == 0 and 'Ready!' in setup.stdout, '' if setup.returncode == 0 else setup.stderr[-600:])
if failed:
    sys.exit(1)

window = Terminal()
start = window.wait_for('video player .*> $', 20)
check('the window opens', 'play video' in plain(start) and 'video player' in plain(start))
window.send('test -f /etc/hosts && echo still""works\r')
check('the normal test command', 'stillworks' in plain(window.read(1.5)))

for name in ('blossom', 'eye', 'earth'):
    window.send(f'test {name}\r')
    picture = window.read(5)
    check(f'test {name}', drawn(picture), f'{len(picture)} characters sent')
    window.send('q')
    check('  q ends it', LEAVE in window.read(1.5))

with tempfile.TemporaryDirectory() as folder:
    film = os.path.join(folder, "My Film's.mp4")
    subprocess.run([os.path.join(TOOLS, 'ffmpeg/ffmpeg'), '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25',
                    '-f', 'lavfi', '-i', 'anullsrc', '-t', '90', '-c:v', 'mpeg4', '-c:a', 'aac', film], check=True)
    window.send(f'play video "{film}"\r')
    picture = window.read(8)
    check('a video', drawn(picture), '' if drawn(picture) else plain(picture)[-400:])
    print('      sound:', 'playing' if any('ffplay' in line for line in running()) else 'no sound device on this computer')

    before, began = window.clock(), time.time()
    window.read(6)
    after, took = window.clock(), time.time() - began
    check('the time runs', None not in (before, after) and abs(after - before - took) < 2.5, f'{before} -> {after} in {took:.1f} s')
    window.send(LEFT)
    window.read(1)
    back = window.clock()
    check('left arrow goes back', None not in (after, back) and back < after, f'{after} -> {back}')
    window.resize(160, 50)
    check('a bigger window', drawn(window.read(2)))
    window.send('q')
    window.read(2)
    check('nothing keeps running', not running(), running() or '')

    window.send('play\r')
    check('the drop screen', 'Drag a video' in plain(window.read(2.5)))
    window.send(re.sub(r"([ '])", r'\\\1', film) + ' ')
    check('a dropped video', drawn(window.read(6)))
    window.send('q')
    window.read(2)
    window.send('\x1b')
    window.read(1)

window.send('camera\r')
cameras = plain(window.wait_for(r'Which camera|No camera|setup', 15))
check('the camera list answers', 'Which camera' in cameras or 'No camera' in cameras, cameras[-300:].strip())
if 'Which camera' in cameras:
    window.send('\x1b')
    window.read(1)
window.send('exit\r')
check('the window closes', window.closed())

menu = Terminal('menu')
check('the menu opens', 'Webcam' in plain(menu.read(4)))
menu.send('s')
menu.read(0.5)
menu.send('\x1b[A')
menu.read(0.5)
menu.send('\r')
check('arrows and Enter open the tests', 'Blossom' in plain(menu.read(1)))
menu.send('3')
check('a number starts the eye', drawn(menu.read(4)))
menu.send('\x7f')
check('Backspace goes back to the tests', 'Blossom' in plain(menu.read(1.5)))
menu.send('\x1b')
check('Esc goes back to the menu', 'Webcam' in plain(menu.read(1)))
menu.send('2')
check('the menu opens the drop screen', 'Drag a video' in plain(menu.read(1.5)))
menu.send('\x7f')
check('Backspace goes back from there', 'Webcam' in plain(menu.read(1)))
menu.send('\x1b')
check('Esc shows the pills', drawn(menu.read(2)))
menu.send('2')
check('the red one stays', 'Webcam' in plain(menu.read(1.5)))
menu.send('\x1b')
menu.read(1)
menu.send('\r')
check('the blue one quits', menu.closed())

old = Terminal('test', 'eye', TERM_PROGRAM='Apple_Terminal', COLORTERM='')
picture = old.read(5)
check('256 colours for older Macs', '\x1b[38;5;' in picture and '\x1b[38;2;' not in picture and drawn(picture))
old.send('q')
check('  q ends it', old.closed())

print(f'\n{"Failed: " + ", ".join(failed) if failed else "Everything works."}')
sys.exit(1 if failed else 0)
