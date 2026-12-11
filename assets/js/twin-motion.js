const normalize = (value = "") => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Base visual tomada de las dimensiones aproximadas que aparecen en la foto del modelo.
// No son una medición física; la velocidad queda visible y fácil de calibrar después.
export const EXCAVATOR_CALIBRATION = Object.freeze({
  modelUnitMeters: 0.0295,
  listedLengthMeters: 0.065,
  listedWidthMeters: 0.045,
  listedHeightMeters: 0.08,
  estimatedTrackSeparationMeters: 0.037,
  estimatedTrackSpeedMetersPerSecond: 0.025,
  measured: false,
});

const JOINT_SPEED = Object.freeze({ boom: 0.8, stick: 0.68, bucket: 0.6, platform: 0.62 });
const MOTIONS = {
  AVANZAR: [1, 1, 0, 0, 0, 0], ADELANTE: [1, 1, 0, 0, 0, 0],
  RETROCEDER: [-1, -1, 0, 0, 0, 0], ATRAS: [-1, -1, 0, 0, 0, 0],
  // Los comandos laterales giran la torreta y el brazo juntos; las orugas quedan quietas.
  GIRARIZQUIERDA: [0, 0, 0, 0, 0, 1], IZQUIERDA: [0, 0, 0, 0, 0, 1],
  GIRARDERECHA: [0, 0, 0, 0, 0, -1], DERECHA: [0, 0, 0, 0, 0, -1],
  // La pluma y el codo se coordinan: al subir, la articulación se abre gradualmente;
  // al bajar, el brazo se recoge y el cucharón acompaña el descenso.
  SUBIRPALA: [0, 0, 1, -0.4, -0.5, 0],
  BAJARPALA: [0, 0, -1, 0.4, 0.5, 0],
  PALAIZQUIERDA: [0, 0, 0, 0, 0, 1], PALADERECHA: [0, 0, 0, 0, 0, -1],
};

/** Cinemática visual acotada. La pose es estimada y las velocidades son provisionales. */
export class TwinMotion {
  constructor() {
    this.pose = { x: 0, z: 0, yaw: 0, turretYaw: 0, boom: -0.13, stick: 0.22, bucket: -0.12, trackLeft: 0, trackRight: 0 };
    this.velocity = [0, 0, 0, 0, 0, 0];
    this.expiresAt = 0;
  }

  command(name, { durationMs = 0 } = {}) {
    const key = normalize(name);
    if (key === "DETENER") return this.stop();
    const vector = MOTIONS[key];
    if (!vector) return false;
    this.velocity = vector;
    const duration = Number(durationMs);
    this.expiresAt = duration > 0 ? performance.now() + Math.min(duration, 10_000) : 0;
    return true;
  }

  stop() { this.velocity = [0, 0, 0, 0, 0, 0]; this.expiresAt = 0; }

  update(deltaSeconds) {
    const dt = Math.min(Math.max(Number(deltaSeconds) || 0, 0), 0.05);
    if (this.expiresAt && performance.now() >= this.expiresAt) this.stop();
    const [left, right, boom, stick, bucket, platform] = this.velocity;
    const p = this.pose;
    const trackSpeed = EXCAVATOR_CALIBRATION.estimatedTrackSpeedMetersPerSecond;
    const leftSpeed = left * trackSpeed;
    const rightSpeed = right * trackSpeed;
    const linearSpeed = (leftSpeed + rightSpeed) / 2;
    const separation = EXCAVATOR_CALIBRATION.estimatedTrackSeparationMeters;
    // Eje frontal +Z: diferencial izquierdo/derecho expresado en m/s y rad/s.
    const angularSpeed = (leftSpeed - rightSpeed) / separation;
    p.yaw = clamp(p.yaw + angularSpeed * dt, -Math.PI * 4, Math.PI * 4);
    p.x += Math.sin(p.yaw) * linearSpeed * dt;
    p.z += Math.cos(p.yaw) * linearSpeed * dt;
    p.x = clamp(p.x, -0.18, 0.18); p.z = clamp(p.z, -0.18, 0.18);
    p.trackLeft = leftSpeed; p.trackRight = rightSpeed;
    p.boom = clamp(p.boom + boom * JOINT_SPEED.boom * dt, -0.75, 0.35);
    p.stick = clamp(p.stick + stick * JOINT_SPEED.stick * dt, -0.05, 0.78);
    p.bucket = clamp(p.bucket + bucket * JOINT_SPEED.bucket * dt, -0.65, 0.6);
    p.turretYaw = clamp(p.turretYaw + platform * JOINT_SPEED.platform * dt, -Math.PI, Math.PI);
    return p;
  }
}

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
