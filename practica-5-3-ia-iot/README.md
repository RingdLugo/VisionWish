# Práctica 5.3 · Pestaña Voz IA dentro de Visión

Módulo de voz mostrado dentro de la página principal de Visión, en la pestaña **Voz IA** junto a Sensores, Cámara, Control, Mapa y Eventos. La interfaz se carga integrada y comparte la sesión y unidad seleccionadas en Visión. El código del módulo conserva su carpeta para mantener separada la práctica 5.3; no necesita abrirse como otra página. Captura audio, pide una propuesta al servicio auxiliar y requiere confirmación antes de usar el contrato REST ya existente. La API auxiliar **no envía movimientos**. El vehículo físico debe permanecer desconectado.

## Flujo y contratos conocidos

- Inicio de sesión del usuario: `POST https://iotalis.duckdns.org/auth/token` con `{ "correo": "…", "password": "…" }`; la sesión se mantiene solo en memoria.
- Catálogo: `GET /comandos/vehiculo/{id}` con `Authorization: Bearer …`.
- Validación de sesión que realiza el servicio auxiliar: `GET /auth/me` con el mismo Bearer.
- Envío de un movimiento confirmado: `POST /vehiculos/{id}/movimiento` con `{ "comando_id": número, "origen": "WEB_CV" }`, el valor de origen confirmado por la aplicación Visión existente. La IA auxiliar nunca llama esta ruta.
- WSS: `wss://iotalis.duckdns.org/ws/cuenta/vehiculo/{id}`. El navegador manda `{ "access_token": "…" }` como primer mensaje después de abrir la conexión.
- Nueva ruta auxiliar (solo interpreta): `POST /voice/interpret`, audio multipart, proveedor y vehículo. Devuelve `valido`, `transcripcion`, `codigo` y `duracion_ms`; no invoca las APIs de movimientos.

La API del navegador valida el nombre propuesto contra el catálogo real antes de mostrar Confirmar. La persona debe confirmar cada propuesta vigente. El botón **DETENER** va directo a REST y no consulta IA. Una orden confirmada produce un pulso simulado de 500–1000 ms y después manda DETENER; REST/WSS no comprueban ejecución física. Los fallos, la pérdida WSS y los errores de proveedor invalidan la propuesta y desarman.

Los comandos que comparten código para encender/apagar (sonido y LED) solo se aceptan si la transcripción contiene claramente «enciende/activa» o «apaga/desactiva». El estado se envía en `estado_salida`; las frases ambiguas se rechazan.

## Ejecutar en local

1. Abre `frontend/` con Live Server en `http://127.0.0.1:5500`.
2. Crea un entorno para el servicio auxiliar (Python 3.11 o posterior recomendado):

   ```powershell
   cd backend
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   Copy-Item .env.example .env
   ```

3. En `.env` agrega una clave del proveedor elegido y el nombre de un modelo vigente. La clave solo vive en el backend.
4. Instala FFmpeg/`ffprobe` para comprobar la duración de WebM, Ogg, MP4 o MP3. WAV se valida sin `ffprobe`.
5. Inicia el servicio:

   ```powershell
   uvicorn main:app --host 127.0.0.1 --port 8001
   ```

6. Abre `http://127.0.0.1:8001/docs` para ver y probar el contrato auxiliar. El navegador también requiere que AWS permita el origen exacto de Live Server en su CORS para acceder a login, catálogo, REST y WSS.

Si no tienes micrófono disponible, abre **Sin micrófono** y usa la frase de texto de prueba. Esa opción funciona solo en modo local y no llama a IA, REST ni WSS.

## Proveedores de IA

