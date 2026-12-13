# CMD Video Player
 **This is a program where you can play videos in your own CMD with only characters.**
 **The videos audio plays.**
 **You can watch long movies in CMD.**
 
  **There are 3 tests that you can try or you can add your own because the whole script is open source**
## Screenshots
Screenshot from [Morevna Episode 3](https://commons.wikimedia.org/wiki/File:Morevna_Episode_3.0.2_%28English%29.webm) 
![Morenva Episode 3](images/motoros.png)
![Blossom flower](images/blossom.png)
![Anime eye](images/animeeye.png)
![Earth](images/earth.png)

## Why I made it
- **I think it's fun to see what AI is capable of. Of course this is not AI idea it was my idea. This is special because you can drop your own files in cmd and it even has sounds.**
- **Watching videos in your CMD makes you OPSEC!!!**

## Animations
 **There are currently 3 test animations**
 - Blossom: **`test blossom`**
 - Eye: **`test eye`**
 - Earth: **`test earth`**

## How to run it on Windows
- **[Node.js](https://nodejs.org) 18 or newer is required for this program to work.**
- **[FFmpeg](https://ffmpeg.org) is required if you want to play your own videos in CMD.**

- To download go to Release and download cmd-video-player-windows.zip 
0. If Node.js or FFmpeg is not installed open setup.cmd and it will install the selected ones in the projects own folder.
1. Open the downloaded folder
2. Open **open-cmd.cmd** if you want to test or **play.cmd** if you want to drop a video file to play
3. For a test type: **`test blossom`** / **`test eye`** / **`test earth`**
4. For your own videos write `play video "C:\Path\To\Your\File.mp4"` or `play video yourfilename` and the script searches your pc for that file to find it. 
5. For better resolution press **F11** or **CTRL + MINUS(-)** or **CTRL + scrollwheel up/down** for better resolution and graphics. Although it is scalable but the more you scale it down the graphics will be less good.
- **The programs commands are the same for all operating system**
## How to run it on Linux
- **[Node.js](https://nodejs.org) 18 or newer is required for this program to work.**
- **[FFmpeg](https://ffmpeg.org) is required if you want to play your own videos in the Terminal.**
1. Download the .run file from the Release tab
2. Open terminal in the folder you downloaded it `bash cmd-video-player-linux.run`
3. At first it will ask what to download (1 = both)
4. For a test type `test blossom`

- **To uninstall type in Terminal: `rm -rf ~/.local/share/cmd-video-player`**
- **The programs commands are the same for all operating system**
## How to run it on MacOS
- **[Node.js](https://nodejs.org) 18 or newer is required for this program to work.**
- **[FFmpeg](https://ffmpeg.org) is required if you want to play your own videos in the Terminal.**
- At first open it will ask what to download (1 = both)
1. Download the .tar.gz file from the Release tab then double-click to unzip
2. Open Terminal and type `bash ~/Downloads/cmd-video-player/open-mac.command`
3. Zoom Cmd and +/-
- **The programs commands are the same for all operating system**

## Camera
- **You can view your camera through CMD using `camera` and choosing your camera, then `play camera`**

## Controls

| Key | Action |
|---|---|
| Space | Pause / play |
| Left arrow / Right arrow | 10 seconds back / forward |
| Page Down / Page Up | 1 minute back / forward |
| Up arrow / Down arrow | Volume up / down |
| Mouse wheel | Volume up / down |
| M | Mute |
| R | Restart |
| Q or Esc | Quit |
| Move the mouse | Show the time bar |
| Click or drag on the time bar | Jump to that part |
| Ctrl + mouse wheel/+/- | Zoom in / out |
| F11 | Full screen |

In the test animations only Space, R, Q, Esc, F11 and Ctrl + mouse wheel work.

## How it was made
**This program was made in [Node.js](https://nodejs.org), Javascript and [FFmpeg](https://ffmpeg.org)**

**The most difficult part was to get the resolutions right**

**I honestly think that AI is capable of so much things and the only limit is your imagination.**
## AI disclosure

- **AI only helped me build this layout for the readme and wrote controls.**
- **The idea of this script was mine**
- **The program code is ~99.9% made with AI. I only changed some colours or some setting in it because i don't really understand JavaScript**
- **The test animations were my idea claude only built the code for it**
- **The test animations are made with AI code.**

## Credits
- [Claude](https://claude.com/product/claude-code) used for coding
- [NASA Earth Observatory, Blue Marble](https://visibleearth.nasa.gov/collection/1484/blue-marble) Map for the `test earth`
- [Node.js](https://nodejs.org) needed for the program to run
- [FFmpeg](https://ffmpeg.org) for playing videos
- [Morevna Project](https://morevnaproject.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for test showed at the top
- Me (Fish0969)