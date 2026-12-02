import { CONFIG } from "../config.js?v=3";
import { ApiClient } from "./api-client.js?v=2";
import { Camera } from "./camera.js";
import { HandTracker } from "./hand-tracker.js";
import { GestureEngine, GESTURE_KEYS, COMMAND_NAMES_BY_GESTURE, suggestCommandId, findStopCommand, gestureBindingsForCommand, outputStateForGesture } from "./gesture-engine.js?v=3";
import { WsClient } from "./ws-client.js?v=4";
import { CommandController } from "./command-controller.js?v=3";
import { $, log, service, bindTabs, checkBrowser } from "./ui.js?v=2";

const api = new ApiClient(); const ws = new WsClient(); const engine = new GestureEngine({
  handednessMinimum: CONFIG.handednessMinimum, fingerExtensionAngle: CONFIG.fingerExtensionAngleDegrees,
  pinchThreshold: CONFIG.pinchRatioThreshold,
});
const camera = new Camera($("#camera-video"));
let vehicle = null; let commands = []; let tracker = null; let cameraStarting = false; let lastFrame = null; let mappingSelects = new Map(); let reconnectTimer = 0; let reconnectAttempts = 0; let stopped = false; let suppressWsReconnect = false;
let lastHandSides = "Sin manos"; const verifiedGestures = new Set(); const gestureStatusElements = new Map();
let localCandidate = null; let localCandidateSince = 0; let stopVerifiedLocally = false;
let apiError = false; let wssError = false; let restSending = false;
const getMapping = (key) => mappingSelects.get(key)?.value ?? "";
const verifiedCommandCount = () => new Set([
  ...[...verifiedGestures].flatMap((key) => COMMAND_NAMES_BY_GESTURE[key]?.names ?? []),
  ...(stopVerifiedLocally ? ["DETENER"] : []),
]).size;
function updateGestureVerification() {
  $("#gesture-verification").textContent = `${verifiedCommandCount()} / 12 comandos API verificados · DETENER ${stopVerifiedLocally ? "verificado" : "pendiente"}`;
}
function updateGestureFeedback(frame) {
  const feedback = $("#gesture-test-feedback");
  if (!$("#local-mode").checked) { feedback.textContent = "Activa Modo local para probar los gestos sin enviar órdenes."; return; }
  if (frame?.bothFists) { feedback.textContent = "DETENER reconocido · ambos puños cerrados."; return; }
  if (!frame?.hands?.length) {
    feedback.textContent = "No veo las manos. Acércalas a la cámara y asegúrate de que aparezcan completas.";
    return;
  }
  if (frame.conflict) { feedback.textContent = "Veo dos gestos activos a la vez. Haz uno y deja la otra mano neutral."; return; }
  if (!frame.handednessCertain) { feedback.textContent = "No distingo bien qué mano es izquierda o derecha. Separa las manos y muéstralas de frente."; return; }
  if (frame.key) {
    feedback.textContent = verifiedGestures.has(frame.key)
      ? `Reconocido: ${engine.label(frame.key)} · ya quedó verificado.`
      : `Detecto: ${engine.label(frame.key)} · mantén esa pose estable un momento.`;
    return;
  }
  if (!frame.key) {
    const detected = frame.hands.map((hand) => `${hand.side === "left" ? "Izquierda" : "Derecha"}: ${hand.key ? engine.label(hand.key) : "neutral"}`).join(" · ");
    feedback.textContent = `Veo ${frame.hands.length === 1 ? "una mano" : "ambas manos"}, pero su pose no coincide con un gesto de la tabla. ${detected}.`;
    return;
  }
}
const physicalConfirmed = () => $("#physical-disconnected").checked;
function apiErrorSummary(error) {
  const detail = String(error?.message ?? error ?? "Error de conexión con la API");
  if (!detail.includes("El navegador no pudo completar")) return { short: detail.slice(0, 58), detail };
  return {
    short: "CORS/red · permite este dominio en AWS",
    detail: `${detail}\n\nOrigen de esta web: ${location.origin}\nAgrega exactamente ese origen a CORS_ORIGINS del backend AWS y reinicia el servicio API.`,
  };
}
const commandAdapter = api.createCommandAdapter(() => vehicle?.id_vehiculo ?? CONFIG.defaultVehicleId);
const ready = ({ stop = false } = {}) => stop ? Boolean(api.token && vehicle)
  : Boolean(api.token && vehicle && ws.isOpen && camera.active && !$("#local-mode").checked && physicalConfirmed() && commands.length);
