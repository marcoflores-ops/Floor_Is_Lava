# Guia de funcionamiento ESP-NOW

Este proyecto usa una aplicacion web como panel de juego y una red de microcontroladores ESP32 comunicados por ESP-NOW. La idea principal es evitar cableado entre modulos: solo el ESP32 maestro se conecta por USB a la computadora; los ESP32 esclavos se alimentan por separado y se comunican de forma inalambrica con el maestro.

## Resumen del sistema

El sistema tiene tres partes:

1. Aplicacion web
   - Carpeta: `esp-now-game-prototype/`
   - Muestra el panel de control, el temporizador, el puntaje y la matriz de nodos.
   - Se comunica con el ESP32 maestro usando Web Serial por USB.

2. ESP32 maestro
   - Se conecta a la computadora por USB.
   - Recibe comandos desde la app web por puerto serial.
   - Envia esos comandos a los ESP32 esclavos usando ESP-NOW.
   - Recibe respuestas de los esclavos por ESP-NOW.
   - Devuelve los eventos a la app web por puerto serial.

3. ESP32 esclavos
   - No necesitan cable USB hacia la computadora durante la operacion normal.
   - Cada esclavo representa un modulo fisico del juego.
   - Reciben la orden de activarse desde el maestro.
   - Encienden su LED o salida local.
   - Cuando el jugador presiona el boton/sensor del modulo, envian el evento de regreso al maestro.

## Flujo de datos

El flujo completo es:

```text
App web -> USB Serial -> ESP32 maestro -> ESP-NOW -> ESP32 esclavo
ESP32 esclavo -> ESP-NOW -> ESP32 maestro -> USB Serial -> App web
```

Cuando inicia una partida:

1. La app elige un nodo al azar.
2. La app manda por USB al maestro un texto con este formato:

```text
ACTIVATE:1
```

3. El maestro interpreta el numero despues de `ACTIVATE:`.
4. El maestro envia por ESP-NOW un paquete al esclavo correspondiente.
5. El esclavo recibe el paquete, se marca como activo y enciende su LED.
6. El jugador presiona el boton o sensor del modulo activo.
7. El esclavo envia al maestro un paquete con su ID y estado de presion.
8. El maestro reporta a la app:

```text
PRESSED:1
```

9. La app suma un punto y activa otro nodo.

## Por que se usa ESP-NOW

ESP-NOW permite que placas ESP32 se comuniquen directamente entre si sin depender de un router WiFi. Para este proyecto es util porque:

- Evita cablear cada modulo hasta la computadora.
- Reduce el cableado fisico del montaje.
- Permite que los esclavos esten distribuidos en el espacio.
- La comunicacion es rapida y suficiente para botones/sensores de juego.
- El maestro concentra toda la comunicacion con la app web.

Importante: ESP-NOW usa las direcciones MAC de las placas. Por eso antes de cargar el firmware final hay que identificar la MAC de cada ESP32 y copiarla en el codigo correspondiente.

## Archivos importantes del proyecto

- `esp-now-game-prototype/`: aplicacion web del panel.
- `esp-now-game-prototype/components/game-dashboard.tsx`: logica principal del juego y comunicacion Web Serial.
- `esp-now-game-prototype/lib/arduino-code.ts`: contiene los ejemplos de codigo para maestro, esclavo y lectura de MAC.
- `Direcciones_MAC.txt`: archivo previsto para anotar las direcciones MAC de las placas.
- `CP210x_Windows_Drivers/`: drivers USB-Serial para placas que usan chip CP210x.

## Requisitos de software

Para la aplicacion web:

- Node.js instalado.
- Navegador compatible con Web Serial: Chrome o Edge.
- Ejecutar la web en `localhost`, porque Web Serial requiere un contexto seguro. `localhost` esta permitido.

Para los microcontroladores:

- Arduino IDE.
- Soporte de placas ESP32 instalado en Arduino IDE.
- Cable USB para programar cada placa.
- Driver CP210x si Windows no reconoce el puerto USB.

