# Visión IoT · Práctica 5.1

Aplicación web independiente de visión por computadora. La cámara y el modelo MediaPipe se ejecutan en el navegador; la imagen no se carga a la API ni se guarda. Esta carpeta no incluye cambios al frontend Control, al backend ni a la base de datos.

## Alcance y seguridad

- Modo local activo y control desarmado al abrir.
- La cámara usa `getUserMedia` sin audio y requiere HTTPS o `localhost`.
- MediaPipe Tasks Vision está fijado en `1.2.3` y carga sus WASM desde la misma versión; el modelo oficial Hand Landmarker (`float16/1`) detecta hasta dos manos y dibuja sus 21 landmarks y conexiones en el Canvas. Si GPU no está disponible, se intenta CPU.
- Para permitir REST hay que iniciar sesión con una cuenta ya registrada, elegir vehículo, revisar el catálogo, asignar al menos un gesto, calibrar, conectar WSS, desactivar modo local y marcar la confirmación de hardware físicamente desconectado.
- Una pérdida de seguimiento, cierre/error WSS, error REST, ocultar la pestaña, cerrar cámara o pulsar DETENER desarma la salida. No se reintentan movimientos después de reconectar.
- REST usa timeout, valida estado HTTP y JSON, y limita el control a una orden activa. Si Fetch se aborta o vence el timeout, eso solo corta la espera del navegador: el servidor podría haber recibido la orden. Tras STOP se invalidan sus respuestas tardías y se requiere rearme manual.
- La interfaz distingue aceptación REST, evento recibido por WSS y ejecución física. La práctica no conecta el ESP ni afirma que el vehículo se haya movido.
- El canal de navegador usado es `wss://iotalis.duckdns.org/ws/cuenta/vehiculo/{id}`. Tras abrirlo, se envía `access_token` como primer mensaje JSON, según el contrato actual del backend; el token no va en la URL y WSS solo recibe/observa eventos.
- La interpretación por mano está disponible como función pura `interpretGestureCandidate`; `TemporalGestureFilter` separa estabilización de `CommandController`, cuya interfaz es `start()`, `update(frame)` y `stop(reason)`. `ApiClient.createCommandAdapter()` reutiliza el mismo contrato REST de movimiento.

## Contrato REST integrado

| Acción | Ruta | Método / datos |
| --- | --- | --- |
| Estado del API | `/health` | GET |
| Acceso | `/auth/token` | POST JSON `{ "correo": "…", "password": "…" }` |
| Validar identidad | `/auth/me` | GET con `Authorization: Bearer …` |
| Leer vehículo | `/vehiculos/{id}` | GET con Bearer |
| Leer catálogo | `/comandos/vehiculo/{id}` | GET con Bearer; la consulta anónima observada respondió HTTP 401 |
| Registrar movimiento | `/vehiculos/{id}/movimiento` | POST JSON `{ "comando_id": número, "origen": "WEB_CV" }` con Bearer; `estado_salida` booleano solo para sonido/LED |

La clave de acceso solo vive en memoria. Recarga/cierre de pestaña la elimina. Con una sesión autorizada, los 12 comandos se leen del catálogo de la API. La mano derecha controla el carrito con palma abierta, índice, dos dedos y tres dedos; la izquierda controla la pala con las mismas poses. El puño izquierdo apaga sonido y el puño derecho apaga LED mediante `estado_salida: false`; sus gestos de encendido usan el mismo ID real con `true`. Ambos puños priorizan DETENER. La interfaz muestra el significado del gesto y pide verificar las poses en local antes de habilitar el envío.

## Abrir localmente

La estructura de la sección 2.2 está creada: `index.html`, `css/styles.css`, `config.js`, y los módulos `js/app.js`, `js/camera.js`, `js/hand-tracker.js`, `js/gesture-engine.js`, `js/command-controller.js`, `js/api-client.js`, `js/ws-client.js` y `js/ui.js`.