const assignedCommandIds = () => [...GESTURE_KEYS.map(getMapping), $("#stop-command").value];
const hasValidCommandAssignments = () => {
  const assigned = assignedCommandIds();
  const duplicateIds = [...new Set(assigned)].filter((id) => assigned.filter((value) => value === id).length > 1);
  const validToggleDuplicates = duplicateIds.every((id) => ["ACTIVAR_SONIDO", "ENCENDER_LED"].includes(
    String(commands.find((item) => String(item.id_comando) === id)?.nombre ?? "").toUpperCase()));
  return assigned.every(Boolean) && new Set(assigned).size === 12 && validToggleDuplicates;
};
const armReady = () => ready() && Boolean(engine.calibration) && Boolean($("#stop-command").value)
  && stopVerifiedLocally && verifiedCommandCount() === 12 && GESTURE_KEYS.every(getMapping)
  && hasValidCommandAssignments();
function armBlockReason() {
  if (!api.token) return "Inicia sesión para enviar";
  if (!vehicle || !commands.length) return "Carga el catálogo API";
  if (!ws.isOpen) return "Esperando conexión WSS";
  if (!camera.active) return "Inicia la cámara";
  if ($("#local-mode").checked) return "Desactiva Modo local";
  if (!physicalConfirmed()) return "Confirma hardware desconectado";
  if (!engine.calibration) return "Calibra ambas manos";
  if (!stopVerifiedLocally) return "Verifica DETENER en local";
  if (verifiedCommandCount() < 12) return `Verifica comandos: ${verifiedCommandCount()}/12`;
  if (GESTURE_KEYS.some((key) => !getMapping(key)) || !$("#stop-command").value) return "Revisa el mapa de comandos";
  if (!hasValidCommandAssignments()) return "Asigna los 12 comandos del catálogo";
  return "ARMAR CONTROL";
}
const controller = new CommandController({ commandAdapter, getCommandId: getMapping,
  getCommandState: outputStateForGesture,
  getStopCommandId: () => $("#stop-command").value, getReady: ready });

function updateSafety(message = null) {
  const state = restSending ? "ENVIANDO" : apiError || wssError ? "ERROR" : controller.armed ? "ARMADO" : $("#local-mode").checked ? "LOCAL" : "DESARMADO";
  $("#control-state").textContent = state;
  $("#control-state").dataset.state = state.toLowerCase();
  $("#camera-mode-badge").textContent = state;
  $("#arm-button").disabled = controller.armed || !armReady();
  $("#arm-button").textContent = controller.armed ? "CONTROL ARMADO" : armBlockReason();
  $("#stop-button").disabled = !controller.armed;
  if (message) $("#safety-status").textContent = message;
}

function setCalibrationStatus(message, state = "pending") {
  const status = $("#calibration-status");
  status.dataset.state = state;
  status.lastChild.textContent = message;
}

