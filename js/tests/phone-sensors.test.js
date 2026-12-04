import test from "node:test";
import assert from "node:assert/strict";
import { PhoneSensors, checkMotionSupport } from "../phone-sensors.js";

function createFakeTarget({ permissionResult = "granted" } = {}) {
  const target = new EventTarget();
  target.isSecureContext = true;
  target.location = { hostname: "localhost" };
  target.DeviceOrientationEvent = {
    requestPermission: async () => permissionResult,
  };
  target.DeviceMotionEvent = {
    requestPermission: async () => permissionResult,
  };
  return target;
}

test("checkMotionSupport valida contexto seguro y permisos iOS", () => {
  const insecure = checkMotionSupport({ isSecureContext: false, location: { hostname: "example.com" } });
  assert.equal(insecure.secure, false);
  assert.equal(insecure.supported, false);

  const iosLike = checkMotionSupport(createFakeTarget());
  assert.equal(iosLike.supported, true);
  assert.equal(iosLike.requiresPermission, true);
});

test("PhoneSensors rechaza permiso denegado sin dejar listeners activos", async () => {
  const target = createFakeTarget({ permissionResult: "denied" });
  const sensors = new PhoneSensors({ target });
  await assert.rejects(() => sensors.start(), /denegado/i);
  assert.equal(sensors.active, false);
});

test("PhoneSensors ignora eventos dummy nulos y reporta pérdida tras timeout", async () => {
  let now = 0;
  const target = createFakeTarget();
  const sensors = new PhoneSensors({ target, lossMs: 200, startupGraceMs: 400, clock: () => now });
  const readings = [];
  const losses = [];
  sensors.addEventListener("reading", (event) => readings.push(event.detail));
  sensors.addEventListener("loss", (event) => losses.push(event.detail));

  await sensors.start();
  try {
    // Evento vacío típico de escritorio
    target.dispatchEvent(Object.assign(new Event("deviceorientation"), { alpha: null, beta: null, gamma: null }));
    assert.equal(readings.length, 0);

    now = 50;
    target.dispatchEvent(Object.assign(new Event("deviceorientation"), { alpha: 10, beta: 20, gamma: 5 }));
    target.dispatchEvent(Object.assign(new Event("devicemotion"), { acceleration: { x: 0, y: 0, z: 0 } }));
    assert.equal(readings.at(-1).sensorHealthy, true);

    now = 400;
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(losses.length, 1);
    assert.equal(losses[0].reason, "sensor-timeout");
  } finally {
    sensors.destroy();
  }
});
