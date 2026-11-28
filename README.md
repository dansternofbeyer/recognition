# Recognition

A browser playground for comparing simple face tracking methods on your webcam.

Open `index.html` by double-clicking it, press **Start camera**, and switch between methods:

| # | Method | How it works |
|---|--------|--------------|
| 1 | Skin colour | Marks pixels in the skin-colour range (YCbCr) and keeps the biggest patch. |
| 2 | Motion | Subtracts the previous frame and follows what moved. |
| 3 | Template | Remembers a small picture of your face and searches for it nearby each frame. Click your face to grab it. |
| 4 | Face detector (AI) | Google MediaPipe BlazeFace: a face box plus six keypoints. |
| 5 | Face mesh (AI) | Google MediaPipe Face Landmarker: 478 points over the face. |

Options let you change smoothing, show what each method "sees" (masks and search areas),
and draw the path of the face centre.

Video never leaves your computer. Methods 4 and 5 download the MediaPipe library and model
files from a CDN the first time you choose them, so they need an internet connection.

## Credits

- Code: MIT License, see `LICENSE`.
- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) `0.10.14` and its
  face detector / face landmarker models: Apache License 2.0, by Google. Loaded from
  jsDelivr and Google Cloud Storage, not copied into this project.
