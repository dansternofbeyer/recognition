# Recognition — notes for AI agents

## What it is
A single-page webcam playground that compares five simple face tracking methods side by side.
Started 2026-11-28. Working and self-contained; meant for exploring and learning.

## Files
- `index.html` — the whole app (HTML, CSS, JS in one file). Sections are labelled
  `// ===== ... =====`. Each method is a factory `createXxxTracker()` returning an object with
  `track(frame)` and optional `reset()`, `grabAt(x, y)`, `hint`. `track` returns
  `{ box, points?, pointRadius?, drawDebug?, info }`, with box/points in **video pixels**.
  Methods are listed in the `METHODS` array, which drives the buttons and explanations.
- `README.md`, `LICENSE` (MIT).

## How to run
Double-click `index.html`. Webcam access works on `file://` in Chrome and Safari.
Methods 4–5 need internet (MediaPipe from jsDelivr, models from storage.googleapis.com).

## Decisions
- Pixel methods (1–3) run on a 160-px-wide copy of each frame for speed; results are scaled up.
- The display is mirrored; clicks are un-mirrored in `handleStageClick`.
- MediaPipe is pinned to `0.10.14` and loaded lazily; GPU delegate first, CPU fallback.
- A shared exponential smoothing step (`smoothBox`) is applied to every method's box.

## Ideas / not done
- Haar-cascade (Viola–Jones) via OpenCV.js, mean-shift / CamShift on a colour histogram,
  Kalman filter instead of plain smoothing, the browser's experimental `FaceDetector` API.