function renderMapping() {
  const grid = $("#mapping-grid"); grid.replaceChildren(); mappingSelects.clear(); gestureStatusElements.clear();
  const stopSelect = $("#stop-command"); stopSelect.replaceChildren(new Option("Sin catálogo", "")); stopSelect.disabled = true;
  if (!commands.length) {
    $("#catalog-status").textContent = "Conecta tu cuenta para cargar los 12 comandos API y asignarlos. La prueba local de gestos funciona sin iniciar sesión.";
    const note = document.createElement("p"); note.className = "subtle-message"; note.textContent = "Pulsa “Conectar cuenta” para cargar el catálogo real y habilitar las asignaciones."; grid.replaceChildren(note);
    return;
  }
  const choices = commands.map((c) => ({ id: String(c.id_comando), name: `${c.nombre} · código ${c.codigo}` }));
  for (const key of GESTURE_KEYS) {
    const card = document.createElement("article"); card.className = "mapping-card";
    const title = document.createElement("strong"); title.textContent = engine.label(key);
    const status = document.createElement("small"); status.className = "gesture-map-status";
    status.textContent = verifiedGestures.has(key) ? "Verificado en modo local" : "Pendiente de prueba local (asignación disponible)";
    const label = document.createElement("label"); label.textContent = "Comando de API";
    const select = document.createElement("select"); select.setAttribute("aria-label", `Comando para ${engine.label(key)}`);
    const empty = new Option("Sin asignar", ""); select.add(empty);
    for (const choice of choices) select.add(new Option(choice.name, choice.id));
    select.value = String(suggestCommandId(key, commands) ?? ""); mappingSelects.set(key, select); gestureStatusElements.set(key, status);
    select.addEventListener("change", () => { refreshMappingOptions(); updateSafety(); }); label.append(select); card.append(title, status, label); grid.append(card);
  }
  stopSelect.replaceChildren(new Option("Selecciona DETENER del catálogo", ""));
  for (const choice of choices) stopSelect.add(new Option(choice.name, choice.id));
  stopSelect.value = String(findStopCommand(commands)?.id_comando ?? ""); stopSelect.disabled = false;
  stopSelect.addEventListener("change", () => { refreshMappingOptions(); updateSafety(); });
  refreshMappingOptions();
  $("#stop-verification").textContent = stopVerifiedLocally ? "DETENER verificado localmente" : "Prueba ambos puños en modo local antes de asignar DETENER";
  $("#catalog-status").textContent = `Catálogo real: ${commands.length} comandos. Encender y apagar sonido o LED usan el mismo comando API con estados distintos.`;
  updateSafety();
}

function renderApiCommandCatalog() {
  const grid = $("#api-command-grid"); grid.replaceChildren();
  const count = $("#api-command-count");
  count.textContent = commands.length === 12 ? "12 / 12 comandos" : `${commands.length} activos`;
  if (!commands.length) {
    grid.textContent = "";
    const empty = document.createElement("p"); empty.className = "subtle-message";
    empty.textContent = "No hay comandos activos para esta unidad."; grid.append(empty);
    return;
  }
  const rows = [...commands].sort((a, b) => Number(a.codigo) - Number(b.codigo));
  for (const command of rows) {
    const bindings = gestureBindingsForCommand(command);
    const card = document.createElement("article"); card.className = "api-command-card";
    const code = document.createElement("span"); code.className = "api-command-code"; code.textContent = `CÓDIGO ${command.codigo}`;
    const name = document.createElement("strong"); name.textContent = command.nombre;
    const gesture = document.createElement("small"); gesture.className = "api-command-gesture";
    gesture.textContent = bindings.length ? bindings.map((binding) => binding.label === binding.key ? engine.label(binding.key) : binding.label).join(" / ") : "Sin correspondencia configurada";
    const id = document.createElement("small"); id.className = "api-command-id"; id.textContent = `ID API ${command.id_comando}`;
    card.append(code, name, gesture, id); grid.append(card);
  }
}

async function loadCommandCatalog() {
  const id = Number($("#vehicle-id").value);
  if (!Number.isInteger(id) || id < 1) throw new Error("ID de vehículo inválido.");
  $("#api-command-status").textContent = `Consultando comandos de la unidad ${id}…`;
  const nextCommands = await api.getCommandsForDisplay(id);
  commands = nextCommands;
  vehicle = { id_vehiculo: id };
  renderApiCommandCatalog(); renderMapping();
  $("#api-command-status").textContent = commands.length === 12
    ? `Los 12 comandos activos de la unidad ${id} llegaron desde la API.`
    : `La API devolvió ${commands.length} comandos activos para la unidad ${id}; se muestran los que realmente reportó.`;
  $("#reload-catalog").disabled = false;
  log(`Catálogo consultado para la unidad ${id}: ${commands.length} movimientos activos.`, "api");
}

