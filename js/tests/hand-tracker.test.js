import test from "node:test";
import assert from "node:assert/strict";
import { HandTracker } from "../hand-tracker.js";

test("dimensiona Canvas al video, omite fotogramas repetidos y colorea lateralidad espejada", () => {
  const previous = {
    media: Object.getOwnPropertyDescriptor(globalThis, "HTMLMediaElement"),
    raf: Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame"),
    cancel: Object.getOwnPropertyDescriptor(globalThis, "cancelAnimationFrame"),
  };
  const frameQueue = []; const strokes = []; let pointCount = 0; let detected = 0; let results = 0; let canceled = false;
  const context = {
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() { strokes.push(this.strokeStyle); }, stroke() {},
    arc() { pointCount += 1; }, fill() {},
  };
  Object.defineProperty(globalThis, "HTMLMediaElement", { configurable: true, value: { HAVE_CURRENT_DATA: 2 } });
  Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, value: (callback) => { frameQueue.push(callback); return frameQueue.length; } });
  Object.defineProperty(globalThis, "cancelAnimationFrame", { configurable: true, value: () => { canceled = true; } });
  try {
    const video = { videoWidth: 640, videoHeight: 480, currentTime: 1, readyState: 2 };
    const canvas = { width: 0, height: 0, getContext: () => context };
    const hand = Array.from({ length: 21 }, (_, index) => ({ x: index / 30, y: index / 40 }));
    const result = { landmarks: [hand, hand], handednesses: [
      [{ categoryName: "Left", score: 0.99 }], [{ categoryName: "Right", score: 0.99 }],
    ] };
    const tracker = new HandTracker({ video, canvas, onResult: () => { results += 1; }, onError: (error) => { throw error; } });
    tracker.landmarker = { detectForVideo: () => { detected += 1; return result; }, close() {} };
    tracker.start();
    assert.equal(canvas.width, 640); assert.equal(canvas.height, 480);
    frameQueue.shift()(100);
    frameQueue.shift()(160); // mismo currentTime: no inferir otra vez
    video.currentTime = 2;
    frameQueue.shift()(220);
    assert.equal(detected, 2); assert.equal(results, 2);
    assert.equal(pointCount, 84); // 21 puntos por mano y por resultado
    assert.ok(strokes.includes("#ffb5e8")); // etiqueta MediaPipe Left, imagen mostrada espejada: derecha
    assert.ok(strokes.includes("#69f0c3")); // etiqueta MediaPipe Right, imagen mostrada espejada: izquierda
    tracker.close(); assert.equal(tracker.running, false); assert.equal(canceled, true);
  } finally {
    for (const [key, name] of [["media", "HTMLMediaElement"], ["raf", "requestAnimationFrame"], ["cancel", "cancelAnimationFrame"]]) {
      if (previous[key]) Object.defineProperty(globalThis, name, previous[key]); else delete globalThis[name];
    }
  }
});