En VS Code abre esta carpeta, instala **Live Server** si hace falta y pulsa **Go Live**. El proyecto está preparado para `http://localhost:5500` mediante `.vscode/settings.json`. Los pasos de compatibilidad, permisos y la alternativa con Python están en [`docs/INICIO_LOCAL.md`](docs/INICIO_LOCAL.md).

La guía para integrar después estos módulos con CONTROL, mantener una sola fuente activa y detener al cambiar está en [`docs/INTEGRACION_CONTROL.md`](docs/INTEGRACION_CONTROL.md). CONTROL no se modifica en esta práctica.

Alternativa desde esta carpeta:

```powershell
python -m http.server 8080
```

Abre `http://localhost:5500` con Live Server o `http://localhost:8080` con el servidor de Python. Para que REST funcione desde localhost, el backend debe permitir el origen exacto (esquema, host y puerto) en `CORS_ORIGINS` y reiniciar el servicio API. Esa configuración pertenece al backend y no se guarda en este repositorio.

## Publicación en la instancia AWS (IIS)

El frontend se publica como archivos estáticos bajo el mismo sitio HTTPS de Control, por ejemplo `https://controlwish.duckdns.org/vision_iot/`. Copia el contenido completo de esta carpeta (incluidas `css/` y `js/`) a un directorio virtual/directorio del sitio IIS. No copies los archivos dentro de la carpeta del API. El API actual ya incluye por defecto `https://controlwish.duckdns.org` en `CORS_ORIGINS`. Si se elige otro host, puerto o esquema, el backend debe permitir ese origen para que el navegador pueda usar REST; eso requiere ajustar el backend y reiniciar su servicio. No se cambió la configuración de tu EC2/IIS.

Las bibliotecas y el modelo se descargan desde CDN/Google al navegador, así que el equipo necesita acceso a esos recursos. El sitio y el modelo no se empaquetan ni incluyen credenciales privadas.

## Publicar en Vercel

El repositorio está preparado como sitio estático: Vercel debe usar **Other**, sin comando de build y con la carpeta raíz (`.`) como salida. `vercel.json` fija esa salida y añade encabezados básicos; no contiene secretos ni crea funciones o backend. `index.html`, `config.js`, `css/` y `js/` se publican como archivos estáticos.

1. Importa `RingdLugo/VisionWish` en Vercel y deja el directorio raíz como `.`.
2. Selecciona **Other** como Framework Preset, deja Build Command vacío y Output Directory en `.`; no agregues variables con contraseñas o tokens.
3. Despliega y abre la URL HTTPS. Da permiso de cámara al navegador y revisa que el modelo MediaPipe cargue.
4. Copia el origen exacto de producción, por ejemplo `https://nombre-del-proyecto.vercel.app`, a `CORS_ORIGINS` del backend AWS y reinicia su servicio. CORS solo permite el origen web; no reemplaza la autenticación.
5. Comprueba `/health`, el catálogo, REST, WSS y la consola del navegador desde esa URL. La API actual respondió HTTP 401 al consultar el catálogo sin sesión; no existe un endpoint público confirmado en esta práctica. Para leer y ejecutar movimientos se requiere el acceso que ya define el backend. WSS también necesita su token; no se simula una conexión.

Las URLs de vista previa de Vercel tienen orígenes distintos; si también se van a probar, el backend debe autorizar cada origen requerido. La publicación del frontend no cambia DNS, CORS, API, WSS ni RDS.

## Diseño responsive

El laboratorio ocupa el viewport dinámico con cuatro vistas seleccionables: Cámara, Control, Mapa y Eventos. En teléfono y horizontal los controles se reorganizan y reducen sus espacios; los registros se limitan a las entradas recientes para no crear barras de desplazamiento en la aplicación. Se puede cambiar de panel con toque/ratón o flechas izquierda/derecha del teclado.

## Verificación

Requiere Node.js 18 o posterior:

```powershell
npm test
```

Las pruebas unitarias cubren normalización/asignación de catálogo, centro de palma, calibración, inicio de sesión y cuerpo REST. Completa también la validación manual documentada en `docs/VALIDACION.md` con cámara real y red de la instancia.
