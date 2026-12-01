import test from "node:test";
import assert from "node:assert/strict";
import { ApiClient } from "../api-client.js";

test("login usa el contrato correo/password y valida /auth/me", async () => {
  const calls = [];
  const client = new ApiClient({ baseUrl: "https://api.example.test", fetcher: async (url, options) => {
    calls.push({ path: new URL(url).pathname, options });
    if (new URL(url).pathname === "/auth/token") return new Response(JSON.stringify({ access_token: "temporary", token_type: "bearer" }), { status: 200 });
    return new Response(JSON.stringify({ correo: "demo@example.test", rol: "USUARIO" }), { status: 200 });
  } });
  const user = await client.login("demo@example.test", "secret");
  assert.equal(user.rol, "USUARIO");
  assert.deepEqual(JSON.parse(calls[0].options.body), { correo: "demo@example.test", password: "secret" });
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.equal(calls[1].options.headers.Authorization, "Bearer temporary");
  client.logout(); assert.equal(client.token, null);
});

test("movimiento manda solo comando_id y origen WEB_CV", async () => {
  let request;
  const client = new ApiClient({ baseUrl: "https://api.example.test", fetcher: async (url, options) => { request = { path: new URL(url).pathname, options }; return new Response("{}", { status: 200 }); } });
  client.token = "in-memory";
  const result = await client.sendMovement(1, 13);
  assert.equal(request.path, "/vehiculos/1/movimiento");
  assert.deepEqual(JSON.parse(request.options.body), { comando_id: 13, origen: "WEB_CV" });
  assert.equal(client.lastStatusCode, 200);
  assert.deepEqual(result, { data: {}, status: 200 });
});

test("apagado usa el mismo comando real y estado_salida false", async () => {
  let request;
  const client = new ApiClient({ baseUrl: "https://api.example.test", fetcher: async (url, options) => {
    request = { path: new URL(url).pathname, options }; return new Response("{}", { status: 200 });
  } });
  client.token = "in-memory";
  await client.sendMovement(1, 36, undefined, false);
  assert.deepEqual(JSON.parse(request.options.body), { comando_id: 36, origen: "WEB_CV", estado_salida: false });
});

test("catálogo sin token consulta únicamente la ruta real documentada", async () => {
  let request;
  const client = new ApiClient({ baseUrl: "https://api.example.test", fetcher: async (url, options) => {
    request = { path: new URL(url).pathname, options };
    return new Response(JSON.stringify([{ id_comando: 14, codigo: 1, nombre: "AVANZAR" }]), { status: 200 });
  } });
  const commands = await client.getCommandsForDisplay(1);
  assert.equal(request.path, "/comandos/vehiculo/1");
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(commands.map(({ nombre }) => nombre), ["AVANZAR"]);
});

test("adaptador de comandos reutiliza el mismo cliente REST y contrato de movimiento", async () => {
  let request;
  const client = new ApiClient({ baseUrl: "https://api.example.test", fetcher: async (url, options) => {
    request = { path: new URL(url).pathname, options }; return new Response("{}", { status: 200 });
  } });
  const adapter = client.createCommandAdapter(() => 22);
  await adapter.send(31);
  assert.equal(adapter.getVehicleId(), 22);
  assert.equal(request.path, "/vehiculos/22/movimiento");
  assert.deepEqual(JSON.parse(request.options.body), { comando_id: 31, origen: "WEB_CV" });
});