function refreshMappingOptions() {
  const selects = [...mappingSelects.values(), $("#stop-command")];
  const selectableForCommand = (id) => {
    const command = commands.find((item) => String(item.id_comando) === String(id));
    return ["ACTIVAR_SONIDO", "ENCENDER_LED"].includes(String(command?.nombre ?? "").toUpperCase());
  };
  for (const select of selects) {
    const current = select.value;
    const others = selects.filter((other) => other !== select && other.value);
    for (const option of select.options) {
      const selectedElsewhere = others.some((other) => other.value === option.value);
      option.disabled = Boolean(option.value && option.value !== current && selectedElsewhere && !selectableForCommand(option.value));
    }
  }
  const assigned = selects.map((select) => select.value).filter(Boolean);
  const distinct = new Set(assigned).size;
  const duplicateIds = [...new Set(assigned)].filter((id) => assigned.filter((value) => value === id).length > 1);
  const invalidDuplicate = duplicateIds.some((id) => !selectableForCommand(id));
  $("#catalog-status").textContent = `Catálogo API: ${commands.length} comandos activos · ${distinct}/12 IDs distintos asignados${invalidDuplicate ? " · hay comandos duplicados que deben corregirse" : ""}. Encender y apagar sonido o LED comparten su comando API con estados true/false.`;
  updateGestureVerification();
}

function verifyLocally(frame) {
  updateGestureFeedback(frame);
  if (!$("#local-mode").checked) return;
  if (frame?.bothFists) {
    if (!stopVerifiedLocally) {
      stopVerifiedLocally = true; $("#stop-command").disabled = false;
      $("#stop-verification").textContent = "DETENER verificado localmente";
      log("DETENER verificado: ambos puños detectados (prioridad inmediata).", "camera");
      updateSafety();
    }
    updateGestureVerification();
    return;
  }
  const key = frame && frame.handednessCertain && !frame.conflict ? frame.key : null;
  if (!key || !GESTURE_KEYS.includes(key)) { localCandidate = null; localCandidateSince = 0; return; }
  const now = performance.now();
  if (key !== localCandidate) { localCandidate = key; localCandidateSince = now; return; }
  if (now - localCandidateSince < CONFIG.stableGestureMs || verifiedGestures.has(key)) return;
  verifiedGestures.add(key);
  const status = gestureStatusElements.get(key);
  if (status) status.textContent = "Verificado en modo local · asignación habilitada";
  updateGestureVerification();
  log(`${engine.label(key)} verificado en modo local durante ${CONFIG.stableGestureMs} ms. Ya puedes asignar un comando del catálogo.`, "camera");
  updateSafety();
}

function renderMeasurements(frame) {
  const lines = (frame?.hands ?? []).map(({ side, measures }) => {
    if (!measures) return "";
    const fmt = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) : "—";
    const a = measures.wrist; const b = measures.landmark9;
    const angles = Object.entries(measures.fingerAngles).map(([name, angle]) => `${name} ${fmt(angle, 0)}°`).join(" · ");
    return `${side === "left" ? "Izq." : "Der."} · 0(${fmt(a.x)}, ${fmt(a.y)}, ${fmt(a.z)}) → 9(${fmt(b.x)}, ${fmt(b.y)}, ${fmt(b.z)}) · palma ${fmt(measures.yaw)} / ${fmt(measures.pitch)} rad · ${angles} · pinza ${fmt(measures.pinchRatio)}`;
  }).filter(Boolean);
  $("#hand-measurements").textContent = lines.join(" | ") || "Activa la cámara para observar x, y, z y medidas.";
}

async function loadVehicleAndCommands() {
  const id = Number($("#vehicle-id").value);
  if (!Number.isInteger(id) || id < 1) throw new Error("ID de vehículo inválido.");
  const [nextVehicle, nextCommands] = await Promise.all([api.getVehicle(id), api.getCommands(id)]);
  vehicle = nextVehicle; commands = nextCommands; apiError = false; service("api", "online", "API REST disponible");
  renderApiCommandCatalog(); renderMapping();
  $("#api-command-status").textContent = commands.length === 12
    ? `Los 12 comandos de la unidad ${id} llegaron desde la API con tu sesión.`
    : `La API devolvió ${commands.length} comandos activos para la unidad ${id}.`;
  $("#reload-catalog").disabled = false;
  $("#rest-request-detail").textContent = "Sin solicitudes para esta unidad.";
  $("#wss-summary").textContent = "Sin recibir"; $("#event-status").textContent = "Sin eventos";
  $("#wss-event-time").textContent = "Sin mensajes en esta conexión."; $("#wss-payload").textContent = "Sin mensajes.";
  log(`Vehículo ${id} validado; catálogo con ${commands.length} comandos.`, "api");
}

