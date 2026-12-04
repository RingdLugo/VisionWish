# Lista de verificación de la práctica

| Prueba | Resultado | Evidencia / observación |
| --- | --- | --- |
| Video local con Canvas alineado | Pendiente | Confirmar los 21 landmarks por mano en ambas manos, escala y coincidencia del espejo, vertical y horizontal. |
| Etiquetas de lateralidad y leyenda | Pendiente | Comparar ambas manos reales con sus etiquetas izquierda/derecha y colores; comprobar la inversión por espejo. |
| Gesto, comando, HTTP y último WSS | Pendiente | Ver el estado de cada fase y hora de evento en Eventos. |
| Foco por teclado y DETENER | Pendiente | Recorrer controles con Tab; activar DETENER con Enter/Espacio. |
| Inicio local sin cámara ni envío | Pendiente | Debe iniciar desarmado y en modo local. |
| Permitir cámara y detectar ambas manos | Pendiente | La imagen y 21 puntos se quedan en el navegador. |
| Denegar cámara / cerrar cámara | Pendiente | Debe mostrar estado y desarmar. |
| Calibrar y comprobar neutral/direcciones | Pendiente | Ajustar umbral con iluminación y distancia reales. |
| Revisión de lateralidad y gestos de mano derecha | Pendiente | Probar mano izquierda/derecha y varias posiciones. |
| Ambigüedad o pérdida de seguimiento | Pendiente | Tras 200 ms debe desarmar; comprobar tras iniciar salida. |
| Ambos puños | Pendiente | Debe priorizar DETENER. |
| Login/catálogo/vehículo por REST | Pendiente | Requiere cuenta existente y API accesible. |
| Error HTTP / timeout | Pendiente | No debe reintentar automáticamente. |
| WSS cae durante control | Pendiente | Debe desarmar y reintentar conexión con espera limitada. |
| Vista en móvil vertical/horizontal | Pendiente | Verificar en navegadores reales; la app no debe cortar paneles. |
| Hardware físico | No participa | No conectar el ESP/motores durante esta práctica. |

## Matriz inicial de interpretación

| Mano / gesto | Interpretación | Destino |
| --- | --- | --- |
| Izquierda, desplazamiento relativo al centro | Adelante, atrás, izquierda o derecha | Selección manual del comando del catálogo |
| Derecha, palma abierta | SUBIR_PALA | ID consultado al catálogo API |
| Derecha, puño (con izquierda neutral) | BAJAR_PALA | ID consultado al catálogo API |
| Derecha, índice | PALA_IZQUIERDA | ID consultado al catálogo API |
| Derecha, dos dedos | PALA_DERECHA | ID consultado al catálogo API |
| Derecha, pinza | ACTIVAR_SONIDO | ID consultado al catálogo API |
| Derecha, tres dedos | ACTIVAR_MODO | ID consultado al catálogo API |
| Derecha, solo meñique | ENCENDER_LED | ID consultado al catálogo API |
| Ambas manos en puño | DETENER prioritario | Comando DETENER del catálogo si existe |
| Mano ausente/lateralidad incierta | Sin comando y desarmado | Ninguno |

La aplicación sugiere estas correspondencias para cubrir los 12 comandos, pero no las considera verificadas hasta que cada pose se mantiene frente a la cámara en modo local. Los IDs y códigos se leen del catálogo de la API; revisa las sugerencias antes de habilitar envío.

## Comprobación independiente REST y WebSocket (sección 8)

Mantén desconectado el ESP8266/motores durante toda la comprobación. El endpoint de navegador es `wss://iotalis.duckdns.org/ws/cuenta/vehiculo/{id}`; sustituye `{id}` por la misma unidad de la app. Inicia sesión y envía como primer mensaje `{"access_token":"<token de /auth/token>"}`. El token no va en la URL. `/ws/vehiculo/{id}` es el canal de dispositivo y no es el endpoint de esta aplicación de navegador.