## Preparacion de las placas

Antes de cargar el codigo maestro/esclavo definitivo, hay que obtener la direccion MAC de cada placa.

1. Abrir Arduino IDE.
2. Seleccionar la placa correcta.
   - Maestro: normalmente `ESP32 Dev Module`.
   - Esclavos: segun la placa usada, por ejemplo `ESP32S2 Dev Module` o equivalente.
3. Abrir el codigo de lectura de MAC incluido en `esp-now-game-prototype/lib/arduino-code.ts`, constante `MacAddressCode`.
4. Subirlo a una placa.
5. Abrir el Monitor Serie a `115200` baudios.
6. Copiar la MAC que aparece con formato:

```cpp
{0xE8, 0x6B, 0xEA, 0xC3, 0xFD, 0x78}
```

7. Repetir con el maestro y con cada esclavo.
8. Anotar todo en `Direcciones_MAC.txt`, por ejemplo:

```text
MAESTRO = {0xE8, 0x6B, 0xEA, 0xC3, 0xFD, 0x78}
ESCLAVO_1 = {0x80, 0x65, 0x99, 0xE1, 0xA4, 0xBE}
ESCLAVO_2 = {0x80, 0x65, 0x99, 0xE1, 0xA5, 0xC0}
```

## Configuracion del maestro

El maestro es el puente entre la computadora y los esclavos.

En el codigo `MasterCode` se deben configurar las MAC de los esclavos:

```cpp
uint8_t broadcastAddress1[] = {0x80, 0x65, 0x99, 0xE1, 0xA4, 0xBE};
uint8_t broadcastAddress2[] = {0x80, 0x65, 0x99, 0xE1, 0xA5, 0xC0};
```

El maestro recibe comandos seriales como:

```text
ACTIVATE:1
ACTIVATE:2
```

Y devuelve eventos como:

```text
PRESSED:1
PRESSED:2
```

Nota importante: el codigo actual del maestro esta preparado solo para 2 esclavos fisicos. La interfaz visual muestra 9 nodos, pero el firmware maestro incluido actualmente solo diferencia el ID 1 y el ID 2. Si se van a usar 9 modulos reales, hay que ampliar el codigo del maestro para registrar 9 MACs y enviar a la MAC correcta segun el ID recibido.

## Configuracion de cada esclavo

Cada esclavo debe tener un ID unico:

```cpp
#define SLAVE_ID 1
```

Para el segundo esclavo:

```cpp
#define SLAVE_ID 2
```

Y asi sucesivamente si se agregan mas modulos.

Cada esclavo tambien debe conocer la MAC del maestro:

```cpp
uint8_t masterAddress[] = {0xE8, 0x6B, 0xEA, 0xC3, 0xFD, 0x78};
```

El esclavo usa:

- `LED_PIN 15` para el LED interno de ESP32-S2 Mini, segun el codigo actual.
- `BUTTON_PIN 4` para el boton externo.

Para pruebas sin cableado externo, el codigo permite usar el boton BOOT de la placa cambiando:

```cpp
#define BUTTON_PIN 4
```

por:

```cpp
#define BUTTON_PIN 0
```

## Secuencia correcta de carga

1. Cargar `MacAddressCode` a cada placa y anotar todas las MACs.
2. Editar el codigo del maestro con las MACs de los esclavos.
3. Cargar el codigo maestro al ESP32 que quedara conectado por USB a la computadora.
4. Editar el codigo de esclavo con:
   - `SLAVE_ID` unico.
   - MAC del maestro.
5. Cargar el codigo de esclavo a cada modulo.
6. Alimentar los esclavos.
7. Conectar el maestro por USB a la computadora.
8. Abrir la aplicacion web.
9. Conectar el puerto USB desde el boton `Conectar USB`.
10. Iniciar la partida.

## Ejecucion de la aplicacion web

Desde terminal:

```bash
cd esp-now-game-prototype
npm install
npm run dev
```

Abrir en Chrome o Edge:

```text
http://localhost:3000
```

En la app:

1. Entrar a la vista admin.
2. Presionar `Conectar USB`.
3. Elegir el puerto del ESP32 maestro.
4. Confirmar que aparezca como conectado.
5. Ajustar la duracion de la partida.
6. Cambiar a vista jugador si se requiere.
7. Presionar iniciar.

## Protocolo serial usado por la app

La comunicacion entre app y maestro es texto simple por serial a `115200` baudios.

Comando de app a maestro:

```text
ACTIVATE:<id>
```

Evento de maestro a app:

```text
PRESSED:<id>
```

Ejemplos:

```text
ACTIVATE:1
PRESSED:1
ACTIVATE:2
PRESSED:2
```

Este formato es importante porque `game-dashboard.tsx` busca especificamente lineas que empiecen con `PRESSED:`.

## Advertencia sobre 9 nodos

La interfaz actualmente crea 9 nodos visuales:

```text
1, 2, 3, 4, 5, 6, 7, 8, 9
```

Pero el codigo maestro incluido solo tiene MAC para 2 esclavos. Para usar 9 modulos reales hay dos caminos:

1. Ajustar la interfaz para jugar solo con 2 nodos.
2. Ampliar el firmware maestro para 9 esclavos.

Para el montaje final con 9 nodos, lo correcto es ampliar el firmware maestro. Cada esclavo debe tener:

- Una MAC unica registrada en el maestro.
- Un `SLAVE_ID` unico.
- La MAC del maestro configurada.

## Prueba rapida recomendada

Antes de montar todos los modulos:

1. Probar solo maestro + esclavo 1.
2. Abrir Monitor Serie del maestro a `115200`.
3. Enviar manualmente:

```text
ACTIVATE:1
```

4. Confirmar que el esclavo 1 encienda su LED.
5. Presionar el boton del esclavo 1.
6. Confirmar que el maestro imprima:

```text
PRESSED:1
```

7. Repetir con esclavo 2.
8. Solo despues probar desde la aplicacion web.

## Problemas comunes

Si la app no muestra el puerto USB:

- Usar Chrome o Edge.
- Abrir la app en `localhost`.
- Revisar que el ESP32 maestro este conectado por USB.
- Instalar el driver CP210x si Windows no detecta el puerto.

Si el esclavo no responde:

- Verificar que la MAC del esclavo este bien escrita en el maestro.
- Verificar que la MAC del maestro este bien escrita en el esclavo.
- Confirmar que ambos usan ESP-NOW en modo `WIFI_STA`.
- Confirmar que el esclavo tenga alimentacion.
- Revisar que el `SLAVE_ID` coincida con el nodo esperado.

Si la app activa nodos que no existen fisicamente:

- Reducir la cantidad de nodos en la interfaz, o
- Ampliar el firmware maestro para todos los nodos reales.

Si el boton no detecta presion:

- Confirmar el pin usado en `BUTTON_PIN`.
- Si se usa boton externo, conectarlo entre el pin y GND.
- El codigo usa `INPUT_PULLUP`, por lo que el boton se considera presionado cuando el pin lee `LOW`.

## Estado actual del proyecto

El proyecto ya contiene:

- Dashboard web funcional para partida y monitoreo.
- Comunicacion Web Serial con el maestro.
- Codigo base para maestro ESP-NOW.
- Codigo base para esclavo ESP-NOW.
- Codigo auxiliar para leer MACs.
- Drivers CP210x para Windows.

Pendiente antes de una instalacion fisica completa:

- Llenar `Direcciones_MAC.txt`.
- Confirmar cuantas placas esclavas se usaran realmente.
- Si se usaran 9 nodos fisicos, ampliar el firmware maestro para 9 MACs.
- Cargar firmware en maestro y esclavos.
- Probar primero con 1 o 2 esclavos antes de montar todo.
