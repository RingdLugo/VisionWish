# Integración posterior con CONTROL

Esta guía propone cómo incorporar Visión IoT al frontend CONTROL sin modificarlo en esta práctica. Los módulos CV entregan candidatos; la interfaz que integre ambos proyectos debe escoger una sola fuente activa y pasar sus órdenes por la capa de comandos compartida.

## Módulos CV

- `js/gesture-engine.js` exporta `interpretGestureCandidate({ landmarks, handedness, config, calibration, previousDirection })`. `handedness` debe ser la lateralidad ya normalizada (`left` o `right`). La función no modifica los argumentos ni conserva estado. Para desplazamientos de la mano izquierda recibe la calibración neutral; devuelve `key`, medidas, ambigüedad y `nextDirection`.
- `GestureEngine` adapta los resultados de MediaPipe y mantiene la calibración visual de esta aplicación. Un integrador puede llamar la función pura directamente si su pipeline ya resuelve lateralidad y calibración.
- `TemporalGestureFilter` en `js/command-controller.js` estabiliza candidatos y reporta pérdida de seguimiento. No envía órdenes ni consulta el DOM.
- `CommandController` recibe `commandAdapter`, `getCommandId`, `getStopCommandId` y `getReady`. Su API pública es `start()`, `update(frame)` y `stop(reason)`. `stop()` invalida la orden pendiente e intenta STOP si estaba armado; después hace falta llamar `start()` de forma explícita.
- `ApiClient.createCommandAdapter(getVehicleId)` implementa el adaptador fino y reutiliza `sendMovement`; ruta, método, autenticación y JSON siguen definidos en un único lugar, `js/api-client.js`.

## Catálogo de 12 comandos

Al iniciar sesión, `ApiClient` consulta `/comandos/vehiculo/{id}` y usa el `id_comando` real de cada fila al enviar por POST. Para el catálogo del CONTROL de 12 elementos, la asignación es: mano izquierda arriba/abajo/izquierda/derecha → AVANZAR/RETROCEDER/GIRAR_IZQUIERDA/GIRAR_DERECHA; mano derecha palma/puño/índice/dos dedos → SUBIR_PALA/BAJAR_PALA/PALA_IZQUIERDA/PALA_DERECHA; pinza/tres dedos/solo meñique → ACTIVAR_SONIDO/ACTIVAR_MODO/ENCENDER_LED; ambos puños → DETENER. Los nombres sirven solo para sugerir la fila equivalente del catálogo. El navegador no inventa IDs ni códigos: cada ID sugerido se carga de la API y el operador revisa la asignación.

El envío solo se habilita tras verificar localmente los 11 gestos individuales y DETENER y asignar 12 IDs distintos del catálogo. Si el vehículo no entrega todas esas filas activas, no se puede armar el control. Comprueba cada pose con la cámara y mantén la mano izquierda neutral al comprobar una pose de la derecha, para que la prioridad de desplazamiento no la oculte.

Ejemplo del cableado de módulos, no de la interfaz CONTROL:

```js
const adapter = apiClient.createCommandAdapter(() => vehicle.id_vehiculo);
const cvCommands = new CommandController({
  commandAdapter: adapter,
  getCommandId: (gestureKey) => gestureMap.get(gestureKey),
  getStopCommandId: () => stopCommandId,
  getReady: () => sessionReady && websocketOpen && hardwareDisconnected,
});

// Por cada resultado nuevo de cámara:
cvCommands.update(frame);

// Para habilitar o salir de CV:
cvCommands.start();
await cvCommands.stop("Cambio de fuente");
```

## Fuente exclusiva y cambio desde joystick

CONTROL debe conservar su joystick y añadir un selector de fuente (`JOYSTICK` o `CV`) en una capa de arbitraje de la interfaz. El arbitraje debe ser único para ambos módulos:

1. Al iniciar, activar solo el joystick existente; CV queda detenido y desarmado.
2. Al solicitar un cambio, bloquear entradas de ambas fuentes, enviar STOP mediante el mecanismo REST existente de CONTROL y esperar a que la solicitud termine. Un timeout no prueba que el servidor haya cancelado una orden.
3. Detener/desarmar la fuente anterior. Para salir de CV, llamar `await cvCommands.stop("Cambio de fuente")`; para salir del joystick, usar su acción STOP existente.
4. Solo después del STOP y de la confirmación explícita del usuario, activar la fuente nueva. No reanudar una fuente automáticamente tras reconectar WSS o REST.
5. El arbitraje acepta entradas solo de la fuente seleccionada. Si hay cambio de vehículo, pérdida WSS, pérdida de seguimiento o error REST, bloquear ambas fuentes y exigir selección/rearme manual.

La interfaz CONTROL deberá proveer el adaptador sobre su cliente REST actual, o reutilizar el de este módulo si ambos frontends comparten la instancia `ApiClient`. No copies en el código CV la ruta de movimiento ni el cuerpo JSON. Mantén intacto el contrato actual y no envíes movimientos CV y joystick al mismo tiempo.

## Alcance de seguridad

REST aceptado y WSS recibido describen estados del backend/canal. No confirman ejecución del vehículo. Una integración física futura requiere watchdog independiente en el dispositivo/backend; no debe depender del navegador para detener motores.
