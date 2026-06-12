# Mockup Cinta Tetris

Mockup interactivo en Node.js de una instalación física inspirada en Tetris.

## Concepto

- **Pantalla 48"** al fondo muestra un tablero Tetris con gravedad invertida (las piezas suben desde abajo).
- **Cinta transportadora** con 3 carriles conecta la zona de colocación con la pantalla.
- Los objetos físicos (tetrominós) se colocan al inicio de la cinta y avanzan hacia la pantalla.
- Al llegar al final, **caen en un recipiente** y aparecen automáticamente en la base de la pantalla, subiendo hasta encajar.

## Instalación

```bash
npm install
npm start
```

Abre [http://localhost:3000](http://localhost:3000)

## Controles

| Acción | Control |
|--------|---------|
| Colocar pieza en carril 1/2/3 | Botones o teclas `1`, `2`, `3` |
| Iniciar / pausar cinta | Botón o barra espaciadora |
| Cambiar pieza siguiente | Botón "Siguiente pieza" |
| Velocidad de cinta | Slider |

## Estructura

```
server.js          → Servidor Express
public/
  index.html       → UI
  style.css        → Estilos
  app.js           → Simulación y renderizado (Canvas)
```

## Próximos pasos (hardware real)

- Sensores en cada carril para detectar colocación de objetos físicos
- Motor de cinta con control PWM
- Sensor de presencia en el recipiente para disparar el evento de transferencia
- API WebSocket para conectar sensores con la pantalla
