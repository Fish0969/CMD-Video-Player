# CMD Video Player (with audio)
This is a program where you can play videos in your own CMD with only characters.

The videos audio plays.

You can watch long movies in CMD.
 
There are 3 tests that you can try.


## Why I made it
- **I think it's fun to see what AI is capable of. Of course this is not AI idea it was my idea. This is special because you can drop your own files in cmd and it even has sounds.**
- **Watching videos in your CMD makes you OPSEC!!!**


## Where to find the zip files

1. Click on [Releases](https://github.com/Fish0969/CMD-Video-Player/tags) then choose the version you want to download
2. Scroll down at the bottom and there will be the zipped files

## How to run

### Requirements (The program installs them at first open)
- **[Node.js](https://nodejs.org) 18 or newer is required for this program to work.**
- **[FFmpeg](https://ffmpeg.org) is required if you want to play your own videos in the Terminal.**

### Windows



1. Download the .zip file from the Release tab
2. Unzip then, open the downloaded folder
3. Open **player.cmd**
4. For a test press `1` and choose a test with number from 1-3
5. For your own videos press 2 and then drop your videofile or type the name of your file and the program will find it
6. For better resolution press **F11** or **CTRL + MINUS(-)** or **CTRL + scrollwheel up/down** for better resolution and graphics.
The more you scale down the harder it will be for your pc to render and you may experience minor lags.

### Linux

1. Download the .run file from the Release tab
2. Open terminal in the folder you downloaded it `bash cmd-video-player-linux.run`
3. At first open it will ask what to download (1 = both)

- **To uninstall type in Terminal: `rm -rf ~/.local/share/cmd-video-player`**

### MacOS

- At first open it will ask what to download the required programs (1 = both)
1. Download the .tar.gz file from the Release tab then double-click to unzip
2. Open Terminal and type `bash ~/Downloads/cmd-video-player/open-mac.command`
3. Zoom Cmd and +/-


## Controls

### Menu
| Keybind | Action |
|---|---|
| Up arrow / Down arrow / W / S | Moving in the menu | 
| Enter / Action number | Open |
| Esc / Backspace | Back |
| Esc in the main menu | Leave menu |

### Video
| Keybind | Action |
|---|---|
| Space | Stop/Play|
|Left arrow / Right arrow | 10s back or front |
| PGdown / PGup | 1 min back or front |
| Up arrow / Down arrow / MouseWheel | Volume up/down |
| M | Mute|
| R | Restart |
| Moving the mouse | The bar appears |
| Clicking or moving on the timeline | Jump there |

### Camera
| Keybind | Action |
|---|---|
| 3 | Opens the camera in the menu |
| Space | Freeze the image|
| M | Mirror |
| C | Next camera |

### Tests
| Keybind | Action |
|---|---|
| Space | Stop / Play |
| R | Restart |

### Everywhere
| Keybind | Action |
|---|---|
| Ctrl+MouseWheel / Ctrl -,+ | Zoom |
| F11 | Fullscreen | 
| Q / Escape / Backspace| Leave, go back |


## AI disclosure
- **The idea of this program was mine**
- **The program code is ~99.9% made with AI. I only changed some colours or some setting in it because i don't really understand JavaScript**
- **The test animations were my idea claude only built the code for it**
- **The test animations and the quit menus screen are made with AI code.**

## How it was made
**This program was made in [Node.js](https://nodejs.org), Javascript and [FFmpeg](https://ffmpeg.org), and with the help of Claude Code**

**The most difficult part was to get the resolutions right and the readable small texts**

**I honestly think that AI is capable of so much things and the only limit is your imagination.**

## Screenshots
[Screenshot from Morevna Episode 3](https://commons.wikimedia.org/wiki/File:Morevna_Episode_3.0.2_%28English%29.webm) 
![Morevna Episode 3](images/motoros.png)
![Blossom flower](images/blossom.png)
![Anime eye](images/animeeye.png)
![Earth](images/earth.png)

## Credits
- [Claude](https://claude.com/product/claude-code) used for coding
- [NASA Earth Observatory, Blue Marble](https://visibleearth.nasa.gov/collection/1484/blue-marble) Map for the `test earth`
- [Node.js](https://nodejs.org) needed for the program to run
- [FFmpeg](https://ffmpeg.org) for playing videos
- [Morevna Project](https://morevnaproject.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for test showed at the top and in the linux version
- [The Matrix (1999) Movie](https://www.imdb.com/title/tt0133093/), Picture from the movie The Matrix, Used for the quit screen
- Me (Fish0969)