# Preparar y verificar el inicio local

## Opción recomendada: Live Server en VS Code

1. Abre en VS Code la carpeta `D:\Universidad ISC\semestre 8vo\IoT\vision_iot`.
2. Instala la extensión **Live Server** si todavía no está instalada.
3. Abre `index.html` y pulsa **Go Live** en la barra inferior. La configuración de `.vscode/settings.json` usa el puerto `5500`.
4. Abre `http://localhost:5500` en Edge, Chrome, Firefox o Safari actual.
5. En la tarjeta de **Cámara**, confirma que la comprobación indique navegador compatible. Pulsa **Iniciar cámara** y acepta el permiso del navegador cuando lo solicite.
6. Si el permiso se denegó anteriormente, abre el candado/controles del sitio junto a la dirección, cambia Cámara a **Permitir** y recarga. Cierra otras aplicaciones que estén usando la cámara.

El navegador no permite comprobar ni conceder permisos de cámara en nombre del usuario. `ui.js` detecta si el origen es seguro y si existen las APIs necesarias; al pulsar el botón, `camera.js` solicita el permiso y presenta mensajes distintos para permiso denegado, cámara ausente, ocupada o bloqueo de seguridad.

## Alternativa sin extensión

Abre PowerShell en la carpeta del proyecto y ejecuta:

```powershell
python -m http.server 5500 --bind 127.0.0.1
```

Luego visita `http://localhost:5500`. `localhost` es un origen seguro aceptado para la cámara. Para detener el servidor pulsa `Ctrl+C` en PowerShell.

## Comprobación del navegador y cámara

- La vista Cámara muestra el estado de compatibilidad y el estado del permiso que exponga el navegador (`granted`, `prompt` o `denied`). Algunos navegadores no revelan ese estado antes de solicitarlo; la aplicación explica esa limitación.
- La cámara debe aparecer como activa después de aceptar el diálogo del navegador. La inferencia y el dibujo de landmarks ocurren localmente.
- En caso de que el navegador indique que falta una API, actualiza el navegador y comprueba que estás usando `http://localhost:5500` o un sitio HTTPS. Una dirección HTTP servida desde una IP LAN no suele considerarse origen seguro.
- Prueba cámara primero con **Modo local** activado. No habilites envío REST para comprobar solo la cámara.
