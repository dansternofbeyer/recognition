# Recognition

Browser version of **Recognition** by New American Public Art
([project page](https://www.newamericanpublicart.com/recognition)), first shown at
Canal Convergence 2025 in Scottsdale. A camera picks one visitor, locks on to their face,
and projects it, zoomed, centred and with the eyes level, onto a large faceted head.

This replaces the earlier OBS Studio + [Face Tracker plugin](https://github.com/norihiro/obs-face-tracker)
setup with a single web page.

## Running the show

<p align="center">
  <a href="https://dansternofbeyer.github.io/recognition/layout.html">
    <img src="docs/open-layout-button.svg" alt="Open the 3D layout planner" width="420">
  </a>
</p>

<p align="center">
  Runs in the browser (Chrome works best): plan the gallery, try the face tracking with your
  webcam, then press <b>Start Gallery Mode</b>.<br>
  The show itself: <a href="https://dansternofbeyer.github.io/recognition/index.html">index.html</a> ·
  Tracking experiments: <a href="https://dansternofbeyer.github.io/recognition/methods.html">methods.html</a>
</p>

**For galleries, see [GALLERY-GUIDE.md](GALLERY-GUIDE.md)**: the docents' on/off routine and
the one-time setup.

In short:
1. Plan the space in **`layout.html`** (works online). When it looks right, press
   **Start Gallery Mode**, or **Save gallery-link.txt**. The Gallery Mode link carries every
   setting (framing, eye targets, the sculpture-outline mask, output turn, camera resolution),
   so it works on any computer and browser.
2. On the gallery Mac, put `gallery-link.txt` next to **`Start Recognition.command`** and add
   that file to Login Items. Power on = show on: Chrome opens full screen with no address bar
   and uses the camera without asking. Quit with **Cmd+Q**.
3. Turn off screen savers, sleep and power saving on the Mac and the projector.

You can also just open `index.html` in Chrome; it will ask for camera permission. Click the
picture once for full screen.

## Camera: Logitech MX Brio

- **Resolution:** the page asks for **4K at 30 fps** by default (Settings → Camera → Resolution).
  The face is zoomed a lot, especially on a sideways projector, and 4K keeps it sharp. 1080p at
  60 fps is the alternative if motion matters more or the computer struggles. Use a USB 3 port.
- **Field of view:** the MX Brio offers 90°, 78° or 65° diagonal, chosen in Logi Options+.
  Narrower makes far-away faces bigger for the detector; wider covers more of the room. In
  `layout.html`, select the webcam and press *MX Brio 90° / 78° / 65°* to see the difference
  in the webcam view and the "face in picture" measurement. Whatever you choose in Options+,
  pick the same button in the layout page.
- In Logi Options+, leave the camera's own digital zoom at 1× (the page does the zooming), and
  check that the built-in privacy shutter is open.

## Setting it up

Press **S** (or double-click the picture) to open the settings. Changes save automatically
and come back after a restart.

- **Camera preview** shows what the detector sees: green = the locked face, blue = where it's looking.
- **Turn output** rotates everything 90° for a projector on its side, like the old OBS scene rotation.
- **Mask**: *Sculpture outline* (default) draws the sculpture's silhouette from the 3D model exactly
  as the projector sees it, using the layout from `layout.html`. Alternatives: `mask.png`
  (opaque = face shows, transparent = black), an uploaded PNG, or a built-in oval.
- **Face size / Maximum zoom / Level the eyes** match the plugin's Zoom / Scale Max / Rotate.
- **Follow, zoom and tilt speed** replace the plugin's Kp, Ki, Td, LPF and Attenuation numbers
  with one plain value each: seconds to catch up.
- **Ignore edges** works like the plugin's crop, for skipping parts of the room (doorways, posters).

Keys: **S** settings · **F** full screen.

## Planning a gallery: `layout.html`

A 3D model of the installation for dialling in a new space. Open `layout.html` in Chrome.
The side panel is in sections you can open and close (it remembers which); *Hide panel*
(or P) gives the 3D view the whole window.

- The **sculpture** is the real CAD model (`Tech & 3D Models/Recognition_YBF v3.step`).
  The **projector**, **webcam + ring light** and a stand-in **visitor** start where they
  were in Scottsdale. Click any of them, then drag the arrows (W move, E rotate) or type
  exact positions in feet or metres.
- The projector has the settings that matter for fitting a real lens: **throw ratio** (from
  the spec sheet), **lens shift**, picture shape, and roll (90° = on its side).
- The beam is simulated: the picture lands on the sculpture with its own shadows, spills onto
  walls where the mask is bigger than the sculpture, and visitors cast shadows in it.
- **What the projector shows:** the live webcam **face-tracked exactly like the show**
  (press *Start live webcam*), the whole webcam picture, a test grid (TOP should read upright
  on the sculpture), or plain white.
- **Eye targets.** Red dots mark the sculpture's eyes. The page works out where they fall in
  the projector's picture and saves those two points as the show's *eye targets*. With
  *Framing: Put the eyes on the eye targets* (the default), the installation zooms, turns and
  moves each visitor's picture so their eyes land exactly on the sculpture's eyes, with no
  face size or position to tune. The targets update whenever you move the projector or
  sculpture. *Pick the sculpture's eyes* (select the sculpture) lets you click better eye points;
  the test grid shows the targets as red crosshairs. If the status says "at maximum zoom", the
  visitor is too far away for their eyes to spread that wide: raise *Maximum zoom* or bring
  the camera closer. In this mode *Face size* and *Face position X / Y* are greyed out and
  move by themselves to show what the eye framing is doing (your saved values are kept for
  the face-size mode).
- **Effects (prototype)**: switch on *Wink and smile* and now and then the projected face
  winks, smiles, or both, made from the visitor's own live face, while the real visitor
  doesn't. It waits until someone has watched for a few seconds, is holding still and isn't
  already smiling or blinking. *Lingering face* keeps a departing visitor's face on the
  sculpture for a few seconds. Use *Wink now / Smile now* and *Hold effects at full strength*
  with the close-up to tune the strength. For now this lives only in `layout.html`, not the show.
- **Face tracking** shows the tracker's camera view and the main framing sliders (face size,
  position, zoom, speeds). They're the same saved settings `index.html` uses, so a face size
  tuned on the virtual sculpture is the one the show runs with. "Turn output" is shared too.
  (Both pages need to be opened the same way, e.g. both from the folder, to share settings.)
- Small views show what the **webcam** and the **projector** see. *Measurements* gives the
  throw distance, picture size at the sculpture, and how big a visitor's face is in the
  webcam picture (the detector needs roughly 40 px or more).
- **Mask: Sculpture outline** draws the sculpture's exact silhouette as the projector sees it,
  and follows the layout as you move things, so the light stops at the sculpture's edge. The
  show draws the same outline itself from the layout. *Download mask.png* saves it as a file
  if you need a backup (e.g. for OBS).
- *Settings → Export settings (.txt)* / *Load settings…* keep a layout per gallery (with the show's settings and
  the 3D view) as a small text file. Older `recognition-layout.json` files still load. index.html has the same
  buttons for the show's settings alone.

The face mesh in `sculpture-model.js` is generated from the STEP file by `tools/step_to_js.py`:

```bash
~/.local/bin/uv run --no-project --python 3.11 --with cadquery-ocp python tools/step_to_js.py "Tech & 3D Models/Recognition_YBF v3.step" sculpture-model.js 38 mask.png
```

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

## License

Recognition is shared so others can learn from it and build on it, **as long as what they
share stays open in the same way** (share-alike).

| What | License | File |
|------|---------|------|
| Code: `*.html`, `recognition-engine.js`, `tools/`, `Start Recognition.command` | [GNU GPL v3 or later](https://www.gnu.org/licenses/gpl-3.0.html) | `LICENSE` |
| Sculpture design, CAD files (`Tech & 3D Models/`), `sculpture-model.js`, `mask.png`, texts and docs | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | `LICENSES/CC-BY-SA-4.0.txt` |

Copyright © 2026 Dan Sternof Beyer / New American Public Art.

Why two licenses: Creative Commons recommends against CC licenses for software, and the GPL
is the share-alike license made for code. CC BY-SA 4.0 is officially one-way compatible with
GPL v3, so the two fit together. Credit "Recognition by New American Public Art" when you
use or adapt any of it.

Outside libraries keep their own licenses (listed below); they're loaded from CDNs, not copied here.

## Credits

- Recognition: New American Public Art (Dan Sternof Beyer, Bevan Weissman, Greg MacGlashing),
  with Wonderspaces, Scottsdale Arts and Canal Convergence.
- Original OBS Face Tracker plugin: Norihiro Kamae.
- [three.js](https://threejs.org) `0.160.0` (MIT), loaded from jsDelivr, for the 3D layout page.
- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) `0.10.14` and its face
  detector model: Apache License 2.0, by Google. Loaded from jsDelivr and Google Cloud Storage,
  not copied into this project.
