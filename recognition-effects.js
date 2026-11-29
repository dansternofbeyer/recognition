/*
  recognition-effects.js — playful "is this really live?" effects for Recognition. PROTOTYPE.

  Two effects, both made from the visitor's own live face so the trick doesn't show:

    1. Wink and smile. Every so often the projected face winks, smiles, or both, while
       the real visitor doesn't. MediaPipe's Face Landmarker finds 478 points on the face
       (eyelids, brows, mouth corners…). For a moment, small regions of the live camera
       picture are bent: the mouth corners pulled up and out, or the upper eyelid pulled
       down over the eye. The bent regions are handed to the tracker as "patches" and laid
       over the framed face with the same zoom, turn and mirroring.

    2. Lingering face. When the visitor leaves, the last picture of their face stays on the
       sculpture for a few seconds before fading away.

  How the bending works ("liquify"): a region is covered with a fine grid of triangles.
  Each grid corner is pushed by nearby "push points" (e.g. a mouth corner moving up), with
  the push fading smoothly with distance and dropping to zero at the region's edge, so the
  bent region joins the untouched picture without a seam. Each triangle of the picture is
  then redrawn into its pushed position.

  Timing: an effect only plays when someone has been watching for a few seconds, is
  holding fairly still, and isn't already smiling or blinking, so the projection does
  something they didn't.

  Only layout.html loads this file for now. It creates one global: window.RecognitionEffects.

  Copyright (C) 2026 Dan Sternof Beyer / New American Public Art
  SPDX-License-Identifier: GPL-3.0-or-later
  Free software under the GNU General Public License, version 3 or later: you may use,
  change and share it, as long as what you share stays under the same license. See LICENSE.
*/
(function () {
  "use strict";

  const FACE_LANDMARKER_MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

  // ===== Settings =====
  // Stored with the show's other settings (recognition-engine.js), so they are saved and
  // travel in Gallery Mode links. index.html doesn't use them yet.

  const SETTING_DEFINITIONS = [
    { key: "effectsEnabled", label: "Wink and smile", type: "checkbox", defaultValue: false,
      help: "Now and then the projected face winks or smiles while the visitor doesn't." },
    { key: "effectWink", label: "Winks", type: "checkbox", defaultValue: true },
    { key: "effectSmile", label: "Smiles", type: "checkbox", defaultValue: true },
    { key: "effectEverySeconds", label: "About every (s)", type: "range", min: 5, max: 180, step: 5, defaultValue: 40,
      help: "Average time between effects for one visitor (it varies at random so it can't be predicted)." },
    { key: "effectStrength", label: "Strength", type: "range", min: 0.2, max: 2, step: 0.05, defaultValue: 1,
      help: "How far the face is bent. Subtle is spookier." },
    { key: "lingerEnabled", label: "Lingering face", type: "checkbox", defaultValue: true,
      help: "When a visitor leaves, their face stays on the sculpture for a moment." },
    { key: "lingerSeconds", label: "Linger for (s)", type: "range", min: 0.5, max: 10, step: 0.5, defaultValue: 3 },
  ];

  /** Adds any missing effect settings (with their defaults) to a settings object. */
  function addDefaults(settings) {
    for (const definition of SETTING_DEFINITIONS) {
      if (!(definition.key in settings)) settings[definition.key] = definition.defaultValue;
    }
  }

  // ===== Face landmark numbers =====
  // MediaPipe's face mesh numbers its 478 points. "Right" and "left" are the person's own:
  // their right eye is on the left of an unmirrored camera picture.

  const RIGHT_EYE = {
    upperLid: [246, 161, 160, 159, 158, 157, 173],
    lowerLid: [33, 7, 163, 144, 145, 153, 154, 155, 133],
    brow: [70, 63, 105, 66, 107],
    cheek: 50,
    mouthCorner: 61,
  };
  const LEFT_EYE = {
    upperLid: [466, 388, 387, 386, 385, 384, 398],
    lowerLid: [263, 249, 390, 373, 374, 380, 381, 382, 362],
    brow: [300, 293, 334, 296, 336],
    cheek: 280,
    mouthCorner: 291,
  };
  const MOUTH = { rightCorner: 61, leftCorner: 291, upperLip: 0, lowerLip: 17, outline: [61, 291, 0, 17, 37, 267, 84, 314, 40, 270] };
  const FOREHEAD = 10, CHIN = 152;

  // How each effect fades in, holds and fades out (seconds).
  const ENVELOPES = {
    wink: { attack: 0.09, hold: 0.2, release: 0.16 },
    smile: { attack: 0.5, hold: 1.4, release: 0.8 },
  };

  // ===== Small vector helpers =====

  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const scale = (a, factor) => ({ x: a.x * factor, y: a.y * factor });
  const length = a => Math.hypot(a.x, a.y);
  const normalise = a => scale(a, 1 / (length(a) || 1));
  const average = points => scale(points.reduce(add, { x: 0, y: 0 }), 1 / points.length);
  const smoothstep = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

  /** 0 → 1 → 0 over an effect's life, with eased edges. */
  function envelopeAmount(envelope, secondsSinceStart) {
    const { attack, hold, release } = envelope;
    if (secondsSinceStart < 0) return 0;
    if (secondsSinceStart < attack) return smoothstep(secondsSinceStart / attack);
    if (secondsSinceStart < attack + hold) return 1;
    return 1 - smoothstep((secondsSinceStart - attack - hold) / release);
  }

  function envelopeLength(envelope) {
    return envelope.attack + envelope.hold + envelope.release;
  }

  // ===== Bending a picture region ("liquify") =====

  /**
   * The affine transform that carries triangle (s0, s1, s2) onto (d0, d1, d2), in the
   * order canvas setTransform(a, b, c, d, e, f) expects.
   */
  function triangleTransform(s0, s1, s2, d0, d1, d2) {
    const denominator = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y);
    const solve = (v0, v1, v2) => [
      (v0 * (s1.y - s2.y) + v1 * (s2.y - s0.y) + v2 * (s0.y - s1.y)) / denominator,
      (v0 * (s2.x - s1.x) + v1 * (s0.x - s2.x) + v2 * (s1.x - s0.x)) / denominator,
      (v0 * (s1.x * s2.y - s2.x * s1.y) + v1 * (s2.x * s0.y - s0.x * s2.y) + v2 * (s0.x * s1.y - s1.x * s0.y)) / denominator,
    ];
    const [a, c, e] = solve(d0.x, d1.x, d2.x);
    const [b, d, f] = solve(d0.y, d1.y, d2.y);
    return [a, b, c, d, e, f];
  }

  /** Redraws one triangle of `source` into its new position on `context`. */
  function drawWarpedTriangle(context, source, s0, s1, s2, d0, d1, d2) {
    // Grow the clip triangle by half a pixel so neighbouring triangles overlap (no hairline gaps).
    const centre = average([d0, d1, d2]);
    const grow = point => add(point, scale(normalise(subtract(point, centre)), 0.6));
    const [g0, g1, g2] = [grow(d0), grow(d1), grow(d2)];
    context.save();
    context.beginPath();
    context.moveTo(g0.x, g0.y);
    context.lineTo(g1.x, g1.y);
    context.lineTo(g2.x, g2.y);
    context.closePath();
    context.clip();
    context.setTransform(...triangleTransform(s0, s1, s2, d0, d1, d2));
    context.drawImage(source, 0, 0);
    context.restore();
  }

  /**
   * How far a set of push points moves a point at `position`: each push fades with
   * distance (a soft bell curve of the given radius).
   */
  function pushAt(position, pushes) {
    let x = 0, y = 0;
    for (const push of pushes) {
      const distanceSquared = (position.x - push.x) ** 2 + (position.y - push.y) ** 2;
      const weight = Math.exp(-distanceSquared / (2 * push.radius * push.radius));
      x += push.dx * weight;
      y += push.dy * weight;
    }
    return { x, y };
  }

  /**
   * Bends one rectangle of the camera picture (camera pixels) and returns it as a patch.
   *   moveAt(point) → {x, y}: how far a camera-pixel point moves
   *   cells:         grid cells across and down (finer grids follow tighter bends)
   * The rectangle is copied at full resolution, so outside the bent area the patch is
   * pixel-for-pixel the camera picture and its edges don't show.
   */
  function bendRegion(video, region, moveAt, cells, afterBending) {
    // Whole pixels, kept inside the camera picture.
    const left = Math.max(0, Math.floor(region.x)), top = Math.max(0, Math.floor(region.y));
    const width = Math.min(video.videoWidth, Math.ceil(region.x + region.width)) - left;
    const height = Math.min(video.videoHeight, Math.ceil(region.y + region.height)) - top;
    const source = document.createElement("canvas");
    source.width = width;
    source.height = height;
    source.getContext("2d").drawImage(video, left, top, width, height, 0, 0, width, height);

    const patch = document.createElement("canvas");
    patch.width = width;
    patch.height = height;
    const context = patch.getContext("2d");
    context.drawImage(source, 0, 0);

    // Movement tapers to nothing near the region's edge, so the patch joins seamlessly.
    const { columns, rows } = cells;
    const edgeMargin = Math.min(width, height) * 0.18;
    const corners = [];
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const original = { x: (column / columns) * width, y: (row / rows) * height };
        const toEdge = Math.min(original.x, original.y, width - original.x, height - original.y);
        const push = moveAt({ x: original.x + left, y: original.y + top });
        const taper = smoothstep(toEdge / edgeMargin);
        corners.push({ original, moved: add(original, scale(push, taper)), moves: length(push) * taper > 0.05 });
      }
    }

    // Draw bottom rows first, so pulled-down eyelid skin ends up on top of the eye.
    const corner = (row, column) => corners[row * (columns + 1) + column];
    for (let row = rows - 1; row >= 0; row--) {
      for (let column = 0; column < columns; column++) {
        const a = corner(row, column), b = corner(row, column + 1);
        const c = corner(row + 1, column), d = corner(row + 1, column + 1);
        if (!(a.moves || b.moves || c.moves || d.moves)) continue;   // untouched cell: already right
        drawWarpedTriangle(context, source, a.original, b.original, d.original, a.moved, b.moved, d.moved);
        drawWarpedTriangle(context, source, a.original, d.original, c.original, a.moved, d.moved, c.moved);
      }
    }
    if (afterBending) afterBending(context, left, top);
    return { canvas: patch, x: left, y: top, width, height };
  }

  /** A rectangle around some points, grown by `margin` pixels on every side. */
  function regionAround(points, margin) {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const left = Math.min(...xs) - margin, top = Math.min(...ys) - margin;
    return { x: left, y: top, width: Math.max(...xs) + margin - left, height: Math.max(...ys) + margin - top };
  }

  // ===== The effects =====

  /**
   * Creates the wink-and-smile effects for one webcam video.
   *   video, settings, tracker: the same ones the page gives recognition-engine.js
   */
  function create(video, settings, tracker) {
    addDefaults(settings);

    const cropCanvas = document.createElement("canvas");   // the face, cut out for the landmarker
    const cropContext = cropCanvas.getContext("2d");
    const CROP_SIZE = 320;

    let landmarker = null;
    let landmarkerLoading = false;
    let landmarks = null;          // smoothed face points in camera pixels, or null
    let landmarksAt = 0;
    let expressions = {};          // the visitor's own expression scores (0–1) from MediaPipe
    let movement = 1;              // averaged head movement, in face-sizes per second
    let lastFaceCentre = null;
    let lastFaceCentreAt = 0;
    let lastVideoTime = -1;

    let activeEffects = [];        // { kind: "wink"|"smile", side: RIGHT_EYE|LEFT_EYE|null, startedAt, strength }
    let nextEffectAt = null;
    let waitingReason = "";
    let patches = [];
    let heldForTuning = false;     // true: effects stay at full strength until released

    // ----- Loading the face mesh -----

    async function loadLandmarker() {
      if (landmarker || landmarkerLoading) return;
      landmarkerLoading = true;
      try {
        const { vision, fileset } = await RecognitionEngine.loadVision();
        for (const delegate of ["GPU", "CPU"]) {
          try {
            landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: FACE_LANDMARKER_MODEL_URL, delegate },
              runningMode: "IMAGE",
              numFaces: 1,
              outputFaceBlendshapes: true,
            });
            break;
          } catch (error) {
            if (delegate === "CPU") throw error;
          }
        }
      } catch (error) {
        console.error("Face mesh could not load:", error);
      } finally {
        landmarkerLoading = false;
      }
    }

    // ----- Finding the face's points -----

    /** Runs the face mesh on a square around the locked face; updates `landmarks`. */
    function findLandmarks(face) {
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;

      const side = Math.min(face.size * 2.2, video.videoWidth, video.videoHeight);
      const cropLeft = Math.max(0, Math.min(video.videoWidth - side, face.centerX - side / 2));
      const cropTop = Math.max(0, Math.min(video.videoHeight - side, face.centerY - side / 2));
      cropCanvas.width = cropCanvas.height = CROP_SIZE;
      cropContext.drawImage(video, cropLeft, cropTop, side, side, 0, 0, CROP_SIZE, CROP_SIZE);

      const result = landmarker.detect(cropCanvas);
      const points = result.faceLandmarks[0];
      if (!points) return;
      const fresh = points.map(point => ({ x: cropLeft + point.x * side, y: cropTop + point.y * side }));

      // Someone new (or a big jump) starts fresh; otherwise smooth the points a little so
      // the bends don't shimmer.
      if (!landmarks || !sameArea(face)) {
        landmarks = fresh;
      } else {
        landmarks = landmarks.map((old, i) => add(scale(old, 0.4), scale(fresh[i], 0.6)));
      }
      landmarksAt = performance.now();

      expressions = {};
      for (const category of result.faceBlendshapes[0]?.categories || []) expressions[category.categoryName] = category.score;

      // How fast the head is moving (per second, so it doesn't depend on the frame rate).
      const centre = landmarks[1];   // nose tip
      const now = performance.now();
      if (lastFaceCentre && now > lastFaceCentreAt) {
        const speed = length(subtract(centre, lastFaceCentre)) / face.size / ((now - lastFaceCentreAt) / 1000);
        movement = movement * 0.85 + speed * 0.15;
      }
      lastFaceCentre = centre;
      lastFaceCentreAt = now;
    }

    /** True if the locked face is close to where the landmarks were (same person, moved a little). */
    function sameArea(face) {
      return landmarks && length(subtract(landmarks[1], { x: face.centerX, y: face.centerY })) < face.size;
    }

    // ----- Deciding when to play -----

    function randomInterval() {
      return settings.effectEverySeconds * (0.5 + Math.random()) * 1000;
    }

    /** Why an effect can't play right now, or "" if it can. */
    function reasonToWait() {
      if (tracker.secondsLocked < 3) return "waiting for the visitor to settle";
      if (!landmarks || performance.now() - landmarksAt > 250) return "face mesh not ready";
      if (movement > 0.4) return "visitor is moving";   // more than 0.4 face-sizes per second
      const smiling = Math.max(expressions.mouthSmileLeft || 0, expressions.mouthSmileRight || 0);
      const blinking = Math.max(expressions.eyeBlinkLeft || 0, expressions.eyeBlinkRight || 0);
      if (smiling > 0.35) return "visitor is already smiling";
      if (blinking > 0.5) return "visitor is blinking";
      return "";
    }

    function chooseEffect() {
      const choices = [];
      if (settings.effectWink) choices.push("wink");
      if (settings.effectSmile) choices.push("smile");
      if (settings.effectWink && settings.effectSmile) choices.push("wink and smile");
      return choices[Math.floor(Math.random() * choices.length)];
    }

    /** Starts an effect: "wink", "smile" or "wink and smile". */
    function start(kind) {
      const now = performance.now();
      const side = Math.random() < 0.5 ? RIGHT_EYE : LEFT_EYE;
      const strength = settings.effectStrength;
      if (kind === "wink") activeEffects.push({ kind: "wink", side, startedAt: now, strength });
      if (kind === "smile") activeEffects.push({ kind: "smile", side: null, startedAt: now, strength });
      if (kind === "wink and smile") {
        // A knowing smile, with the wink landing while the smile is up.
        activeEffects.push({ kind: "smile", side: null, startedAt: now, strength: strength * 0.8 });
        activeEffects.push({ kind: "wink", side, startedAt: now + 450, strength });
      }
    }

    function scheduleAndStart(now) {
      if (!tracker.lockedFace) { nextEffectAt = null; waitingReason = ""; return; }
      if (nextEffectAt === null) nextEffectAt = now + randomInterval();
      if (now < nextEffectAt || activeEffects.length > 0) return;
      waitingReason = reasonToWait();
      if (waitingReason) { nextEffectAt = now + 1000; return; }   // try again in a second
      start(chooseEffect());
      nextEffectAt = now + randomInterval();
    }

    // ----- Turning effects into bent picture regions -----

    /** The face's "up" and "across" directions in the camera picture (it may be tilted). */
    function faceDirections() {
      const up = normalise(subtract(landmarks[FOREHEAD], landmarks[CHIN]));
      return { up, across: { x: -up.y, y: up.x } };
    }

    /** The smile: mouth corners up and out, cheeks and lower lip lifting a little. */
    function smileMovement(amount) {
      const { up } = faceDirections();
      const rightCorner = landmarks[MOUTH.rightCorner], leftCorner = landmarks[MOUTH.leftCorner];
      const mouthWidth = length(subtract(leftCorner, rightCorner));
      const outward = normalise(subtract(leftCorner, rightCorner));   // from the right corner to the left
      const lift = mouthWidth * 0.11 * amount, widen = mouthWidth * 0.05 * amount;
      const radius = mouthWidth * 0.3;
      const pushes = [
        { ...rightCorner, ...vector(add(scale(up, lift), scale(outward, -widen))), radius },
        { ...leftCorner, ...vector(add(scale(up, lift), scale(outward, widen))), radius },
        // Cheeks rise a little in a real smile.
        { ...landmarks[RIGHT_EYE.cheek], ...vector(scale(up, lift * 0.35)), radius: mouthWidth * 0.4 },
        { ...landmarks[LEFT_EYE.cheek], ...vector(scale(up, lift * 0.35)), radius: mouthWidth * 0.4 },
        // The lower lip's middle lifts slightly, curving the mouth.
        { ...landmarks[MOUTH.lowerLip], ...vector(scale(up, lift * 0.25)), radius: mouthWidth * 0.25 },
      ];
      const area = regionAround(MOUTH.outline.map(i => landmarks[i]).concat([landmarks[RIGHT_EYE.cheek], landmarks[LEFT_EYE.cheek]]), mouthWidth * 0.45);
      return { moveAt: point => pushAt(point, pushes), area };
    }

    /**
     * The wink for one eye. In the face's own frame (across, up), the upper and lower lid
     * are curves. Everything between them is squashed down onto the lower lid, so the
     * upper lid lands exactly on it and the eye closes. Above the upper lid, the skin comes
     * down with it, fading out by the brow. Below the lower lid nothing moves, except the
     * cheek rising a little as it does in a real wink.
     */
    function winkMovement(eye, amount) {
      const { up, across } = faceDirections();
      const toFace = point => ({ across: point.x * across.x + point.y * across.y, up: point.x * up.x + point.y * up.y });
      const upperLid = eye.upperLid.map(i => toFace(landmarks[i])).sort((a, b) => a.across - b.across);
      const lowerLid = eye.lowerLid.map(i => toFace(landmarks[i])).sort((a, b) => a.across - b.across);
      const corners = [lowerLid[0], lowerLid[lowerLid.length - 1]];
      const eyeWidth = corners[1].across - corners[0].across;
      const browHeight = average(eye.brow.map(i => toFace(landmarks[i])).map(p => ({ x: p.across, y: p.up }))).y;

      /** Height of a lid curve at a given across-position (straight lines between its points). */
      function heightAt(curve, position) {
        if (position <= curve[0].across) return curve[0].up;
        for (let i = 1; i < curve.length; i++) {
          if (position <= curve[i].across) {
            const t = (position - curve[i - 1].across) / ((curve[i].across - curve[i - 1].across) || 1);
            return curve[i - 1].up + t * (curve[i].up - curve[i - 1].up);
          }
        }
        return curve[curve.length - 1].up;
      }

      const cheek = landmarks[eye.cheek];
      const cheekLift = { ...cheek, ...vector(scale(up, eyeWidth * 0.06 * amount)), radius: eyeWidth * 0.4 };

      /** How far a camera-pixel point moves for this wink. */
      function moveAt(point) {
        const face = toFace(point);
        // Fade out beyond the eye's corners.
        const outside = Math.max(corners[0].across - face.across, face.across - corners[1].across, 0);
        const acrossWeight = 1 - smoothstep(outside / (eyeWidth * 0.3));
        if (acrossWeight <= 0) return pushAt(point, [cheekLift]);
        const upper = heightAt(upperLid, face.across);
        const lower = Math.min(heightAt(lowerLid, face.across), upper);
        const opening = upper - lower;
        let share;   // how much of the full lid travel this point gets
        if (face.up >= upper) share = 1 - smoothstep((face.up - upper) / Math.max(1, browHeight - upper));
        else if (face.up >= lower) share = (face.up - lower) / Math.max(0.001, opening);
        else share = 0;
        // A little extra travel so the lids overlap rather than leaving a bright slit.
        const travel = (opening + eyeWidth * 0.02) * share * acrossWeight * amount;
        return add(scale(up, -travel), pushAt(point, [cheekLift]));
      }

      const area = regionAround(
        eye.upperLid.concat(eye.lowerLid, eye.brow, [eye.cheek]).map(i => landmarks[i]), eyeWidth * 0.3);
      return { moveAt, area, eye, eyeWidth };
    }

    function vector(point) {
      return { dx: point.x, dy: point.y };
    }

    /** A soft dark lash line where the closed lids meet, so the wink reads as a closed eye. */
    function drawLashLine(context, left, top, wink, moveAt, amount) {
      if (amount < 0.4) return;
      // Where the upper lid ends up: each upper-lid point plus its movement.
      const line = wink.eye.upperLid.map(i => landmarks[i]).map(point =>
        subtract(add(point, moveAt(point)), { x: left, y: top }));
      context.save();
      context.strokeStyle = `rgba(25, 18, 16, ${0.5 * smoothstep((amount - 0.4) / 0.6)})`;
      context.lineWidth = wink.eyeWidth * 0.045;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.filter = `blur(${Math.max(0.5, wink.eyeWidth * 0.015)}px)`;
      context.beginPath();
      line.forEach((point, i) => (i === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y)));
      context.stroke();
      context.restore();
    }

    /** Builds this frame's bent regions from the effects that are playing. */
    function buildPatches(now) {
      patches = [];
      const ageOf = effect => (now - effect.startedAt) / 1000;
      if (!heldForTuning) activeEffects = activeEffects.filter(effect => ageOf(effect) < envelopeLength(ENVELOPES[effect.kind]));
      if (!landmarks || activeEffects.length === 0) return;

      const pieces = [];
      for (const effect of activeEffects) {
        // Held for tuning: stay at full strength once faded in.
        const envelope = ENVELOPES[effect.kind];
        const shape = heldForTuning && ageOf(effect) >= envelope.attack ? 1 : envelopeAmount(envelope, ageOf(effect));
        const amount = shape * effect.strength;
        if (amount <= 0.001) continue;
        if (effect.kind === "smile") pieces.push({ ...smileMovement(amount), amount, cells: { columns: 16, rows: 16 } });
        if (effect.kind === "wink") pieces.push({ ...winkMovement(effect.side, amount), amount, isWink: true, cells: { columns: 20, rows: 44 } });
      }
      // Every region feels every movement, so a smile and a wink that overlap blend together.
      const moveAt = point => pieces.reduce((total, piece) => add(total, piece.moveAt(point)), { x: 0, y: 0 });
      for (const piece of pieces) {
        patches.push(bendRegion(video, piece.area, moveAt, piece.cells, piece.isWink
          ? (context, left, top) => drawLashLine(context, left, top, piece, moveAt, piece.amount)
          : null));
      }
    }

    // ----- What the page calls -----

    return {
      /** Call once per frame, after tracker.update(). */
      update(now) {
        const face = tracker.lockedFace;
        if (!face) { landmarks = null; lastFaceCentre = null; }
        // Nothing to do when switched off, still loading, or the face isn't actually in view.
        if (!settings.effectsEnabled || !face || !tracker.faceVisible) {
          activeEffects = [];
          patches = [];
          if (!settings.effectsEnabled || !face) nextEffectAt = null;
          return;
        }
        if (!landmarker) { loadLandmarker(); patches = []; return; }
        findLandmarks(face);
        scheduleAndStart(now);
        buildPatches(now);
      },

      /** The bent regions to pass to tracker.draw() this frame. */
      get patches() { return patches; },

      /** Plays an effect now (for trying it out), if a face is locked and its points are known. */
      playNow(kind) {
        if (!settings.effectsEnabled) return "Switch on Wink and smile first.";
        if (!landmarks) return "Needs a locked face first.";
        start(kind);
        nextEffectAt = performance.now() + randomInterval();
        return "";
      },

      /** Keeps triggered effects at full strength (true) so they can be studied, or lets them finish (false). */
      holdForTuning(hold) {
        heldForTuning = hold;
        if (!hold) activeEffects = [];
      },

      /** One line describing what the effects are doing. */
      describe() {
        if (!settings.effectsEnabled) return "Effects off.";
        if (!landmarker) return landmarkerLoading ? "Loading face mesh…" : "Face mesh not loaded (internet?).";
        if (activeEffects.length > 0) {
          const playing = [...new Set(activeEffects.map(effect => effect.kind))].join(" + ");
          return heldForTuning ? `Holding: ${playing} (untick Hold to release)` : `Playing: ${playing}`;
        }
        if (!tracker.lockedFace) return "Waiting for a visitor.";
        if (waitingReason) return `Holding off: ${waitingReason}.`;
        const seconds = nextEffectAt ? Math.max(0, (nextEffectAt - performance.now()) / 1000) : 0;
        return `Next effect in about ${seconds.toFixed(0)} s.`;
      },
    };
  }

  // ===== Lingering face =====

  /**
   * Keeps a copy of the last picture with the visitor's face in it. When they leave, that
   * picture stays on top for "Linger for" seconds, then fades out over 1.5 seconds.
   */
  function createLinger(settings) {
    addDefaults(settings);
    const FADE_SECONDS = 1.5;
    const snapshot = document.createElement("canvas");
    let hasSnapshot = false;
    let visibleSince = null;   // when the current visitor's face first appeared
    let lingerStartedAt = null;

    return {
      /**
       * Call every frame with the upright picture just drawn, and whether a face is
       * actually visible in it. Keeps the snapshot up to date while it is.
       */
      capture(picture, faceVisible, now) {
        if (!faceVisible) { visibleSince = null; return; }
        if (visibleSince === null) visibleSince = now;
        lingerStartedAt = null;
        // Only keep faces that were there for a moment, not a passer-by's half-second.
        if (now - visibleSince < 1000) return;
        if (snapshot.width !== picture.width || snapshot.height !== picture.height) {
          snapshot.width = picture.width;
          snapshot.height = picture.height;
        }
        snapshot.getContext("2d").drawImage(picture, 0, 0);
        hasSnapshot = true;
      },

      /** Lays the lingering face over the picture while it should still show. */
      draw(context, width, height, faceVisible, now) {
        if (!settings.lingerEnabled || !hasSnapshot || faceVisible) return;
        if (lingerStartedAt === null) lingerStartedAt = now;
        const seconds = (now - lingerStartedAt) / 1000;
        const opacity = seconds < settings.lingerSeconds ? 1 : 1 - (seconds - settings.lingerSeconds) / FADE_SECONDS;
        if (opacity <= 0) { hasSnapshot = false; return; }
        context.save();
        context.globalAlpha = opacity;
        context.drawImage(snapshot, 0, 0, width, height);
        context.restore();
      },

      get lingering() { return hasSnapshot && lingerStartedAt !== null; },
    };
  }

  window.RecognitionEffects = { SETTING_DEFINITIONS, addDefaults, create, createLinger };
})();
