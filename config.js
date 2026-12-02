/** Configuración pública. No colocar aquí contraseñas, claves ni tokens. */
export const CONFIG = Object.freeze({
  apiBaseUrl: "https://iotalis.duckdns.org",
  apiHealthPath: "/health",
  websocketBaseUrl: "wss://iotalis.duckdns.org/ws/vehiculo",
  websocketAccountBaseUrl: "wss://iotalis.duckdns.org/ws/cuenta/vehiculo",
  defaultVehicleId: 1,
  requestTimeoutMs: 8000,
  mediapipeVersion: "1.2.3",
  visionModuleUrl: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/+esm",
  visionWasmUrl: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm",
  handModelUrl: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  stableGestureMs: 250,
  trackingLossMs: 200,
  inferenceIntervalMs: 50,
  handednessMinimum: 0.6,
  fingerExtensionAngleDegrees: 150,
  pinchRatioThreshold: 0.34,
});
