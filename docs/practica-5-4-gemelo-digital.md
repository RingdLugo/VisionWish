# Práctica 5.4 · Gemelo digital

El gemelo 3D se integra en la vista CONTROL. La malla representa la excavadora amarilla 970 TOP de las fotos: cabina clara, chasis superior amarillo, orugas oscuras, dos tramos de brazo y cucharón. La geometría está hecha con grupos de Three.js; no es una medición ni un modelo CAD de fabricación.

## Módulos

- `js/excavator-twin.js`: escena Three.js, cámara orbital, render adaptable y jerarquía de piezas.
- `assets/js/twin-motion.js`: movimiento acotado por delta de tiempo y límites visuales.
- `assets/js/twin-sync.js`: valida vehículo, tipo y comando de los eventos WSS y descarta duplicados.
- `assets/js/app/ControlApplication.js`: modos DEMO/REAL, controles, catálogo, menú y sincronización con el módulo de sensores, cámara y voz.
- `assets/css/twin.css`: visor, controles y desplazamiento adaptable.

## Modos

- **DEMO** inicia por defecto. Joysticks, cámara/gestos, sensores y voz permanecen locales; sus acciones pueden mover el gemelo, pero no envían órdenes al carrito.
- **REAL** habilita el envío desde CONTROL solo con WSS conectado. Las demás fuentes quedan desarmadas al cambiar de modo y deben habilitarse desde su propio panel. El gemelo se mueve al recibir eventos WSS válidos del vehículo seleccionado.
- El contrato WSS actual de `movimiento_individual` incluye `vehiculo_id`, `comando_id`, `codigo`, `nombre`, `origen` y `marca_temporal`; no incluye posición medida ni duración. Por eso el visor declara **pose estimada**. Los eventos `demo_movimiento` sí aportan `duracion_ms` y usan ese tiempo para animar el paso.
- `DETENER` pone en pausa el movimiento estimado. Restablecer la cámara solo cambia el punto de vista; no manda órdenes al carrito.

## Referencias y calibración pendiente

Las fotos compartidas muestran el juguete de frente, ambos lados y desde arriba. La imagen comercial sugiere aproximadamente 6.5 × 4.5 × 8 cm, pero esa dimensión pertenece al anuncio y no se tomó con una regla sobre la unidad de la usuaria. No se usa como escala verificada. Faltan mediciones directas de largo, ancho, alto, cabina, orugas y distancias entre pasadores para ajustar escala y pivotes.

Las velocidades angulares y lineales de la animación son parámetros visuales provisionales. No son lecturas ni calibraciones del motor. El evento WSS que publica el servidor informa que la orden fue procesada; por sí solo no demuestra que el hardware ejecutó el movimiento.

## Dependencia

Three.js y `OrbitControls` se cargan como módulos ES desde jsDelivr (`three@0.180.0`). El import map está en `index.html`; se requiere acceso a esa CDN para cargar el visor.
