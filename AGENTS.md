# Recognition — notes for AI agents

## What it is
Browser version of the installation "Recognition" by New American Public Art (owner and creative
director: Dan Sternof Beyer). A webcam locks on to one visitor's face and projects it, zoomed,
centred and eye-levelled, through a mask onto a faceted white head sculpture. Shown outdoors at
Canal Convergence 2025 (Scottsdale), now moving to indoor galleries. It replaces an OBS Studio +
obs-face-tracker (dlib HOG) setup on a Mac mini with a sideways projector.

State (2026-11-28): working in Chrome with a synthetic test camera. Not yet tested with a real
webcam, projector or the real mask PNG.

## Files
- `index.html`: the installation. Sections: settings schema (`SETTING_DEFINITIONS` drives the
  panel and localStorage), camera (auto-retry), MediaPipe detector (IMAGE mode, GPU→CPU fallback,
  30 s retry), search regions (tiles while unlocked, window around face while locked), lock-on,
  virtual camera (exponential easing per axis; zoom eased in log space), mask (destination-in),
  output rotation, settings panel, kiosk helpers (wake lock, cursor hide, optional reload timer).
- `methods.html`: playground comparing 5 tracking methods (skin, motion, template, BlazeFace, mesh).
- `Start Recognition.command`: opens Chrome in kiosk mode with its own profile and
  `--use-fake-ui-for-media-stream` (auto camera permission, needed because Chrome doesn't keep
  camera permission for file:// pages).
- `mask.png`: not in the repo yet; the owner's mask goes here.
- `README.md`, `LICENSE` (MIT).

## How to run
Double-click `Start Recognition.command`, or open `index.html` in Chrome. For testing in the
Claude browser pane there's a `recognition-static` entry in `../.claude/launch.json`
(python http.server on port 8765). The pane has no camera; tests replace `getUserMedia` with a
canvas stream of `https://storage.googleapis.com/mediapipe-assets/portrait.jpg`.

## Decisions
- BlazeFace short-range is the only face detector model MediaPipe publishes, and it misses
  small/far faces. The tile search makes up for that; don't remove it.
- Plugin PID settings were deliberately replaced by one time constant per axis (simpler to tune).
- Mask and framing are in upright-output space (after `outputRotation`).
- Face size default 0.35 (OBS used 0.20 but its dlib box and canvas differ).

## Known issues / next
- Needs internet for MediaPipe at startup. Offline would mean vendoring the library and model
  into the folder and serving locally (Chrome blocks fetch from file://).
- Optional: maximum time on one person before switching to someone else.