async function startCamera() {
  if (cameraStarting || camera.active) return; cameraStarting = true; $("#camera-start").disabled = true;
  try {
    service("camera", "checking", "Solicitando permiso…");
    await camera.start();
    $(".camera-stage").classList.add("is-live");
    service("camera", "checking", "Cargando detector de manos…");
    tracker = new HandTracker({ video: $("#camera-video"), canvas: $("#landmark-canvas"),
      onResult: (result) => {
        lastFrame = engine.detect(result); $("#hand-count").textContent = `${lastFrame.hands.length} / 2 manos`;
        const sideText = lastFrame.hands.map((hand) => hand.side === "left" ? "Mano izquierda" : "Mano derecha").join(" · ") || "Sin manos";
        if (sideText !== lastHandSides) { lastHandSides = sideText; $("#hand-sides").textContent = sideText; }
        $("#gesture-label").textContent = lastFrame.gesture;
        renderMeasurements(lastFrame); verifyLocally(lastFrame);
        controller.update(lastFrame); updateSafety();
      }, onError: (error) => { log(`Detector detenido: ${error.message}`, "error"); service("camera", "error", "Error del detector"); void controller.stop("Error del detector"); }
    });
    try { await tracker.initialize(); }
    catch (gpuError) { log(`Aceleración GPU no disponible (${gpuError.message}); intentando CPU.`, "info"); await tracker.initializeCpu(); }
    tracker.start(); service("camera", "online", "Activa · solo local");
    $("#camera-stop").disabled = false; $("#calibrate-button").disabled = false;
    log("Cámara activa; video e inferencia permanecen en este dispositivo.", "camera");
  } catch (error) {
    camera.stop(); tracker?.close(); tracker = null; $(".camera-stage").classList.remove("is-live");
    service("camera", "error", error.message.slice(0, 38)); log(error.message, "error");
  } finally { cameraStarting = false; $("#camera-start").disabled = camera.active; updateSafety(); }
}

async function stopCamera() {
  void controller.stop("Cámara cerrada"); tracker?.close(); tracker = null; camera.stop(); engine.calibration = null; lastFrame = null;
  $(".camera-stage").classList.remove("is-live"); $("#camera-start").disabled = false; $("#camera-stop").disabled = true;
  $("#calibrate-button").disabled = true; $("#calibrate-button").textContent = "Calibrar ambas manos"; setCalibrationStatus("Calibración pendiente · inicia la cámara, muestra ambas manos y pulsa “Calibrar ambas manos”.");
  $("#hand-count").textContent = "0 / 2 manos"; $("#hand-sides").textContent = "Sin manos"; lastHandSides = "Sin manos"; $("#gesture-label").textContent = "Esperando cámara";
  service("camera", "offline", "Sin iniciar"); updateSafety("Cámara cerrada. El envío está desarmado.");
}

