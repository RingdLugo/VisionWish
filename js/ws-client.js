import { CONFIG } from "../config.js?v=2";

/** Canal WSS público de solo recepción; no requiere iniciar sesión. */
export class WsClient extends EventTarget {
  constructor() { super(); this.socket = null; this.vehicleId = null; this.generation = 0; this.connected = false; }
  get isOpen() { return this.socket?.readyState === WebSocket.OPEN && this.connected; }

  connect(vehicleId) {
    this.disconnect("Cambio de vehículo", true);
    const generation = ++this.generation;
    this.vehicleId = Number(vehicleId);
    const url = `${CONFIG.websocketBaseUrl}/${encodeURIComponent(this.vehicleId)}`;
    let socket;
    try { socket = new WebSocket(url); }
    catch (error) { this.#state("error", error.message); return; }
    this.socket = socket;
    socket.addEventListener("open", () => {
      if (generation !== this.generation) return;
      this.connected = true;
      this.#state("online", "WSS público conectado · sin sesión");
    });
    socket.addEventListener("message", async (event) => {
      if (generation !== this.generation) return;
      const raw = typeof event.data === "string" ? event.data
        : event.data instanceof Blob ? await event.data.text()
          : event.data instanceof ArrayBuffer ? new TextDecoder().decode(event.data) : String(event.data);
      if (generation !== this.generation) return;
      let payload = null; let isJson = false;
      try {
        payload = JSON.parse(raw); isJson = true;
      } catch { /* El contenido original se conserva para mostrarlo sin inventar campos. */ }
      this.dispatchEvent(new CustomEvent("message", { detail: { payload, raw, isJson, receivedAt: new Date().toISOString() } }));
    });
    socket.addEventListener("error", () => { if (generation === this.generation) this.#state("error", "Error WSS"); });
    socket.addEventListener("close", (event) => {
      if (generation === this.generation) { this.connected = false; this.#state("offline", `WSS cerrado (${event.code})`); }
    });
    this.#state("checking", "Conectando WSS…");
  }

  disconnect(reason = "Desconectado", silent = false) {
    this.generation += 1;
    this.connected = false;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, reason.slice(0, 100));
    if (!silent) this.#state("offline", reason);
  }

  #state(state, message) { this.dispatchEvent(new CustomEvent("state", { detail: { state, message } })); }
}
