import test from "node:test";
import assert from "node:assert/strict";
import { CommandController, TemporalGestureFilter } from "../command-controller.js";

const validFrame = (key = "right-forward") => ({ key, ambiguous: false, bothHandsPresent: true, bothFists: false });

test("debounce evita repetir mientras se sostiene y permite repetir tras volver a neutral", async () => {
  const sent = [];
  const controller = new CommandController({ commandAdapter: { getVehicleId: () => 1, send: async (commandId) => { sent.push([1, commandId]); return {}; } },
    getCommandId: () => 8, getStopCommandId: () => 9, getReady: () => true, stableMs: 0 });
  try {
    controller.start(); controller.update(validFrame()); controller.update(validFrame());
    await new Promise((resolve) => setImmediate(resolve));
    controller.update(validFrame());
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(sent.length, 1);
    controller.update(validFrame(null)); controller.update(validFrame()); controller.update(validFrame());
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(sent.length, 2);
  } finally { controller.destroy(); }
});

test("ambos puños desarman y priorizan el comando DETENER", async () => {
  const sent = [];
  const controller = new CommandController({ commandAdapter: { getVehicleId: () => 1, send: async (commandId) => { sent.push([1, commandId]); return {}; } },
    getCommandId: () => 8, getStopCommandId: () => 9, getReady: () => true, stableMs: 0 });
  try {
    controller.start(); controller.update({ ...validFrame(), bothFists: true });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(controller.armed, false); assert.deepEqual(sent, [[1, 9]]);
  } finally { controller.destroy(); }
});

test("filtro separa estabilización de candidato y pérdida de seguimiento", () => {
  const filter = new TemporalGestureFilter({ stableMs: 250, lossMs: 200 });
  filter.update(validFrame(), 0);
  assert.equal(filter.isTrackingLost(200), false);
  assert.equal(filter.isTrackingLost(201), true);
  filter.reset();
  assert.equal(filter.update(validFrame(), 1000).key, null);
  assert.equal(filter.update(validFrame(), 1249).key, null);
  assert.equal(filter.update(validFrame(), 1250).key, "right-forward");
  assert.equal(filter.update(null, 1400).trackingLost, false);
  assert.equal(filter.update(null, 1451).trackingLost, true);
});