bindTabs();
$("#stop-command").addEventListener("change", updateSafety);
$("#camera-start").addEventListener("click", startCamera); $("#camera-stop").addEventListener("click", stopCamera);
$("#calibrate-button").addEventListener("click", () => {
  if (!lastFrame?.bothHandsPresent || !lastFrame.hands.some((hand) => hand.side === "left") || !lastFrame.hands.some((hand) => hand.side === "right")) {
    const message = "Falta identificar las dos manos. Colócalas juntas frente a la cámara y vuelve a pulsar calibrar.";
    setCalibrationStatus(message, "error"); $("#safety-status").textContent = message; return;
  }
  const result = engine.calibrate(lastFrame.hands);
  setCalibrationStatus(result.ok ? "Calibrada · mano izquierda y mano derecha identificadas. Ya puedes probar los gestos." : result.message, result.ok ? "ready" : "error");
  $("#calibrate-button").textContent = result.ok ? "Recalibrar manos" : "Calibrar ambas manos";
  $("#safety-status").textContent = result.ok ? "Calibración completada. Ahora prueba los gestos en modo local." : result.message;
  log(result.message, result.ok ? "camera" : "error"); updateSafety();
});
$("#local-mode").addEventListener("change", () => { if ($( "#local-mode").checked) void controller.stop("Modo local activado"); updateSafety(); });
$("#physical-disconnected").addEventListener("change", () => { if (!physicalConfirmed()) void controller.stop("Confirmación de hardware retirada"); updateSafety(); });
$("#arm-button").addEventListener("click", () => {
  try {
    if (!engine.calibration) throw new Error("Calibra el centro con ambas manos antes de habilitar.");
    if (verifiedCommandCount() !== 12 || !stopVerifiedLocally) throw new Error("Verifica los 12 comandos del catálogo y DETENER en modo local.");
    if (GESTURE_KEYS.some((key) => !getMapping(key)) || !$("#stop-command").value) throw new Error("Asigna desde el catálogo API los gestos y DETENER.");
    const assigned = [...GESTURE_KEYS.map(getMapping), $("#stop-command").value];
    const duplicateIds = [...new Set(assigned)].filter((id) => assigned.filter((value) => value === id).length > 1);
    const validToggleDuplicates = duplicateIds.every((id) => ["ACTIVAR_SONIDO", "ENCENDER_LED"].includes(
      String(commands.find((item) => String(item.id_comando) === id)?.nombre ?? "").toUpperCase()));
    if (new Set(assigned).size !== 12 || !validToggleDuplicates) throw new Error("Asigna los 12 comandos reales del catálogo. Solo se comparte el ID de sonido o LED entre encender y apagar.");
    controller.start(); updateSafety("Envío habilitado. Los 12 comandos usan IDs del catálogo API; DETENER o pérdida de seguimiento desarma el control.");
    log("Control REST armado con 12 asignaciones del catálogo API.", "safety");
  }
  catch (error) { updateSafety(error.message); }
});
$("#stop-button").addEventListener("click", () => { void controller.stop("DETENER solicitado por el usuario"); });
async function checkApiConnection() {
  const button = $("#api-check");
  button.disabled = true; button.textContent = "Comprobando…";
  service("api", "checking", "Comprobando /health…");
  try {
    const health = await api.health();
    apiError = false;
    service("api", "online", health?.api ?? health?.status ?? "Disponible · /health");
    const db = health?.rds ?? health?.database ?? health?.db ?? health?.checks?.database;
    if (typeof db === "string" || typeof db === "boolean") {
      const databaseAvailable = db === true || ["ok", "available", "disponible"].includes(String(db).toLowerCase());
      service("rds", databaseAvailable ? "online" : "error", String(db));
    }
    button.textContent = "API conectada";
    log("Conexión pública con la API confirmada mediante GET /health; no se inició sesión.", "api");
    try { await loadCommandCatalog(); }
    catch (catalogError) { $("#api-command-status").textContent = `La API responde, pero el catálogo necesita sesión: ${catalogError.message}`; $("#api-command-count").textContent = "Inicia sesión para ver los comandos"; $("#catalog-status").textContent = "Conecta tu cuenta para cargar los 12 comandos API y asignarlos. La prueba local de gestos funciona sin iniciar sesión."; log(catalogError.message, "error"); }
  } catch (error) {
    apiError = true;
    const issue = apiErrorSummary(error);
    service("api", "error", issue.short);
    button.textContent = "Reintentar API"; button.title = issue.detail; log(issue.detail, "error");
  } finally { button.disabled = false; updateSafety(); }
}
$("#api-check").addEventListener("click", checkApiConnection);
$("#reload-catalog").addEventListener("click", async () => { try { await loadCommandCatalog(); } catch (error) { $("#api-command-status").textContent = error.message; $("#catalog-status").textContent = error.message; log(error.message, "error"); } });
$("#vehicle-id").addEventListener("change", async () => {
  try { await loadCommandCatalog(); }
  catch (error) { $("#api-command-status").textContent = error.message; $("#catalog-status").textContent = error.message; log(error.message, "error"); }
  await controller.stop("Cambio de unidad"); vehicle = null; commands = []; renderMapping(); $("#reload-catalog").disabled = false;
  suppressWsReconnect = true; ws.disconnect("Cambio de vehículo"); suppressWsReconnect = false;
  if (api.token) ws.connect(Number($("#vehicle-id").value), api.token);
  if (api.token) {
    try { await loadVehicleAndCommands(); } catch (error) { $("#catalog-status").textContent = error.message; log(error.message, "error"); updateSafety(); }
  }
});
$("#clear-log").addEventListener("click", () => $("#event-log").replaceChildren());

