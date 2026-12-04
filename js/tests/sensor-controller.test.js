import test from "node:test";
import assert from "node:assert/strict";
import { CommandController } from "../command-controller.js";

const sensorFrame = (overrides = {}) => ({
  key: "tilt-forward",
  sensorHealthy: true,
  ambiguous: false,
  conflict: false,
  emergencyStop: false,
  transient: false,
  ...overrides,
});

test("controlador de sensores envía DETENER una vez al regresar a posición neutral sin ráfagas", async () => {
  const sent = [];
  let now = 1000;
  const controller = new CommandController({
    commandAdapter: {
      getVehicleId: () => 1,
      send: async (commandId) => { sent.push(commandId); return { status: 200, data: {} }; },
    },
    getCommandId: () => 14,
    getStopCommandId: () => 99,
    getReady: () => true,
    stableMs: 100,
    lossMs: 400,
    cooldownMs: 300,
    disarmOnTrackingLoss: true,
    stopOnConflict: true,
    stopOnNeutral: true,
    neutralStableMs: 150,
    clock: () => now,
  });

  try {
    controller.start();
    // Reposo inicial en neutral: no debe enviar DETENER sin movimiento previo.
    controller.update(sensorFrame({ key: null }), 1000);
    controller.update(sensorFrame({ key: null }), 1200);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, []);

    // Inclinación adelante -> AVANZAR (14)
    controller.update(sensorFrame({ key: "tilt-forward" }), 1300);
    controller.update(sensorFrame({ key: "tilt-forward" }), 1420);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14]);

    // Regresa a posición neutral -> espera cooldown + neutralStableMs y envía DETENER (99) una sola vez, quedando armado
    controller.update(sensorFrame({ key: null }), 1600);
    controller.update(sensorFrame({ key: null }), 1760);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14, 99]);
    assert.equal(controller.armed, true);

    // Permanece en neutral -> sin ráfagas repetidas
    controller.update(sensorFrame({ key: null }), 2200);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14, 99]);
  } finally {
    controller.destroy();
  }
});

test("controlador desarma y envía DETENER al perder sensores o detectar conflicto", async () => {
  const sent = [];
  let now = 1000;
  const controller = new CommandController({
    commandAdapter: {
      getVehicleId: () => 1,
      send: async (commandId) => { sent.push(commandId); return { status: 200, data: {} }; },
    },
    getCommandId: () => 14,
    getStopCommandId: () => 99,
    getReady: () => true,
    stableMs: 100,
    lossMs: 250,
    cooldownMs: 300,
    disarmOnTrackingLoss: true,
    stopOnConflict: true,
    stopOnNeutral: true,
    neutralStableMs: 150,
    clock: () => now,
  });

  try {
    controller.start();
    controller.update(sensorFrame(), 1000);
    controller.update(sensorFrame(), 1120);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14]);

    // Conflicto desarma y envía DETENER
    controller.update(sensorFrame({ key: null, conflict: true, ambiguous: true, reason: "Conflicto diagonal" }), 1200);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(controller.armed, false);
    assert.deepEqual(sent, [14, 99]);

    // Rearme y pérdida de sensores
    now = 2000;
    controller.start();
    controller.update(sensorFrame(), 2000);
    controller.triggerTrackingLoss("Pérdida de lecturas");
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(controller.armed, false);
    assert.deepEqual(sent, [14, 99, 99]);
  } finally {
    controller.destroy();
  }
});

test("controlador evita ráfagas con cooldown y no reproduce comandos pendientes tras fallo", async () => {
  const sent = [];
  let rejectNext = true;
  const controller = new CommandController({
    commandAdapter: {
      getVehicleId: () => 1,
      send: async (commandId) => {
        if (rejectNext) throw new Error("Fallo de red");
        sent.push(commandId);
        return { status: 200, data: {} };
      },
    },
    getCommandId: (key) => (key === "shake-up" ? 18 : 14),
    getStopCommandId: () => 99,
    getReady: () => true,
    stableMs: 0,
    lossMs: 500,
    cooldownMs: 400,
    stopOnNeutral: true,
    neutralStableMs: 150,
  });

  try {
    controller.start();
    controller.update(sensorFrame({ key: "shake-up", transient: true }), 100);
    await new Promise((resolve) => setImmediate(resolve));
    // Fallo REST desarma y no deja orden pendiente para reproducir al rearmar.
    assert.equal(controller.armed, false);
    assert.deepEqual(sent, []);

    rejectNext = false;
    controller.start();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, []);

    controller.update(sensorFrame({ key: "tilt-forward" }), 600);
    controller.update(sensorFrame({ key: "tilt-forward" }), 600);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14]);

    // Intenta enviar otro comando dentro de cooldownMs (400ms): bloquea ráfaga.
    controller.update(sensorFrame({ key: "shake-up", transient: true }), 750);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14]);

    // Pasado el cooldown sí permite enviar.
    controller.update(sensorFrame({ key: "shake-up", transient: true }), 1050);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(sent, [14, 18]);
  } finally {
    controller.destroy();
  }
});
