import { CONFIG } from "../config.js";

/** Canal WSS para navegador; el token se envía en el primer mensaje, nunca en la URL. */
export class WsClient extends EventTarget {
  constructor() { super(); this.socket = null; this.vehicleId = null; this.generation = 0; this.authenticated = false; }
  get isOpen() { return this.socket?.readyState === WebSocket.OPEN && this.authenticated; }

  connect(vehicleId, accessToken) {
    this.disconnect("Cambio de vehículo", true);
    if (!accessToken) { this.#state("offline", "Inicia sesión para autenticar WSS"); return; }
    const generation = ++this.generation;
    this.vehicleId = Number(vehicleId);
    const url = `${CONFIG.websocketBaseUrl}/${encodeURIComponent(this.vehicleId)}`;
    let socket;
    try { socket = new WebSocket(url); }
    catch (error) { this.#state("error", error.message); return; }
    this.socket = socket;
    socket.addEventListener("open", () => {
      if (generation !== this.generation) return;
      try {
        socket.send(JSON.stringify({ access_token: accessToken }));
        this.#state("checking", "WSS abierto · validando sesión");
      } catch {
        this.#state("error", "No se pudo autenticar el WSS"); socket.close();
      }
    });
    socket.addEventListener("message", async (event) => {
      if (generation !== this.generation) return;
      if (!this.authenticated) { this.authenticated = true; this.#state("online", "Sesión WSS autenticada"); }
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
      if (generation === this.generation) this.#state("offline", `WSS cerrado (${event.code})`);
    });
    this.#state("checking", "Conectando WSS…");
  }

  disconnect(reason = "Desconectado", silent = false) {
    this.generation += 1;
    this.authenticated = false;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, reason.slice(0, 100));
    if (!silent) this.#state("offline", reason);
  }

  #state(state, message) { this.dispatchEvent(new CustomEvent("state", { detail: { state, message } })); }
}
