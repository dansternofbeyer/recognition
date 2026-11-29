# Recognition

Browser version of **Recognition** by New American Public Art
([project page](https://www.newamericanpublicart.com/recognition)), first shown at
Canal Convergence 2025 in Scottsdale. A camera picks one visitor, locks on to their face,
and projects it, zoomed, centred and with the eyes level, onto a large faceted head.

This replaces the earlier OBS Studio + [Face Tracker plugin](https://github.com/norihiro/obs-face-tracker)
setup with a single web page.

## Running the show

1. Turn off screen savers, sleep and power saving on the Mac and the projector (still important).
2. Plug in the webcam. Put your mask PNG in this folder as `mask.png`.
3. Double-click **`Start Recognition.command`**. Chrome opens full screen, with no address bar,
   and uses the camera without asking. Quit with **Cmd+Q**.
   (macOS may ask once whether to open the file: right-click it → Open.)

You can also just open `index.html` in Chrome; it will ask for camera permission.

## Setting it up

Press **S** (or double-click the picture) to open the settings. Changes save automatically
and come back after a restart.

- **Camera preview** shows what the detector sees: green = the locked face, blue = where it's looking.
- **Turn output** rotates everything 90° for a projector on its side, like the old OBS scene rotation.
- **Mask**: `mask.png` (opaque = face shows, transparent = black), an uploaded PNG, or a built-in oval.
  The mask is stretched over the upright picture, so with the output turned 90° the mask is portrait.
- **Face size / Maximum zoom / Level the eyes** match the plugin's Zoom / Scale Max / Rotate.
- **Follow, zoom and tilt speed** replace the plugin's Kp, Ki, Td, LPF and Attenuation numbers
  with one plain value each: seconds to catch up.
- **Ignore edges** works like the plugin's crop, for skipping parts of the room (doorways, posters).

Keys: **S** settings · **F** full screen.

## How it finds faces

Google's MediaPipe face detector (BlazeFace) runs in the browser. It shrinks what it looks at
to 128×128 pixels, so on its own it misses people far from the camera. The page works around
that by searching the picture in overlapping zoomed tiles until it finds someone, then looking
only in a window around that person's face. That also keeps it locked on to one person.

`methods.html` is a side page comparing five simpler tracking methods (skin colour, motion,
template matching, face detector, face mesh), from when this version was being explored.

## Needs internet (for now)

MediaPipe and its model download from a CDN when the page starts. After that Chrome usually
caches them, but a gallery without internet is not guaranteed to work yet.

## Credits

- Recognition: New American Public Art (Dan Sternof Beyer, Bevan Weissman, Greg MacGlashing),
  with Wonderspaces, Scottsdale Arts and Canal Convergence.
- Original OBS Face Tracker plugin: Norihiro Kamae.
- Code in this folder: MIT License, see `LICENSE`.
- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) `0.10.14` and its face
  detector model: Apache License 2.0, by Google. Loaded from jsDelivr and Google Cloud Storage,
  not copied into this project.
