import test from "node:test";
import assert from "node:assert/strict";
import {
  MotionSensorEngine,
  MOTION_KEYS,
  wrapAngle180,
  extractLinearAcceleration,
  computeVerticalAcceleration,
  suggestMotionCommandId,
  motionBindingsForCommand,
} from "../motion-sensor-engine.js";
import { findStopCommand } from "../gesture-engine.js";

const makeSample = ({
  alpha = 10,
  beta = 30,
  gamma = 0,
  ax = 0,
  ay = 0,
  az = 0,
  withGravity = null,
  sensorHealthy = true,
} = {}) => ({
  sensorHealthy,
  orientation: { alpha, beta, gamma, absolute: false },
  motion: {
    acceleration: withGravity ? null : { x: ax, y: ay, z: az },
    accelerationIncludingGravity: withGravity ?? { x: ax, y: ay, z: az + 9.81 },
    rotationRate: { alpha: 0, beta: 0, gamma: 0 },
  },
});

test("wrapAngle180 resuelve cruces continuos de 359° a 0°", () => {
  assert.equal(wrapAngle180(350 - 10), -20);
  assert.equal(wrapAngle180(10 - 350), 20);
  assert.equal(wrapAngle180(180), -180);
});

test("extractLinearAcceleration usa aceleración lineal o compensa gravedad calibrada", () => {
  const linear = extractLinearAcceleration({ acceleration: { x: 1, y: 2, z: 2 } });
  assert.equal(linear.source, "linear");
  assert.equal(linear.magnitude, 3);

  const comp = extractLinearAcceleration(
    { acceleration: null, accelerationIncludingGravity: { x: 0, y: 4.9, z: 8.5 } },
    { x: 0, y: 4.9, z: 8.5 },
  );
  assert.equal(comp.source, "gravity-compensated");
  assert.equal(comp.magnitude, 0);
});

test("los 9 movimientos de la excavadora (8 activos + neutral DETENER) se asocian al catálogo real", () => {
  const names = [
    "AVANZAR", "RETROCEDER", "GIRAR_IZQUIERDA", "GIRAR_DERECHA",
    "SUBIR_PALA", "BAJAR_PALA", "PALA_IZQUIERDA", "PALA_DERECHA",
    "DETENER", "ACTIVAR_SONIDO", "ACTIVAR_MODO", "ENCENDER_LED",
  ];
  const commands = names.map((nombre, index) => ({ id_comando: 10 + index, codigo: index + 1, nombre }));
  const ids = MOTION_KEYS.map((key) => suggestMotionCommandId(key, commands));
  const stop = findStopCommand(commands);

  assert.equal(MOTION_KEYS.length, 8);
  assert.ok(ids.every(Boolean));
  assert.equal(new Set([...ids, stop.id_comando]).size, 9);
  assert.equal(suggestMotionCommandId("tilt-forward", commands), 10);
  assert.equal(suggestMotionCommandId("rotate-left", commands), 16);
  assert.equal(suggestMotionCommandId("rotate-right", commands), 17);
  assert.equal(suggestMotionCommandId("tilt-pala-up", commands), 14);
  assert.equal(suggestMotionCommandId("tilt-pala-down", commands), 15);
  assert.equal(motionBindingsForCommand(stop)[0].key, "stop");
});

test("calibración exige lecturas válidas y reconoce inclinaciones β/γ y rotaciones α", () => {
  const engine = new MotionSensorEngine();
  assert.equal(engine.calibrate(null).ok, false);

  const cal = engine.calibrate(makeSample({ alpha: 350, beta: 40, gamma: 2 }));
  assert.equal(cal.ok, true);

  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 20, gamma: 2 }), 100).key, "tilt-forward");
  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 60, gamma: 2 }), 200).key, "tilt-back");
  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 40, gamma: -18 }), 300).key, "tilt-left");
  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 40, gamma: 22 }), 400).key, "tilt-right");
  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 40, gamma: -27 }), 500).key, "rotate-left");
  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 40, gamma: 27 }), 600).key, "rotate-right");
  assert.equal(engine.detect(makeSample({ alpha: 350, beta: 40, gamma: 2 }), 700).key, null);
});

test("detecta conflictos ante inclinación + rotación o inclinación diagonal ambigua", () => {
  const engine = new MotionSensorEngine();
  engine.calibrate(makeSample({ alpha: 0, beta: 0, gamma: 0 }));

  const tiltAndRotate = engine.detect(makeSample({ alpha: 0, beta: -22, gamma: -20 }), 100);
  assert.equal(tiltAndRotate.conflict, true);
  assert.equal(tiltAndRotate.key, null);

  const diagonal = engine.detect(makeSample({ alpha: 0, beta: -22, gamma: 21 }), 200);
  assert.equal(diagonal.conflict, true);
  assert.equal(diagonal.key, null);
});

test("sube y baja la pala con una inclinación más marcada y funciona sin acelerómetro", () => {
  const engine = new MotionSensorEngine();
  engine.calibrate(makeSample({ alpha: 0, beta: 0, gamma: 0 }));
  assert.ok(computeVerticalAcceleration({ x: 0, y: 0, z: 13 }, engine.calibration) > 12);
  assert.equal(engine.detect(makeSample({ alpha: 0, beta: -15 }), 100).key, "tilt-forward");
  assert.equal(engine.detect(makeSample({ alpha: 0, beta: -27 }), 200).key, "tilt-pala-up");
  assert.equal(engine.detect(makeSample({ alpha: 0, beta: 0 }), 300).key, null);
  assert.equal(engine.detect(makeSample({ alpha: 0, beta: 15 }), 400).key, "tilt-back");
  assert.equal(engine.detect(makeSample({ alpha: 0, beta: 27 }), 500).key, "tilt-pala-down");

  const withoutAccelerometer = makeSample({ alpha: 0, beta: -15 });
  withoutAccelerometer.motion = null;
  const frame = engine.detect(withoutAccelerometer, 600);
  assert.equal(frame.sensorHealthy, true);
  assert.equal(frame.key, "tilt-forward");
  assert.equal(frame.acceleration, null);
});
