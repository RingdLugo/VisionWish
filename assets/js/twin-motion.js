const normalize = (value = "") => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const MOTIONS = {
  AVANZAR: [1, 0, 0, 0, 0], ADELANTE: [1, 0, 0, 0, 0],
  RETROCEDER: [-1, 0, 0, 0, 0], ATRAS: [-1, 0, 0, 0, 0],
  GIRARIZQUIERDA: [0, -1, 0, 0, 0], IZQUIERDA: [0, -1, 0, 0, 0],
  GIRARDERECHA: [0, 1, 0, 0, 0], DERECHA: [0, 1, 0, 0, 0],
  SUBIRPALA: [0, 0, 1, 0, 0], BAJARPALA: [0, 0, -1, 0, 0],
  PALAIZQUIERDA: [0, 0, 0, -1, 0], PALADERECHA: [0, 0, 0, 1, 0],
};

/** Movimiento visual estimado; no contiene velocidades calibradas del vehículo real. */
export class TwinMotion {
  constructor() {
    this.pose = { x: 0, z: 0, yaw: 0, turret: 0, boom: -0.16, stick: 0.26, bucket: -0.12 };
    this.velocity = [0, 0, 0, 0, 0];
    this.expiresAt = 0;
  }

  command(name, { durationMs = 0 } = {}) {
    const key = normalize(name);
    if (key === "DETENER") return this.stop();
    const vector = MOTIONS[key];
    if (!vector) return false;
    this.velocity = vector;
    this.expiresAt = Number(durationMs) > 0 ? performance.now() + Math.min(Number(durationMs), 10_000) : 0;
    return true;
  }

  stop() { this.velocity = [0, 0, 0, 0, 0]; this.expiresAt = 0; }

  update(deltaSeconds) {
    const dt = Math.min(Math.max(Number(deltaSeconds) || 0, 0), 0.05);
    if (this.expiresAt && performance.now() >= this.expiresAt) this.stop();
    const [drive, turn, boom, stick, bucket] = this.velocity;
    const p = this.pose;
    const speed = 0.52; // m/s provisional visual scale, no medido en el carrito
    p.yaw = clamp(p.yaw + turn * 0.72 * dt, -Math.PI * 4, Math.PI * 4);
    p.x += Math.sin(p.yaw) * drive * speed * dt;
    p.z += Math.cos(p.yaw) * drive * speed * dt;
    p.x = clamp(p.x, -3.5, 3.5); p.z = clamp(p.z, -3.5, 3.5);
    p.boom = clamp(p.boom + boom * 0.55 * dt, -0.85, 0.2);
    p.stick = clamp(p.stick + stick * 0.65 * dt, -0.55, 0.75);
    p.bucket = clamp(p.bucket + bucket * 0.8 * dt, -0.65, 0.55);
    return p;
  }
}

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