controller.addEventListener("state", (event) => {
  const { state, message, extra } = event.detail;
  if (state === "sending" || state === "stopping") restSending = true;
  if (["accepted", "stop-accepted", "disarmed", "error"].includes(state)) restSending = false;
  if (state === "accepted" || state === "stop-accepted") { apiError = false; service("api", "online", `REST aceptó HTTP ${extra?.status ?? "200"}`); }
  if (state === "error") { apiError = true; service("api", "error", message.slice(0, 42)); }
  if (state === "armed") { apiError = false; wssError = false; }
  if (extra?.commandId) {
    const command = commands.find((item) => Number(item.id_comando) === extra.commandId);
    const stateLabel = typeof extra.outputState === "boolean" ? (extra.outputState ? "ENCENDER" : "APAGAR") : null;
    $("#requested-command").textContent = command
      ? `${stateLabel ? `${stateLabel} · ` : ""}${command.nombre} · código ${command.codigo}`
      : `Comando ${extra.commandId}`;
    const requestDetails = [
      `Vehículo (ruta): ${extra.vehicleId ?? "sin dato"}`,
      `ID comando enviado: ${extra.commandId}`,
      ...(command ? [`Código del catálogo: ${command.codigo}`, `Nombre del catálogo: ${command.nombre}`] : []),
      ...(typeof extra.outputState === "boolean" ? [`estado_salida enviado: ${extra.outputState}`] : []),
      "Origen REST: WEB_CV",
      `Gesto: ${extra.gesture ?? "sin dato"}`,
      `Hora de solicitud local (cliente): ${extra.requestedAt ? new Date(extra.requestedAt).toLocaleString("es-MX") : "sin dato"}`,
    ];
    $("#rest-request-detail").textContent = requestDetails.join("\n");
  }
  $("#request-status").textContent = state === "accepted" ? `HTTP aceptado · ${message}` : state === "sending" ? `Solicitud en curso · ${message}` : message;
  $("#rest-summary").textContent = state === "accepted" || state === "stop-accepted"
    ? `HTTP ${extra?.status ?? "aceptado"}` : ({ sending: "Enviando comando", stopping: "Enviando DETENER", error: "Error" })[state] ?? state;
  $("#safety-status").textContent = message; log(message, state);
  updateSafety(message);
});
ws.addEventListener("state", (event) => {
  const { state, message } = event.detail; service("wss", state, message);
  const intentionalClose = /Cambio de vehículo|Sesión cerrada|Página cerrada/.test(message);
  if ((state === "offline" || state === "error") && !suppressWsReconnect && !stopped && !intentionalClose) {
    wssError = true;
    if (controller.armed) void controller.stop("WSS perdido · rearme manual requerido");
    const authRejected = /WSS cerrado \(1008\)/.test(message);
    if (authRejected) {
      service("wss", "error", "Sesión WSS vencida o sin permiso; vuelve a iniciar sesión");
    } else if (api.token) {
      clearTimeout(reconnectTimer);
      const delay = Math.min(1000 * (2 ** reconnectAttempts), 16000);
      reconnectAttempts += 1;
      reconnectTimer = setTimeout(() => ws.connect(vehicle?.id_vehiculo || Number($("#vehicle-id").value) || CONFIG.defaultVehicleId, api.token), delay);
    }
  }
  if (state === "online") { wssError = false; reconnectAttempts = 0; stopped = false; clearTimeout(reconnectTimer); }
  updateSafety();
});
ws.addEventListener("message", (event) => {
  const { payload, raw, isJson, receivedAt } = event.detail;
  const type = payload && typeof payload === "object" ? payload.tipo : null;
  const localTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "medium" }).format(new Date(receivedAt));
  $("#event-status").textContent = type ?? (isJson ? "JSON recibido" : "Mensaje no JSON");
  $("#wss-summary").textContent = type ?? (isJson ? "JSON recibido" : "Mensaje no JSON");
  $("#wss-event-time").textContent = `Recibido por este navegador: ${localTime}`;
  $("#wss-payload").textContent = raw;
  const command = payload && typeof payload === "object"
    ? commands.find((item) => Number(item.id_comando) === Number(payload.comando_id)) : null;
  const eventDetails = [type ?? (isJson ? "JSON" : "Mensaje")];
  if (command) eventDetails.push(command.nombre);
  else if (payload?.nombre) eventDetails.push(String(payload.nombre));
  if (payload?.codigo !== undefined && payload.codigo !== null) eventDetails.push(`código ${payload.codigo}`);
  if (payload?.origen) eventDetails.push(`origen ${payload.origen}`);
  if (payload?.texto) eventDetails.push(String(payload.texto));
  log(`WSS · ${eventDetails.join(" · ")} · ${localTime}`, "wss");
});
document.addEventListener("visibilitychange", () => { if (document.hidden && controller.armed) void controller.stop("Pestaña no visible"); });
window.addEventListener("pagehide", () => { stopped = true; clearTimeout(reconnectTimer); tracker?.close(); camera.stop(); ws.disconnect("Página cerrada"); controller.destroy(); });