- **Gemini** acepta audio junto con instrucciones y respuesta JSON. Selecciona en AI Studio un modelo que admita audio y JSON en tu cuenta, y configura `GEMINI_API_KEY` y `GEMINI_MODEL`.
- **Groq** usa Whisper para transcribir en español y un modelo de chat compatible con JSON. Configura `GROQ_API_KEY`, `GROQ_STT_MODEL` y `GROQ_CHAT_MODEL`.
- Usa una cuenta/plan que muestre cuota gratuita disponible y no habilites facturación para esta práctica. Las cuotas, modelos y disponibilidad cambian; un HTTP 429 se muestra como cuota agotada y la app no cambia a un plan de pago. La llamada a AWS/EC2 puede tener costos independientes.
- El usuario recibe aviso de que su audio se envía al proveedor seleccionado. No se guarda audio como archivo permanente; el temporal de `ffprobe` se elimina al terminar.

Referencias oficiales que conviene revisar antes de elegir el modelo: [Gemini audio](https://ai.google.dev/gemini-api/docs/audio), [precios y nivel gratuito de Gemini](https://ai.google.dev/gemini-api/docs/pricing), [Groq Speech to Text](https://console.groq.com/docs/speech-to-text), [límites de Groq](https://console.groq.com/docs/rate-limits), [modelos de Groq](https://console.groq.com/docs/models).

## Publicar

- La página principal incluye esta sección dentro de su pestaña **Voz IA**. El frontend se publica junto con el resto de Visión en Vercel.
- El servicio de IA auxiliar **no queda publicado automáticamente** con Vercel: debe instalarse en el servidor HTTPS permitido para la actividad antes de que la interpretación de audio pueda funcionar desde el teléfono.
- En Vercel, la política permite micrófono y carga en iframe solo dentro del mismo sitio. La pestaña integrada solicita el permiso del micrófono al iniciar la grabación.
- Antes de publicar, cambia `voiceApiBaseUrl` en `frontend/config.js` por la URL HTTPS del proxy inverso que exponga la API auxiliar. No expongas el puerto 8001 directamente. Agrega el origen exacto de Pages a `VOICE_CORS_ORIGINS` del servicio auxiliar y al CORS de las 21 APIs existentes cuando corresponda; aquí no se altera la configuración de AWS.
- Ejecuta FastAPI detrás del proxy HTTPS existente. No publiques `.env`, claves Gemini/Groq, contraseñas ni tokens. Configura límite de peticiones también en el proxy: el contador en memoria de este ejemplo es solo local por proceso.
- Un sitio bajo `https://ringdlugo.github.io/VisionWish/...` comparte el origen `https://ringdlugo.github.io`; el camino de la página no forma parte del origen CORS.

## Validación desde Postman

1. Abre una solicitud **WebSocket** a `wss://iotalis.duckdns.org/ws/vehiculo/1` (o la ruta WSS de cuenta documentada arriba, según el tipo de sesión que quieras validar).
2. Si usas la ruta de cuenta, envía el JSON de autenticación como primer mensaje: `{"access_token":"TOKEN_DE_LA_SESION"}`. No pegues ni guardes el token en el repositorio.
3. Mantén Postman conectado, inicia sesión en esta práctica, consulta el catálogo y arma el envío con hardware desconectado.
4. Graba una orden, revisa la propuesta y confirma. Postman debe recibir el evento que emita el backend; «conectado» por sí solo solo valida la sesión.
5. Compara `vehiculo_id`, `comando_id`/`codigo` y hora cuando esos campos vengan en el evento. El evento WSS no prueba ejecución física.

## Publicar la página dentro de Visión

La práctica 5.3 se abre desde la pestaña Voz IA de la página principal. El frontend no puede interpretar audio con IA en la URL pública hasta que el servicio auxiliar esté desplegado por HTTPS y `voiceApiBaseUrl` apunte a esa URL.

## Estructura

```text
frontend/
  index.html
  config.js
  css/styles.css
  js/{app,audio-manager,ai-client,command-controller,api-client,ws-client,ui}.js
backend/
  main.py
  providers.py
  schemas.py
  requirements.txt
  .env.example
```

La integración posterior con CONTROL debe reutilizar su adaptador REST y arbitrar una sola fuente activa (voz, visión, sensores o joystick), enviar STOP al cambiar y no modificar las prácticas anteriores.
