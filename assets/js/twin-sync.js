import { MovementCatalog } from "./control/MovementCatalog.js?v=20261123-1";

/** Acepta solo eventos del vehículo seleccionado y comandos del catálogo cargado. */
export class TwinSync {
  constructor({ vehicleId, getCommands, onCommand, onState }) {
    this.vehicleId = Number(vehicleId);
    this.getCommands = getCommands;
    this.onCommand = onCommand;
    this.onState = onState;
    this.seen = new Set();
  }

  handle(event) {
    if (!event || Number(event.vehiculo_id) !== this.vehicleId) return false;
    if (!["movimiento_individual", "demo_movimiento"].includes(event.tipo)) return false;
    const command = this.getCommands().find((item) => Number(item.id_comando) === Number(event.comando_id));
    const name = command?.nombre || event.nombre;
    if (!name) return false;
    const key = `${event.tipo}:${event.comando_id}:${event.marca_temporal || event.orden || ""}`;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    if (this.seen.size > 300) this.seen.delete(this.seen.values().next().value);

    if (!MovementCatalog.isJoystickCommand(command || { nombre: name })) return false;
    const durationMs = event.tipo === "demo_movimiento" ? Number(event.duracion_ms) || 0 : 0;
    this.onCommand(name, { durationMs, source: event.tipo, event });
    this.onState(event.tipo === "demo_movimiento"
      ? `${name} · DEMO WSS · pose estimada`
      : `${name} · orden WSS · pose estimada, sin telemetría física`);
    return true;
  }
}

