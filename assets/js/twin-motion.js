const normalize = (value = "") => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Cada vector controla orugas, avance de la pluma, brazo, cucharón y giro lateral.
const MOTIONS = {
  AVANZAR: [1, 1, 0, 0, 0, 0], ADELANTE: [1, 1, 0, 0, 0, 0],
  RETROCEDER: [-1, -1, 0, 0, 0, 0], ATRAS: [-1, -1, 0, 0, 0, 0],
  GIRARIZQUIERDA: [-1, 1, 0, 0, 0, 0], IZQUIERDA: [-1, 1, 0, 0, 0, 0],
  GIRARDERECHA: [1, -1, 0, 0, 0, 0], DERECHA: [1, -1, 0, 0, 0, 0],
  SUBIRPALA: [0, 0, 1, -0.15, 0, 0], BAJARPALA: [0, 0, -1, 0.15, 0, 0],
  PALAIZQUIERDA: [0, 0, 0, 0, 0, 1], PALADERECHA: [0, 0, 0, 0, 0, -1],
};

/** Animación estimada, sin escala física ni telemetría del carrito. */
export class TwinMotion {
  constructor() {
    this.pose = { x: 0, z: 0, yaw: 0, boom: -0.13, stick: 0.22, bucket: -0.12, boomYaw: 0, trackLeft: 0, trackRight: 0 };
    this.velocity = [0, 0, 0, 0, 0, 0];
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

  stop() { this.velocity = [0, 0, 0, 0, 0, 0]; this.expiresAt = 0; }

  update(deltaSeconds) {
    const dt = Math.min(Math.max(Number(deltaSeconds) || 0, 0), 0.05);
    if (this.expiresAt && performance.now() >= this.expiresAt) this.stop();
    const [left, right, boom, stick, bucket, side] = this.velocity;
    const p = this.pose;
    const speed = 0.52; // escala visual provisional, no medida en el carrito
    const linear = (left + right) * 0.5;
    const angular = (right - left) * 0.42;
    p.yaw = clamp(p.yaw + angular * dt, -Math.PI * 4, Math.PI * 4);
    p.x += Math.sin(p.yaw) * linear * speed * dt;
    p.z += Math.cos(p.yaw) * linear * speed * dt;
    p.x = clamp(p.x, -3.5, 3.5); p.z = clamp(p.z, -3.5, 3.5);
    p.trackLeft = left; p.trackRight = right;
    p.boom = clamp(p.boom + boom * 0.62 * dt, -0.75, 0.35);
    p.stick = clamp(p.stick + stick * 0.8 * dt, -0.55, 0.78);
    p.bucket = clamp(p.bucket + bucket * 0.8 * dt, -0.65, 0.6);
    p.boomYaw = clamp(p.boomYaw + side * 0.8 * dt, -0.8, 0.8);
    return p;
  }
}

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