1. Inicia sesión en la aplicación, carga el vehículo y su catálogo, verifica en local los gestos, calibra ambas manos y asigna cada gesto a un comando real. Deja el hardware desconectado y habilita el envío solo para esta comprobación.
2. En Postman selecciona **New → WebSocket**, pega la URL WSS de navegador del mismo ID y pulsa **Connect**. Después envía el primer mensaje JSON de autenticación indicado arriba. Registra el handshake y los eventos que emita el servidor.
3. En la aplicación conecta la misma unidad por WSS. Comprueba el estado conectado. No confundas el handshake ni un evento WSS con una respuesta REST o confirmación física.
4. Haz un gesto estable ya asignado. En Eventos revisa la solicitud REST: ID del vehículo en la ruta, ID del comando enviado, código/nombre del catálogo cuando existan, hora local de solicitud y estado HTTP. Compara con el payload íntegro que llega por WSS a la aplicación y con el mensaje recibido en Postman.
5. Regresa a neutral antes de repetir. Hazlo con cada gesto asignado y finalmente prueba DETENER (ambos puños o botón). Anota solo los campos realmente presentes; la hora de recepción que muestra el navegador es local y no sustituye una hora del servidor.
6. Si REST acepta pero no llega evento, si Postman y la aplicación reciben distintos payloads, o si vehículo/ID/código/tipo/hora difieren, anota la discrepancia. Un HTTP 2xx indica aceptación del backend; un mensaje WSS solo confirma que ese evento llegó al cliente. Ninguno confirma que el vehículo ejecutó físicamente el movimiento.

| Gesto | HTTP / resultado | Datos REST (vehículo, ID/código) | WSS en aplicación | WSS en Postman | Discrepancia / hora observada |
| --- | --- | --- | --- | --- | --- |
| Izquierda · adelante |  |  |  |  |  |
| Izquierda · atrás |  |  |  |  |  |
| Izquierda · izquierda |  |  |  |  |  |
| Izquierda · derecha |  |  |  |  |  |
| Derecha · palma abierta |  |  |  |  |  |
| Derecha · puño |  |  |  |  |  |
| Derecha · índice |  |  |  |  |  |
| Derecha · dos dedos |  |  |  |  |  |
| Derecha · pinza |  |  |  |  |  |
| Derecha · tres dedos |  |  |  |  |  |
| Derecha · solo meñique |  |  |  |  |  |
| DETENER |  |  |  |  |  |

## Matriz de validación con sensores del teléfono (5.2 Electrónica sensorial)

| Movimiento del teléfono | Acción de la excavadora (API) | Sensor / Variable | HTTP / resultado | Datos REST (`vehiculo`, `comando_id`, `codigo`, `origen`) | WSS en aplicación | WSS en cliente independiente | Discrepancia / hora observada |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Inclinar hacia adelante | `AVANZAR` | Beta (β) |  |  |  |  |  |
| Inclinar hacia atrás | `RETROCEDER` | Beta (β) |  |  |  |  |  |
| Inclinar a la izquierda | `GIRAR_IZQUIERDA` | Gamma (γ) |  |  |  |  |  |
| Inclinar a la derecha | `GIRAR_DERECHA` | Gamma (γ) |  |  |  |  |  |
| Rotar a la izquierda (eje horizontal) | `PALA_IZQUIERDA` (Girar cabina izquierda) | Alpha (α) |  |  |  |  |  |
| Rotar a la derecha (eje horizontal) | `PALA_DERECHA` (Girar cabina derecha) | Alpha (α) |  |  |  |  |  |
| Sacudir hacia arriba | `SUBIR_PALA` | Acelerómetro (↑) |  |  |  |  |  |
| Sacudir hacia abajo | `BAJAR_PALA` | Acelerómetro (↓) |  |  |  |  |  |
| Regresar a la posición neutral | `DETENER` | — |  |  |  |  |  |
| Pérdida de sensores / conflicto de ejes | `DETENER` + desarme | Watchdog / conflicto |  |  |  |  |  |
