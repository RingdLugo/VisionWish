import test from "node:test";
import assert from "node:assert/strict";
import { GestureEngine, GESTURE_KEYS, normalizeCommandName, palmCenter, measureHand, interpretGestureCandidate, suggestCommandId, findStopCommand, gestureBindingsForCommand, outputStateForGesture, arbitrateHandCandidates } from "../gesture-engine.js";

function sampleHand(offsetX = 0, offsetY = 0) {
  return Array.from({ length: 21 }, (_, i) => ({ x: 0.4 + offsetX + (i % 4) * 0.01, y: 0.4 + offsetY + Math.floor(i / 4) * 0.01, z: 0 }));
}

function openHand(offsetX = 0) {
  const points = sampleHand(offsetX);
  const fingers = [[5, 6, 7, 8, 0.44], [9, 10, 11, 12, 0.49], [13, 14, 15, 16, 0.54], [17, 18, 19, 20, 0.59]];
  points[0] = { x: 0.5 + offsetX, y: 0.8, z: 0 };
  points[1] = { x: 0.43 + offsetX, y: 0.76, z: 0 }; points[2] = { x: 0.38 + offsetX, y: 0.72, z: 0 };
  points[3] = { x: 0.35 + offsetX, y: 0.67, z: 0 }; points[4] = { x: 0.36 + offsetX, y: 0.62, z: 0 };
  for (const [base, joint1, joint2, tip, x] of fingers) {
    points[base] = { x: x + offsetX, y: 0.67, z: 0 };
    points[joint1] = { x: x + offsetX, y: 0.61, z: 0 };
    points[joint2] = { x: x + offsetX, y: 0.55, z: 0 };
    points[tip] = { x: x + offsetX, y: 0.49, z: 0 };
  }
  return points;
}

test("catálogo normaliza acentos y sugiere por nombre sin fabricar códigos", () => {
  assert.equal(normalizeCommandName("Pala izquierda"), "PALA_IZQUIERDA");
  const commands = [{ id_comando: 7, codigo: 91, nombre: "AVANZAR" }];
  assert.equal(suggestCommandId("right-forward", commands), 7);
  assert.equal(suggestCommandId("right-back", commands), "");
  assert.equal(findStopCommand([{ id_comando: 3, codigo: 10, nombre: "DETENER" }]).id_comando, 3);
});

test("los doce comandos reales se asocian a gestos de ambas manos y STOP", () => {
  const names = ["AVANZAR", "RETROCEDER", "GIRAR_IZQUIERDA", "GIRAR_DERECHA", "SUBIR_PALA", "BAJAR_PALA",
    "PALA_IZQUIERDA", "PALA_DERECHA", "DETENER", "ACTIVAR_SONIDO", "ACTIVAR_MODO", "ENCENDER_LED"];
  const commands = names.map((nombre, index) => ({ id_comando: 14 + index, codigo: index + 1, nombre }));
  const ids = GESTURE_KEYS.map((key) => suggestCommandId(key, commands));
  const stop = findStopCommand(commands);
  assert.equal(GESTURE_KEYS.length, 13);
  assert.ok(ids.every(Boolean));
  assert.equal(new Set([...ids, stop.id_comando]).size, 12);
  assert.equal(gestureBindingsForCommand(stop)[0].hand, "both");
  assert.equal(gestureBindingsForCommand(commands[0])[0].hand, "right");
  assert.equal(gestureBindingsForCommand(commands[4])[0].hand, "left");
  assert.deepEqual(gestureBindingsForCommand(commands[9]).map((binding) => binding.outputState), [false, true]);
  assert.deepEqual(gestureBindingsForCommand(commands[11]).map((binding) => binding.outputState), [true, false]);
  assert.equal(outputStateForGesture("left-sound-off"), false);
  assert.equal(outputStateForGesture("right-led-off"), false);
});

test("rechaza órdenes simultáneas de las dos manos para arbitrar una sola", () => {
  assert.deepEqual(arbitrateHandCandidates("left-point", "right-forward"), { key: null, hand: null, conflict: true });
  assert.deepEqual(arbitrateHandCandidates("left-point", null), { key: "left-point", hand: "left", conflict: false });
  assert.deepEqual(arbitrateHandCandidates(null, "right-forward"), { key: "right-forward", hand: "right", conflict: false });
});

test("el centro de palma promedia las referencias esperadas", () => {
  const landmarks = sampleHand();
  const center = palmCenter(landmarks);
  assert.ok(Math.abs(center.x - [0, 5, 9, 13, 17].reduce((sum, i) => sum + landmarks[i].x / 5, 0)) < 1e-9);
  assert.equal(palmCenter([]), null);
});

test("medición expone coordenadas 0 y 9, ángulos y pinza normalizada", () => {
  const measures = measureHand(sampleHand());
  assert.equal(measures.wrist.x, 0.4);
  assert.equal(measures.landmark9.x, sampleHand()[9].x);
  assert.ok(measures.palmLength > 0);
  assert.equal(typeof measures.fingerAngles.index, "number");
  assert.ok(Number.isFinite(measures.pinchRatio));
});

test("interpretación pura devuelve candidato sin mutar landmarks ni calibración", () => {
  const landmarks = openHand(.2); const original = JSON.stringify(landmarks);
  const calibration = { rightCenter: palmCenter(openHand()), rightNeutral: measureHand(openHand()) };
  const before = JSON.stringify(calibration);
  const result = interpretGestureCandidate({ landmarks, handedness: "right", config: { threshold: 0.12 }, calibration });
  assert.equal(result.key, "right-left");
  assert.equal(result.side, "right");
  assert.equal(JSON.stringify(landmarks), original);
  assert.equal(JSON.stringify(calibration), before);
  assert.deepEqual(result, interpretGestureCandidate({ landmarks, handedness: "right", config: { threshold: 0.12 }, calibration }));
});

test("calibración exige ambas manos y registra lateralidad y posición neutral", () => {
  const engine = new GestureEngine();
  assert.equal(engine.calibrate([]).ok, false);
  assert.equal(engine.calibrate([{ side: "left", landmarks: sampleHand() }]).ok, false);
  const result = engine.calibrate([{ side: "left", score: 0.98, landmarks: sampleHand() }, { side: "right", score: 0.97, landmarks: sampleHand(.2) }]);
  assert.equal(result.ok, true);
  assert.ok(engine.calibration.leftCenter);
  assert.ok(engine.calibration.leftNeutral);
  assert.ok(engine.calibration.rightNeutral);
  assert.equal(engine.calibration.handedness.right, 0.97);
  assert.equal(GESTURE_KEYS.length, 13);
});

test("corrige lateralidad de MediaPipe para los fotogramas no espejados", () => {
  const engine = new GestureEngine();
  const result = engine.detect({ landmarks: [sampleHand()], handednesses: [[{ categoryName: "Left", score: 0.99 }]] });
  assert.equal(result.hands[0].side, "right");
  assert.equal(result.ambiguous, true);
});