async function init() {
  $("#vehicle-id").value = String(CONFIG.defaultVehicleId);
  service("wss", "offline", "Inicia sesión para conectar WSS");
  const browser = await checkBrowser();
  if (browser.supported) {
    $("#browser-support").textContent = `Navegador compatible · cámara: ${browser.permission}. Pulsa “Iniciar cámara” para solicitar permiso.`;
    service("camera", "offline", "Lista · falta iniciar");
  } else {
    const issue = browser.secure ? "API de cámara no disponible" : "Se requiere HTTPS o localhost";
    $("#browser-support").textContent = `No se puede usar la cámara: ${issue}.`;
    service("camera", "error", issue);
    $("#camera-start").disabled = true;
  }
  try { const health = await api.health(); apiError = false; service("api", "online", health?.api ?? health?.status ?? "Disponible · /health");
    const db = health?.rds ?? health?.database ?? health?.db ?? health?.checks?.database;
    if (typeof db === "string" || typeof db === "boolean") {
      const databaseAvailable = db === true || ["ok", "available", "disponible"].includes(String(db).toLowerCase());
      service("rds", databaseAvailable ? "online" : "error", String(db));
    }
    else service("rds", "unknown", "Sin verificar por separado");
    try { await loadCommandCatalog(); }
    catch (catalogError) { $("#api-command-status").textContent = `La API responde, pero el catálogo necesita sesión: ${catalogError.message}`; $("#api-command-count").textContent = "Inicia sesión para ver los comandos"; $("#catalog-status").textContent = "Conecta tu cuenta para cargar los 12 comandos API y asignarlos. La prueba local de gestos funciona sin iniciar sesión."; log(catalogError.message, "error"); }
  } catch (error) { const issue = apiErrorSummary(error); apiError = true; service("api", "error", issue.short); $("#api-check").title = issue.detail; service("rds", "unknown", "Sin verificar"); log(issue.detail, "error"); }
  updateSafety();
}

function logoutAccount() {
  void controller.stop("Sesión cerrada");
  ws.disconnect("Sesión cerrada");
  api.logout(); vehicle = null;
  $("#account-label").textContent = "Modo local";
  $("#account-open").textContent = "Conectar cuenta";
  service("wss", "offline", "Inicia sesión para conectar WSS");
  updateSafety("Sesión cerrada. La cámara y las pruebas locales siguen disponibles.");
}

$("#account-open").addEventListener("click", () => {
  if (api.token) { logoutAccount(); return; }
  $("#login-error").textContent = "";
  $("#login-dialog").showModal();
});
$("#login-dialog-close").addEventListener("click", () => $("#login-dialog").close());
$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("#login-submit"); submit.disabled = true; submit.textContent = "Conectando…";
  $("#login-error").textContent = "";
  try {
    const user = await api.login($("#login-email").value.trim(), $("#login-password").value);
    $("#account-label").textContent = user?.nombre ?? user?.correo ?? $("#login-email").value.trim();
    $("#account-open").textContent = "Cerrar sesión";
    await loadVehicleAndCommands();
    ws.connect(vehicle?.id_vehiculo ?? Number($("#vehicle-id").value) ?? CONFIG.defaultVehicleId, api.token);
    $("#login-dialog").close();
    log("Sesión autorizada; REST disponible y WSS conectando con la cuenta.", "safety");
  } catch (error) {
    $("#login-error").textContent = error.message;
    log(`No se pudo iniciar sesión: ${error.message}`, "error");
  } finally { submit.disabled = false; submit.textContent = "Conectar"; updateSafety(); }
});
void init();
