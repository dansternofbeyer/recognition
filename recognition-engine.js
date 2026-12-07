/*
  recognition-engine.js — the face tracking behind Recognition, shared by two pages:
    - index.html   the installation itself (draws to the projector)
    - layout.html  the 3D planner (draws onto the virtual sculpture)

  Given a <video> of the webcam, it finds faces, locks on to one person, and works out
  the "virtual camera": which part of the webcam picture to show, how zoomed in, and how
  far to turn it so the eyes are level. It then draws that framed picture into any 2D
  canvas context. Masking and turning the output for a sideways projector are left to
  each page.

  Settings are described once here (SETTING_DEFINITIONS) and saved in localStorage under
  one key. Both pages read and write the same saved settings, so tuning the tracking in
  the 3D planner carries over to the show (when both are opened the same way, e.g. both
  from the folder).

  Loaded with a plain <script src>, so it also works when pages are opened from file://.
  It creates one global: window.RecognitionEngine.

  Copyright (C) 2026 Dan Sternof Beyer / New American Public Art
  SPDX-License-Identifier: GPL-3.0-or-later
  Free software under the GNU General Public License, version 3 or later: you may use,
  change and share it, as long as what you share stays under the same license. See LICENSE.
*/
(function () {
  "use strict";

  // ===== Library and model locations =====

  const MEDIAPIPE_VERSION = "0.10.14";
  const MEDIAPIPE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}`;
  const FACE_DETECTOR_MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

  // ===== Settings =====
  // Every adjustable value is described once here. index.html builds its settings panel
  // from this list. Where an OBS Face Tracker setting did the same job, the help says so.

  const SETTINGS_STORAGE_KEY = "recognition.settings.v1";

  // How the sculpture appears in the projector's picture in the Scottsdale layout (a 4×4
  // matrix, see "Sculpture outline mask" below). layout.html replaces it for each gallery.
  const SCOTTSDALE_SCULPTURE_TO_PROJECTOR = [
    9.934864e-16, -7.822222, 7.437513e-18, 7.412762e-18, 4.295702, 1.695711e-15, 0.2171623, 0.2164396,
    0.9523343, 3.759301e-16, -0.9795558, -0.976296, 0.0672317, -0.1392356, 8.928111, 9.098068];

  const SETTING_DEFINITIONS = [
    { group: "Camera",
      tip: "Choose which webcam feeds the show, its resolution, and whether the picture is mirrored." },
    { key: "cameraId", label: "Camera", type: "camera", defaultValue: "" },
    { key: "cameraResolution", label: "Resolution", type: "select", defaultValue: "4k",
      options: [["4k", "4K (3840×2160, 30 fps): sharpest zoom"], ["1080p", "1080p (1920×1080, 60 fps): smoother, lighter"]],
      help: "The picture is zoomed in a lot (often 4–8× on a sideways projector), so 4K keeps faces sharp. " +
            "The Logitech MX Brio does 4K at 30 fps or 1080p at 60 fps." },
    { key: "mirror", label: "Mirror image", type: "checkbox", defaultValue: true,
      help: "Like looking in a mirror. Turn off to show people as others see them." },

    { group: "Finding faces",
      tip: "Set where in the camera picture faces are looked for and how sure the detector must be." },
    { key: "detectLeft", label: "Ignore left edge", type: "range", min: 0, max: 0.45, step: 0.01, defaultValue: 0,
      help: "Fraction of the camera picture to skip (like the plugin's crop). Cropping also helps find faces further away." },
    { key: "detectRight", label: "Ignore right edge", type: "range", min: 0, max: 0.45, step: 0.01, defaultValue: 0 },
    { key: "detectTop", label: "Ignore top edge", type: "range", min: 0, max: 0.45, step: 0.01, defaultValue: 0 },
    { key: "detectBottom", label: "Ignore bottom edge", type: "range", min: 0, max: 0.45, step: 0.01, defaultValue: 0 },
    { key: "minConfidence", label: "Confidence needed", type: "range", min: 0.2, max: 0.95, step: 0.05, defaultValue: 0.5,
      help: "Lower finds more faces but may lock on to things that aren't faces." },
    { key: "lostSeconds", label: "Hold after losing (s)", type: "range", min: 0, max: 5, step: 0.1, defaultValue: 1.5,
      help: "How long to keep the last face on screen after it disappears (like the tracking threshold)." },

    { group: "Framing",
      tip: "Set how a locked face is zoomed, turned and placed in the projected picture." },
    { key: "framingMode", label: "Framing", type: "select", defaultValue: "eyes",
      options: [["eyes", "Put the eyes on the eye targets"], ["face", "Face size and position sliders"]],
      help: "Eye targets: the visitor's eyes are zoomed, turned and moved to land exactly on the sculpture's eyes. " +
            "The targets are set by the 3D layout page (layout.html) for the current layout." },
    { key: "eyeTargetLeftX", label: "Left eye target X", type: "range", min: 0, max: 1, step: 0.001, defaultValue: 0.289,
      help: "Where the eyes go, as fractions of the upright picture (0,0 = top left). Set by layout.html." },
    { key: "eyeTargetLeftY", label: "Left eye target Y", type: "range", min: 0, max: 1, step: 0.001, defaultValue: 0.497 },
    { key: "eyeTargetRightX", label: "Right eye target X", type: "range", min: 0, max: 1, step: 0.001, defaultValue: 0.727 },
    { key: "eyeTargetRightY", label: "Right eye target Y", type: "range", min: 0, max: 1, step: 0.001, defaultValue: 0.497 },
    { key: "faceSize", label: "Face size", type: "range", min: 0.1, max: 1.2, step: 0.01, defaultValue: 0.35,
      help: "With 'Face size and position' framing: face height as a fraction of the output height (the plugin's Zoom)." },
    { key: "offsetX", label: "Face position X", type: "range", min: -0.5, max: 0.5, step: 0.01, defaultValue: 0,
      help: "0 is the centre, ±0.5 is the edge." },
    { key: "offsetY", label: "Face position Y", type: "range", min: -0.5, max: 0.5, step: 0.01, defaultValue: 0 },
    { key: "scaleMax", label: "Maximum zoom", type: "range", min: 1, max: 8, step: 0.1, defaultValue: 4.5,
      help: "Limits zooming in on far-away faces, which would look blurry (the plugin's Scale Max)." },
    { key: "rotate", label: "Level the eyes", type: "checkbox", defaultValue: true,
      help: "Turns the picture so the eyes stay level when someone tilts their head (the plugin's Rotate)." },
    { key: "maxTilt", label: "Maximum tilt (°)", type: "range", min: 0, max: 60, step: 1, defaultValue: 40 },

    { group: "Movement",
      tip: "Set how quickly the projected face follows a visitor's moves, zoom and head tilt." },
    { key: "positionResponse", label: "Follow speed (s)", type: "range", min: 0.05, max: 2, step: 0.05, defaultValue: 0.35,
      help: "Seconds to catch up with a move. Smaller is snappier, larger is smoother (replaces Kp / Ki / Td / LPF)." },
    { key: "zoomResponse", label: "Zoom speed (s)", type: "range", min: 0.05, max: 3, step: 0.05, defaultValue: 0.8,
      help: "Like the plugin's Attenuation and LPF z." },
    { key: "rotationResponse", label: "Tilt speed (s)", type: "range", min: 0.05, max: 2, step: 0.05, defaultValue: 0.5 },

    { group: "When nobody is there",
      tip: "Choose what the sculpture shows between visitors and how fast it fades." },
    { key: "idleMode", label: "Show", type: "select", defaultValue: "room",
      options: [["room", "The whole camera view"], ["black", "Black"]] },
    { key: "fadeSeconds", label: "Fade time (s)", type: "range", min: 0.1, max: 5, step: 0.1, defaultValue: 1 },

    { group: "Look",
      tip: "Adjust the projected picture's brightness, contrast and colour." },
    { key: "brightness", label: "Brightness", type: "range", min: 0.3, max: 2, step: 0.05, defaultValue: 1 },
    { key: "contrast", label: "Contrast", type: "range", min: 0.3, max: 2, step: 0.05, defaultValue: 1 },
    { key: "saturation", label: "Colour", type: "range", min: 0, max: 2, step: 0.05, defaultValue: 1,
      help: "0 is black and white." },

    { group: "Output",
      tip: "Turn the output for a sideways projector, choose the mask, and set a daily restart." },
    { key: "outputRotation", label: "Turn output", type: "select", defaultValue: "0",
      options: [["0", "0° (normal)"], ["90", "90° clockwise"], ["180", "180°"], ["270", "90° anticlockwise"]],
      help: "For a projector mounted on its side. The mask and framing follow the turned picture." },
    { key: "maskMode", label: "Mask", type: "select", defaultValue: "sculpture",
      options: [["sculpture", "Sculpture outline (from the 3D layout)"], ["file", "PNG file (mask.png)"],
                ["oval", "Built-in oval"], ["none", "No mask"]],
      help: "Sculpture outline: drawn from the 3D model exactly as the projector sees it, using the layout " +
            "from layout.html. Light stops at the sculpture's edge." },
    // Set by layout.html: carries the sculpture's 3D model into the projector's picture
    // (sculpture → projector, a 4×4 matrix). Not shown in the panel.
    { key: "sculptureToProjector", type: "hidden", defaultValue: SCOTTSDALE_SCULPTURE_TO_PROJECTOR },
    // Which version of the saved settings this is, for one-time updates (see loadSettings).
    { key: "settingsVersion", type: "hidden", defaultValue: 2 },
    { key: "reloadHours", label: "Restart page every (h)", type: "range", min: 0, max: 24, step: 1, defaultValue: 0,
      help: "0 = never. A daily restart guards against slow memory build-up over long shows." },
  ];

  // "How … works" text for the drop-downs whose choices work differently (not just look
  // different), keyed by setting and choice. Both pages show it under the drop-down, so it
  // must agree with the code below: change a method, change its text in the same commit.
  const SETTING_EXPLANATIONS = {
    framingMode: {
      eyes: "<p>BlazeFace gives the visitor's two eye centres. Two points fix one zoom, turn and shift " +
            "exactly: zoom = target spacing ÷ eye spacing, turn = angle of the target line − angle of the " +
            "eye line, and the point between the eyes lands between the targets.</p>" +
            "<p>The eye targets come from layout.html, which projects the sculpture's eye sockets through " +
            "the projector. The eye spacing is averaged per person (as a ratio of the face box) because the " +
            "raw spacing jitters. Zoom is still capped by Maximum zoom and the turn by Maximum tilt.</p>",
      face: "<p>Zooms so BlazeFace's face box is Face size × the picture height, and puts the face centre at " +
            "Face position X / Y (0 = middle). Level the eyes turns the picture by the face's tilt.</p>" +
            "<p>This is how the old OBS Face Tracker plugin framed. It doesn't know where the sculpture's " +
            "eyes are, so the eyes only line up if the sliders are tuned by eye.</p>",
    },
    maskMode: {
      sculpture: "<p>Every triangle of the sculpture's 3D model (sculpture-model.js) is carried into the " +
                 "projector's picture by one 4×4 matrix that layout.html saves for the current layout, " +
                 "filled white, with the seams between the 38 panels filled in, then turned to match Turn " +
                 "output.</p><p>Light stops exactly at the sculpture's edge, as long as the layout's " +
                 "measurements match the room. Until a layout is made it uses the Scottsdale one.</p>",
      file: "<p>A PNG stretched over the whole picture: opaque pixels let light through, transparent pixels " +
            "stay black. index.html uses mask.png from its folder or one uploaded under Mask image; " +
            "layout.html uses the built-in Scottsdale FaceMask.png.</p><p>It doesn't follow layout " +
            "changes. Make a fresh one with Download mask.png on the 3D layout page.</p>",
      oval: "<p>A fixed ellipse in the middle of the picture, 84% of its width and 92% of its height. A " +
            "quick stand-in when there is no layout or PNG; it won't match the sculpture's outline.</p>",
      none: "<p>The whole picture is projected and light spills past the sculpture onto the wall behind. " +
            "Useful for lining up the projector.</p>",
    },
  };

  function defaultSettings() {
    const defaults = {};
    for (const definition of SETTING_DEFINITIONS) {
      if (definition.key) defaults[definition.key] = definition.defaultValue;
    }
    return defaults;
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
      return { ...defaultSettings(), ...updateOldSettings(saved) };
    } catch {
      return defaultSettings();
    }
  }

  /**
   * One-time updates for settings saved by earlier versions:
   *   version 1 → 2: the sculpture-outline mask arrived and became the default, so browsers
   *   that had saved the old default ("PNG file") switch to it.
   */
  function updateOldSettings(saved) {
    const isEmpty = Object.keys(saved).length === 0;
    if (!isEmpty && (saved.settingsVersion ?? 1) < 2) {
      if (saved.maskMode === "file") saved.maskMode = "sculpture";
      saved.settingsVersion = 2;
    }
    return saved;
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }

  /** The getUserMedia video request for the chosen resolution. */
  function cameraConstraints(settings) {
    return settings.cameraResolution === "1080p"
      ? { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } }
      : { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 } };
  }

  // ===== Gallery Mode links =====
  // A Gallery Mode link carries every setting in the address of index.html, after
  // "#gallery=". Opening it on any computer or browser starts the show with exactly the
  // setup made in layout.html, without relying on what that browser has saved.

  function toBase64Url(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    bytes.forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(encoded) {
    const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(binary, character => character.charCodeAt(0)));
  }

  /** The settings that travel in a link (not the camera's ID, which differs per computer). */
  function galleryLinkFragment(settings) {
    const shared = { ...settings };
    delete shared.cameraId;
    return "gallery=" + toBase64Url(JSON.stringify(shared));
  }

  /** Reads settings from a "#gallery=…" address fragment, or returns null. */
  function settingsFromGalleryFragment(hash) {
    const match = /gallery=([A-Za-z0-9_-]+)/.exec(hash || "");
    if (!match) return null;
    try {
      return JSON.parse(fromBase64Url(match[1]));
    } catch {
      return null;
    }
  }

  // ===== Sculpture outline mask =====
  // The sculpture's triangles (from sculpture-model.js) are carried into the projector's
  // picture with one 4×4 matrix and filled in white. The result is the sculpture's exact
  // silhouette as the projector sees it, used as the mask.

  let sculpturePositionsCache = null;

  /** All sculpture triangle corners as x, y, z (metres, centred on the sculpture). */
  function sculpturePositions() {
    if (sculpturePositionsCache) return sculpturePositionsCache;
    const model = window.RECOGNITION_SCULPTURE;
    if (!model) return null;
    const bytes = Uint8Array.from(atob(model.positionsInt16Base64), character => character.charCodeAt(0));
    const packed = new Int16Array(bytes.buffer);
    const positions = new Float32Array(packed.length);
    for (let i = 0; i < packed.length; i++) positions[i] = (packed[i] / 32767) * model.halfSize[i % 3];
    sculpturePositionsCache = positions;
    return positions;
  }

  let outlineCache = { key: "", canvas: null };

  /**
   * The sculpture's silhouette in the upright picture (white on transparent), or null if
   * the model or matrix isn't available. Cached until the layout, turn or size changes.
   */
  function sculptureOutline(uprightWidth, uprightHeight, settings) {
    const matrix = settings.sculptureToProjector;
    const positions = sculpturePositions();
    if (!matrix || !positions) return null;
    const key = JSON.stringify([matrix, settings.outputRotation, uprightWidth, uprightHeight]);
    if (outlineCache.key === key) return outlineCache.canvas;

    const canvas = document.createElement("canvas");
    canvas.width = uprightWidth;
    canvas.height = uprightHeight;
    const context = canvas.getContext("2d");

    // The projector's own picture is the upright one turned by "Turn output".
    const degrees = Number(settings.outputRotation);
    const turn = (degrees * Math.PI) / 180;
    const sideways = degrees === 90 || degrees === 270;
    const projectorWidth = sideways ? uprightHeight : uprightWidth;
    const projectorHeight = sideways ? uprightWidth : uprightHeight;
    const cosTurn = Math.cos(turn), sinTurn = Math.sin(turn);

    /**
     * Sculpture point → position in the upright picture, or null if behind the projector.
     * The matrix is stored column by column (like three.js), so matrix[12..14] is the
     * translation. Dividing by the fourth coordinate gives perspective.
     */
    function toPicture(x, y, z) {
      const depth = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
      if (depth <= 0) return null;
      // −1…1 across the projector's picture, y up.
      const acrossX = (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / depth;
      const acrossY = (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / depth;
      // Pixels from the picture's centre, y down like a canvas.
      const projectorX = (acrossX * projectorWidth) / 2, projectorY = (-acrossY * projectorHeight) / 2;
      // Undo "Turn output" to land in the upright picture.
      return [projectorX * cosTurn + projectorY * sinTurn + uprightWidth / 2,
              -projectorX * sinTurn + projectorY * cosTurn + uprightHeight / 2];
    }

    // One path with every triangle wound the same way, so overlapping triangles add up
    // instead of cancelling. A thin stroke closes hairline gaps between neighbours.
    const path = new Path2D();
    for (let i = 0; i < positions.length; i += 9) {
      const a = toPicture(positions[i], positions[i + 1], positions[i + 2]);
      const b = toPicture(positions[i + 3], positions[i + 4], positions[i + 5]);
      const c = toPicture(positions[i + 6], positions[i + 7], positions[i + 8]);
      if (!a || !b || !c) continue;
      const clockwise = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      const [second, third] = clockwise ? [b, c] : [c, b];
      path.moveTo(a[0], a[1]);
      path.lineTo(second[0], second[1]);
      path.lineTo(third[0], third[1]);
      path.closePath();
    }
    context.fillStyle = "#fff";
    context.strokeStyle = "#fff";
    context.lineWidth = 1;
    context.fill(path);
    context.stroke(path);
    fillEnclosedHoles(context, uprightWidth, uprightHeight);

    outlineCache = { key, canvas };
    return canvas;
  }

  /**
   * The sculpture is built from 38 separate panels, and thin seams between them show up as
   * see-through specks in the silhouette. Anything transparent that can't be reached from
   * the picture's border is one of those specks, so it is filled in. Real dips in the
   * outline (around the chin, ears) touch the outside and are left alone.
   */
  function fillEnclosedHoles(context, width, height) {
    const image = context.getImageData(0, 0, width, height);
    const pixels = image.data;
    const outside = new Uint8Array(width * height);
    const stack = [];
    const visit = index => {
      if (!outside[index] && pixels[index * 4 + 3] < 128) { outside[index] = 1; stack.push(index); }
    };
    for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
    for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
    while (stack.length > 0) {
      const index = stack.pop();
      const x = index % width;
      if (x > 0) visit(index - 1);
      if (x < width - 1) visit(index + 1);
      if (index >= width) visit(index - width);
      if (index < width * (height - 1)) visit(index + width);
    }
    for (let index = 0; index < width * height; index++) {
      if (!outside[index]) pixels.fill(255, index * 4, index * 4 + 4);
    }
    context.putImageData(image, 0, 0);
  }

  // ===== Face detector (MediaPipe) =====
  // One detector is shared by every tracker on the page; it loads the first time it's asked for.

  let visionPromise = null;
  let detectorPromise = null;

  /** The MediaPipe library and its files, loaded once and shared (also by recognition-effects.js). */
  function loadVision() {
    if (!visionPromise) {
      visionPromise = (async () => {
        const vision = await import(`${MEDIAPIPE_URL}/vision_bundle.mjs`);
        const fileset = await vision.FilesetResolver.forVisionTasks(`${MEDIAPIPE_URL}/wasm`);
        return { vision, fileset };
      })();
      visionPromise.catch(() => { visionPromise = null; });
    }
    return visionPromise;
  }

  function loadDetector(minimumConfidence) {
    if (!detectorPromise) {
      detectorPromise = (async () => {
        const { vision, fileset } = await loadVision();
        return createDetectorWithFallback(vision.FaceDetector, fileset, minimumConfidence);
      })();
      // If it fails (most likely no internet), let the next call try again.
      detectorPromise.catch(() => { detectorPromise = null; });
    }
    return detectorPromise;
  }

  /** Uses the graphics card when it can, otherwise the CPU. */
  async function createDetectorWithFallback(FaceDetector, fileset, minimumConfidence) {
    for (const delegate of ["GPU", "CPU"]) {
      try {
        return await FaceDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_DETECTOR_MODEL_URL, delegate },
          // "IMAGE" mode: each call looks at a different part of the picture, so frames
          // are not a continuous video from the detector's point of view.
          runningMode: "IMAGE",
          minDetectionConfidence: minimumConfidence,
        });
      } catch (error) {
        if (delegate === "CPU") throw error;
      }
    }
  }

  // ===== Small helpers =====

  /** Fraction of the remaining distance to cover this frame, for a given time constant. */
  function easingStep(secondsElapsed, timeConstant) {
    return 1 - Math.exp(-secondsElapsed / Math.max(0.01, timeConstant));
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  // ===== Tracker =====

  /**
   * Creates a tracker for one webcam video.
   *   video:    the <video> element showing the webcam
   *   settings: a settings object (from loadSettings); read live, so changes apply at once
   */
  function createTracker(video, settings) {
    const DETECTION_MAX_WIDTH = 640;
    const detectionCanvas = document.createElement("canvas");
    const detectionContext = detectionCanvas.getContext("2d");

    let detector = null;
    let lockedFace = null;        // the face being shown, or null when nobody is locked
    let lockedFaceLastSeen = 0;   // time (ms) the locked face was last detected
    let lockedFaceSince = 0;      // time (ms) the current person was first locked on
    let eyeSpacingRatio = null;   // this person's eye spacing ÷ face box height, averaged
    let zoomLimited = false;      // true when "Maximum zoom" stops the framing from fitting
    let lastFaces = [];
    let lastSearchRegion = null;
    let searchStep = 0;
    let lastVideoTime = -1;
    let lastUpdateTime = performance.now();

    // The virtual camera: a centre (camera pixels), a zoom (output pixels per camera pixel),
    // a tilt (radians) and a brightness ("presence") used for fading in and out.
    // The anchor (0–1 fractions of the output) is where the view's centre lands in the picture.
    const view = { centerX: 0, centerY: 0, anchorX: 0.5, anchorY: 0.5, zoom: 1, tilt: 0, presence: 0, initialised: false };

    function videoIsReady() {
      return video.readyState >= 2 && video.videoWidth > 0;
    }

    // ----- Where to look -----

    /** The part of the camera picture the detector looks at, in camera pixels. */
    function detectionRegion() {
      const width = video.videoWidth, height = video.videoHeight;
      return {
        x: settings.detectLeft * width,
        y: settings.detectTop * height,
        width: Math.max(16, width * (1 - settings.detectLeft - settings.detectRight)),
        height: Math.max(16, height * (1 - settings.detectTop - settings.detectBottom)),
      };
    }

    // The detector shrinks whatever it is given to 128×128 pixels before looking, so a face
    // far from the camera becomes a few pixels and is missed. To see people across a room:
    //   - While nobody is locked, search the picture in overlapping square tiles, one tile
    //     per frame (plus the whole picture now and then, for faces close to the camera).
    //   - Once someone is locked, only look in a window around their face, which keeps
    //     them large in the detector's eyes and makes it ignore everyone else.

    /** Overlapping square tiles that together cover the detection region. */
    function searchTiles(region) {
      const side = Math.min(region.width, region.height) * 0.6;
      const step = side * 0.7;
      const columns = Math.max(1, Math.ceil((region.width - side) / step) + 1);
      const rows = Math.max(1, Math.ceil((region.height - side) / step) + 1);
      const tiles = [];
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          tiles.push({
            x: region.x + (columns > 1 ? (column * (region.width - side)) / (columns - 1) : (region.width - side) / 2),
            y: region.y + (rows > 1 ? (row * (region.height - side)) / (rows - 1) : (region.height - side) / 2),
            width: side,
            height: side,
          });
        }
      }
      return tiles;
    }

    /** A square window around the locked face, kept inside the detection region. */
    function trackingWindow(region, face) {
      const side = face.size * 3.5;
      if (side >= Math.min(region.width, region.height)) return region;   // face is close: look everywhere
      return {
        x: clamp(face.centerX - side / 2, region.x, region.x + region.width - side),
        y: clamp(face.centerY - side / 2, region.y, region.y + region.height - side),
        width: side,
        height: side,
      };
    }

    function regionToSearch() {
      const region = detectionRegion();
      if (lockedFace) return trackingWindow(region, lockedFace);
      const candidates = [region, ...searchTiles(region)];
      searchStep = (searchStep + 1) % candidates.length;
      return candidates[searchStep];
    }

    /**
     * Runs the detector on one part of the current frame. Returns faces in camera pixels:
     * { centerX, centerY, size, tilt, imageLeftEye, imageRightEye, score }, where tilt is the
     * eye-line angle in radians and the eyes are {x, y} points.
     */
    function detectFaces(region) {
      const shrink = Math.min(1, DETECTION_MAX_WIDTH / region.width);
      detectionCanvas.width = Math.round(region.width * shrink);
      detectionCanvas.height = Math.round(region.height * shrink);
      detectionContext.drawImage(video,
        region.x, region.y, region.width, region.height,
        0, 0, detectionCanvas.width, detectionCanvas.height);

      const result = detector.detect(detectionCanvas);

      return result.detections.map(detection => {
        const box = detection.boundingBox;
        // Keypoints are 0–1 across the detection canvas: [0] is the person's right eye
        // (left in the picture), [1] their left eye.
        const [rightEye, leftEye] = detection.keypoints;
        const eyeDx = (leftEye.x - rightEye.x) * region.width;
        const eyeDy = (leftEye.y - rightEye.y) * region.height;
        const toCamera = point => ({ x: region.x + point.x * region.width, y: region.y + point.y * region.height });
        return {
          centerX: region.x + (box.originX + box.width / 2) / shrink,
          centerY: region.y + (box.originY + box.height / 2) / shrink,
          size: box.height / shrink,
          tilt: Math.atan2(eyeDy, eyeDx),
          imageLeftEye: toCamera(rightEye),    // the eye on the left of the camera picture
          imageRightEye: toCamera(leftEye),
          score: detection.categories[0].score,
        };
      });
    }

    // ----- Choosing and keeping one person -----
    // The first face picked is the biggest (usually the nearest person). After that we stay
    // with whichever face is closest to where that person was, so the view doesn't jump
    // between people. If they are gone for longer than "Hold after losing", we let go.

    function updateLockedFace(faces, now) {
      if (lockedFace) {
        const maximumJump = lockedFace.size * 1.5;
        let closest = null, closestDistance = Infinity;
        for (const face of faces) {
          const distance = Math.hypot(face.centerX - lockedFace.centerX, face.centerY - lockedFace.centerY);
          if (distance < closestDistance) { closest = face; closestDistance = distance; }
        }
        if (closest && closestDistance < maximumJump) {
          lockedFace = closest;
          lockedFaceLastSeen = now;
          measureEyeSpacing(closest);
          return;
        }
        if (now - lockedFaceLastSeen < settings.lostSeconds * 1000) return;  // hold on a little longer
        lockedFace = null;
      }
      if (faces.length > 0) {
        lockedFace = faces.reduce((biggest, face) => (face.size > biggest.size ? face : biggest));
        lockedFaceLastSeen = now;
        lockedFaceSince = now;
        eyeSpacingRatio = null;   // new person: measure afresh
        measureEyeSpacing(lockedFace);
      }
    }

    // The detector's eye points wobble by a pixel or two, and the eyes are close together,
    // so zooming straight from the eye spacing would make the picture pulse. Instead we learn
    // each person's eye spacing as a share of their (steadier) face box, averaged over many
    // frames, and zoom from the face box times that share.
    function measureEyeSpacing(face) {
      const spacing = Math.hypot(face.imageRightEye.x - face.imageLeftEye.x, face.imageRightEye.y - face.imageLeftEye.y);
      const ratio = spacing / face.size;
      eyeSpacingRatio = eyeSpacingRatio === null ? ratio : eyeSpacingRatio * 0.92 + ratio * 0.08;
    }

    // ----- Virtual camera -----
    // Each frame we work out where the view *should* be, then move part of the way there.
    // The "speed" settings are time constants: after that many seconds the view has
    // covered about two-thirds of the distance.

    /** Zoom at which the camera picture just covers the whole output. */
    function coverZoom(outputWidth, outputHeight) {
      return Math.max(outputWidth / video.videoWidth, outputHeight / video.videoHeight);
    }

    /** Where the view should be now: the whole room when nobody is locked, else framed on them. */
    function targetView(outputWidth, outputHeight) {
      const minimumZoom = coverZoom(outputWidth, outputHeight);
      if (!lockedFace) {
        return {
          centerX: video.videoWidth / 2,
          centerY: video.videoHeight / 2,
          anchorX: 0.5,
          anchorY: 0.5,
          zoom: minimumZoom,
          tilt: 0,
          presence: settings.idleMode === "black" ? 0 : 1,
        };
      }
      if (settings.framingMode === "eyes") return eyeTargetView(outputWidth, outputHeight, minimumZoom);

      const wantedZoom = (settings.faceSize * outputHeight) / lockedFace.size;
      const maximumTilt = (settings.maxTilt * Math.PI) / 180;
      return {
        centerX: lockedFace.centerX,
        centerY: lockedFace.centerY,
        anchorX: 0.5 + settings.offsetX,
        anchorY: 0.5 + settings.offsetY,
        zoom: limitZoom(wantedZoom, minimumZoom),
        tilt: settings.rotate ? clamp(lockedFace.tilt, -maximumTilt, maximumTilt) : 0,
        presence: 1,
      };
    }

    /**
     * Eye-target framing: the zoom, turn and position that carry the visitor's two eyes
     * onto the two target points. Two points fix all three exactly:
     *   - zoom  = target spacing ÷ eye spacing
     *   - turn  = angle of the target line − angle of the eye line
     *   - the midpoint between the eyes lands on the midpoint between the targets.
     */
    function eyeTargetView(outputWidth, outputHeight, minimumZoom) {
      const mirrorSign = settings.mirror ? -1 : 1;
      // Mirroring swaps sides: the eye on the camera's right ends up on the picture's left.
      const [sourceLeft, sourceRight] = mirrorSign < 0
        ? [lockedFace.imageRightEye, lockedFace.imageLeftEye]
        : [lockedFace.imageLeftEye, lockedFace.imageRightEye];
      const targetLeft = { x: settings.eyeTargetLeftX * outputWidth, y: settings.eyeTargetLeftY * outputHeight };
      const targetRight = { x: settings.eyeTargetRightX * outputWidth, y: settings.eyeTargetRightY * outputHeight };

      const eyeLine = { x: mirrorSign * (sourceRight.x - sourceLeft.x), y: sourceRight.y - sourceLeft.y };
      const targetLine = { x: targetRight.x - targetLeft.x, y: targetRight.y - targetLeft.y };
      const eyeSpacing = (eyeSpacingRatio ?? Math.hypot(eyeLine.x, eyeLine.y) / lockedFace.size) * lockedFace.size;
      const wantedZoom = Math.hypot(targetLine.x, targetLine.y) / Math.max(1, eyeSpacing);

      let turn = Math.atan2(targetLine.y, targetLine.x) - Math.atan2(eyeLine.y, eyeLine.x);
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));   // keep it between −180° and 180°
      const maximumTilt = (settings.maxTilt * Math.PI) / 180;
      // draw() turns by −mirrorSign × tilt, so this tilt produces the turn above.
      const tilt = settings.rotate ? clamp(-mirrorSign * turn, -maximumTilt, maximumTilt) : 0;

      return {
        centerX: (lockedFace.imageLeftEye.x + lockedFace.imageRightEye.x) / 2,
        centerY: (lockedFace.imageLeftEye.y + lockedFace.imageRightEye.y) / 2,
        anchorX: (settings.eyeTargetLeftX + settings.eyeTargetRightX) / 2,
        anchorY: (settings.eyeTargetLeftY + settings.eyeTargetRightY) / 2,
        zoom: limitZoom(wantedZoom, minimumZoom),
        tilt,
        presence: 1,
      };
    }

    /** Keeps zoom between "just fills the picture" and "Maximum zoom", noting when it hits the top. */
    function limitZoom(wantedZoom, minimumZoom) {
      const maximumZoom = minimumZoom * settings.scaleMax;
      zoomLimited = wantedZoom > maximumZoom;
      return clamp(wantedZoom, minimumZoom, maximumZoom);
    }

    function moveView(target, secondsElapsed) {
      if (!view.initialised) Object.assign(view, target, { presence: 0, initialised: true });
      const positionStep = easingStep(secondsElapsed, settings.positionResponse);
      const zoomStep = easingStep(secondsElapsed, settings.zoomResponse);
      const tiltStep = easingStep(secondsElapsed, settings.rotationResponse);
      const fadeStep = easingStep(secondsElapsed, settings.fadeSeconds / 3);

      view.centerX += (target.centerX - view.centerX) * positionStep;
      view.centerY += (target.centerY - view.centerY) * positionStep;
      view.anchorX += (target.anchorX - view.anchorX) * positionStep;
      view.anchorY += (target.anchorY - view.anchorY) * positionStep;
      // Zoom eases in proportion (2× → 4× feels the same as 1× → 2×).
      view.zoom = Math.exp(Math.log(view.zoom) + (Math.log(target.zoom) - Math.log(view.zoom)) * zoomStep);
      view.tilt += (target.tilt - view.tilt) * tiltStep;
      view.presence += (target.presence - view.presence) * fadeStep;
    }

    // ----- What each page calls -----

    return {
      /** Loads the face detector. Rejects if it can't (the page decides when to retry). */
      async loadDetector() {
        detector = await loadDetector(settings.minConfidence);
        detector.setOptions({ minDetectionConfidence: settings.minConfidence });
      },

      setMinimumConfidence(value) {
        if (detector) detector.setOptions({ minDetectionConfidence: value });
      },

      get detectorReady() { return Boolean(detector); },
      get videoReady() { return videoIsReady(); },

      /**
       * Call once per animation frame with the size of the upright output picture.
       * Runs the detector when the camera has a new frame, then eases the view.
       */
      update(now, outputWidth, outputHeight) {
        const secondsElapsed = Math.min(0.25, (now - lastUpdateTime) / 1000);
        lastUpdateTime = now;
        if (!videoIsReady()) return;
        if (detector && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          lastSearchRegion = regionToSearch();
          lastFaces = detectFaces(lastSearchRegion);
          updateLockedFace(lastFaces, now);
        }
        moveView(targetView(outputWidth, outputHeight), secondsElapsed);
      },

      /**
       * Draws the framed, levelled camera picture into an upright output area.
       * `patches` (optional) are small pictures laid over the camera image at camera-pixel
       * positions { canvas, x, y, width, height }, e.g. the warped mouth for a smile.
       * They go through exactly the same zoom, turn and mirroring as the camera image.
       */
      draw(context, outputWidth, outputHeight, patches = []) {
        if (!videoIsReady() || !view.initialised) return;
        const mirrorSign = settings.mirror ? -1 : 1;
        context.save();
        context.translate(outputWidth * view.anchorX, outputHeight * view.anchorY);
        // Turning by the eye-line angle levels the eyes. Mirroring flips the angle's direction.
        context.rotate(-mirrorSign * view.tilt);
        context.scale(mirrorSign * view.zoom, view.zoom);
        context.filter =
          `brightness(${settings.brightness * view.presence}) contrast(${settings.contrast}) saturate(${settings.saturation})`;
        context.drawImage(video, -view.centerX, -view.centerY);
        for (const patch of patches) {
          context.drawImage(patch.canvas, patch.x - view.centerX, patch.y - view.centerY, patch.width, patch.height);
        }
        context.filter = "none";
        context.restore();
      },

      /**
       * Draws the whole camera picture with the detection area (orange dashes), where the
       * detector looked this frame (blue) and the faces it found (green = locked).
       */
      drawPreview(canvas) {
        if (!videoIsReady()) return;
        const context = canvas.getContext("2d");
        const scale = canvas.width / video.videoWidth;
        const height = Math.round(video.videoHeight * scale);
        if (canvas.height !== height) canvas.height = height;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        const outline = (box, colour, dash) => {
          context.strokeStyle = colour;
          context.setLineDash(dash);
          context.strokeRect(box.x * scale, box.y * scale, box.width * scale, box.height * scale);
          context.setLineDash([]);
        };
        outline(detectionRegion(), "rgba(242, 180, 90, 0.9)", [4, 4]);
        if (lastSearchRegion) outline(lastSearchRegion, "rgba(90, 160, 255, 0.8)", []);

        for (const face of lastFaces) {
          const isLocked = face === lockedFace;
          context.strokeStyle = isLocked ? "#4fd1a5" : "rgba(255, 255, 255, 0.6)";
          context.lineWidth = isLocked ? 3 : 1.5;
          const half = (face.size / 2) * scale;
          context.strokeRect(face.centerX * scale - half, face.centerY * scale - half, half * 2, half * 2);
        }
        context.lineWidth = 1;
      },

      /**
       * The framing right now, as the values the "Face size" and "Face position X / Y"
       * sliders would need to produce it: face height as a share of the output height, and
       * where the face's centre sits (0 = centre, ±0.5 = edge). Null when nobody is locked.
       * Used to show what eye-target framing is doing on those (greyed-out) sliders.
       */
      framingAsSliderValues(outputWidth, outputHeight) {
        if (!lockedFace || !view.initialised) return null;
        const mirrorSign = settings.mirror ? -1 : 1;
        // Where the face's centre lands, following the same steps as draw().
        const fromViewX = mirrorSign * (lockedFace.centerX - view.centerX) * view.zoom;
        const fromViewY = (lockedFace.centerY - view.centerY) * view.zoom;
        const turn = -mirrorSign * view.tilt;
        const outputX = outputWidth * view.anchorX + fromViewX * Math.cos(turn) - fromViewY * Math.sin(turn);
        const outputY = outputHeight * view.anchorY + fromViewX * Math.sin(turn) + fromViewY * Math.cos(turn);
        return {
          faceSize: (lockedFace.size * view.zoom) / outputHeight,
          offsetX: outputX / outputWidth - 0.5,
          offsetY: outputY / outputHeight - 0.5,
        };
      },

      /** One line of text describing what the tracker is doing. */
      describe(outputWidth, outputHeight) {
        if (!videoIsReady()) return "no camera";
        const zoom = view.zoom / coverZoom(outputWidth, outputHeight);
        const limited = lockedFace && zoomLimited ? " (at maximum zoom: face too far away to fill the targets)" : "";
        return `faces seen: ${lastFaces.length} · ${lockedFace ? "locked on (green)" : "nobody locked"} · zoom ${zoom.toFixed(2)}×${limited}`;
      },

      get lockedFace() { return lockedFace; },

      /** Seconds the current person has been locked on (0 when nobody is). */
      get secondsLocked() { return lockedFace ? (performance.now() - lockedFaceSince) / 1000 : 0; },

      /** True while the locked face is actually being seen (not just held after losing it). */
      get faceVisible() { return Boolean(lockedFace) && performance.now() - lockedFaceLastSeen < 300; },
    };
  }

  // Which settings each framing mode uses. The others are greyed out in the panels; in
  // eye-target mode the face sliders show live what the framing is doing instead.
  const FACE_FRAMING_KEYS = ["faceSize", "offsetX", "offsetY"];
  const EYE_FRAMING_KEYS = ["eyeTargetLeftX", "eyeTargetLeftY", "eyeTargetRightX", "eyeTargetRightY"];

  /** The settings that don't apply in the current framing mode. */
  function unusedFramingKeys(settings) {
    return settings.framingMode === "eyes" ? FACE_FRAMING_KEYS : EYE_FRAMING_KEYS;
  }

  window.RecognitionEngine = {
    SETTING_DEFINITIONS,
    SETTING_EXPLANATIONS,
    SETTINGS_STORAGE_KEY,
    defaultSettings,
    loadSettings,
    saveSettings,
    cameraConstraints,
    loadVision,
    unusedFramingKeys,
    galleryLinkFragment,
    settingsFromGalleryFragment,
    sculpturePositions,
    sculptureOutline,
    createTracker,
  };
})();
