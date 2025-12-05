# FIL - Prototipo ESP-NOW

Proyecto de experiencia interactiva con panel web y microcontroladores ESP32 comunicados por ESP-NOW.

La aplicacion web se ejecuta en la computadora y se comunica por USB con un ESP32 maestro. El maestro se comunica de forma inalambrica con los ESP32 esclavos usando ESP-NOW, evitando cableado entre los modulos fisicos.

## Documentacion principal

Leer primero:

- `GUIA_FUNCIONAMIENTO_ESP_NOW.md`

Ese archivo explica:

- Como fluye la informacion entre app, maestro y esclavos.
- Por que se usa ESP-NOW.
- Como obtener y registrar direcciones MAC.
- Como cargar el codigo maestro y esclavo.
- Como ejecutar la aplicacion web.
- Que comandos seriales usa el sistema.
- Que falta revisar antes de usar 9 nodos fisicos.

## Estructura

- `esp-now-game-prototype/`: aplicacion web Next.js.
- `esp-now-game-prototype/lib/arduino-code.ts`: codigos base para ESP32 maestro, ESP32 esclavo y lector de MAC.
- `CP210x_Windows_Drivers/`: drivers USB-Serial para Windows.
- `Direcciones_MAC.txt`: archivo para anotar las MAC del maestro y esclavos.

## Ejecucion rapida de la web

```bash
cd esp-now-game-prototype
npm install
npm run dev
```

Abrir:

```text
http://localhost:3000
```

Usar Chrome o Edge para poder conectar el ESP32 maestro mediante Web Serial.
