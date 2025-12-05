export const MasterCode = `/*
  SISTEMA MAESTRO - FLOOR IS LAVA (VERSION USB)
  Placa: ESP32 Dev Module
  Funciones: 
  1. Puente Serial <-> ESP-NOW
  2. Recibe comandos "ACTIVATE:X" por USB
  3. Envía eventos "PRESSED:X" por USB
*/

#include <esp_now.h>
#include <WiFi.h>

// Estructura de datos para enviar (Maestro -> Esclavo)
typedef struct struct_message_tx {
  bool active; // true = Enciendete, false = Apagate
  int color;   // 0 = Rojo, 1 = Verde
} struct_message_tx;

// Estructura de datos para recibir (Esclavo -> Maestro)
typedef struct struct_message_rx {
  int id;      // ID del esclavo
  bool pressed;// true = Botón presionado
} struct_message_rx;

struct_message_tx dataToSend;
struct_message_rx dataReceived;

// DIRECCIONES MAC DE LOS ESCLAVOS (¡CAMBIAR ESTAS!)
uint8_t broadcastAddress1[] = {0x80, 0x65, 0x99, 0xE1, 0xA4, 0xBE}; // Esclavo 1 (ID 1)
uint8_t broadcastAddress2[] = {0x80, 0x65, 0x99, 0xE1, 0xA5, 0xC0}; // Esclavo 2 (ID 2)

// Función para enviar datos
void sendData(int targetId, bool active) {
  dataToSend.active = active;
  
  const uint8_t *addr = (targetId == 1) ? broadcastAddress1 : broadcastAddress2;
  
  esp_err_t result = esp_now_send(addr, (uint8_t *) &dataToSend, sizeof(dataToSend));
  
  if (result == ESP_OK) {
    // Serial.println("Envio OK"); // Comentado para no ensuciar el log
  } else {
    Serial.println("Error de envio");
  }
}

// Callback cuando se reciben datos de un esclavo
void OnDataRecv(const esp_now_recv_info_t * info, const uint8_t *incomingData, int len) {
  memcpy(&dataReceived, incomingData, sizeof(dataReceived));
  
  // Si es un botón presionado, avisar al PC inmediatamente
  if(dataReceived.pressed) {
    Serial.printf("PRESSED:%d\\n", dataReceived.id);
    
    // Opcional: Enviar confirmación de apagado al esclavo inmediatamente
    // para que la luz se apague rápido sin esperar al PC
    sendData(dataReceived.id, false); 
  }
}

void setup() {
  // Inicializar Serial para comunicación con PC
  Serial.begin(115200);
  
  WiFi.mode(WIFI_STA);

  if (esp_now_init() != ESP_OK) {
    Serial.println("Error ESP-NOW");
    return;
  }

  esp_now_register_recv_cb(OnDataRecv);

  esp_now_peer_info_t peerInfo;
  memset(&peerInfo, 0, sizeof(peerInfo)); // Limpia la memoria de basura
  peerInfo.channel = 0;  
  peerInfo.encrypt = false;
  peerInfo.ifidx = WIFI_IF_STA; // Especifica explícitamente la interfaz WiFi Station
  
  memcpy(peerInfo.peer_addr, broadcastAddress1, 6);
  if (esp_now_add_peer(&peerInfo) != ESP_OK){
    Serial.println("Fallo Peer 1");
  }
  
  // Registrar Peer 2
  memcpy(peerInfo.peer_addr, broadcastAddress2, 6);
  if (esp_now_add_peer(&peerInfo) != ESP_OK){
    Serial.println("Fallo Peer 2");
  }
  
  Serial.println("READY");
}

void loop() {
  // Escuchar comandos desde el PC via USB
  if (Serial.available() > 0) {
    String command = Serial.readStringUntil('\\n');
    command.trim();
    
    // Formato esperado: "ACTIVATE:1"
    if (command.startsWith("ACTIVATE:")) {
      int id = command.substring(9).toInt();
      sendData(id, true);
      // Serial.printf("Activando nodo %d\\n", id);
    }
  }
}
`

export const SlaveCode = `/*
  SISTEMA ESCLAVO - FLOOR IS LAVA
  Placa: ESP32-S2 Mini (Wemos/Lolin)
*/

#include <esp_now.h>
#include <WiFi.h>

// CONFIGURACION DE HARDWARE
#define SLAVE_ID 1       // <--- CAMBIAR A 2 PARA EL SEGUNDO ESCLAVO

// 1. CONFIGURACION DEL LED (LUZ)
// El ESP32-S2 Mini tiene un LED azul interno en el GPIO 15.
// No necesitas conectar nada externo.
#define LED_PIN 15       

// 2. CONFIGURACION DEL BOTON
// Opción A: Usar botón externo en Pin 4 (como habíamos planeado)
#define BUTTON_PIN 4     

// Opción B: Usar el botón "0" que trae la placa (botón BOOT)
// Si quieres probar sin cables, descomenta la linea de abajo y comenta la de arriba:
// #define BUTTON_PIN 0   

typedef struct struct_message_rx {
  bool active;
  int color;
} struct_message_rx;

typedef struct struct_message_tx {
  int id;
  bool pressed;
} struct_message_tx;

struct_message_rx dataReceived;
struct_message_tx dataToSend;

// MAC DEL MAESTRO (¡YA CONFIGURADA!)
uint8_t masterAddress[] = {0xE8, 0x6B, 0xEA, 0xC3, 0xFD, 0x78};

bool isActive = false;

void OnDataRecv(const esp_now_recv_info_t * info, const uint8_t *incomingData, int len) {
  memcpy(&dataReceived, incomingData, sizeof(dataReceived));
  
  if(dataReceived.active) {
    isActive = true;
    digitalWrite(LED_PIN, HIGH);
  } else {
    isActive = false;
    digitalWrite(LED_PIN, LOW);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  
  WiFi.mode(WIFI_STA);

  if (esp_now_init() != ESP_OK) return;

  esp_now_register_recv_cb(OnDataRecv);

  esp_now_peer_info_t peerInfo;
  memcpy(peerInfo.peer_addr, masterAddress, 6);
  peerInfo.channel = 0;  
  peerInfo.encrypt = false;
  esp_now_add_peer(&peerInfo);
}

void loop() {
  if (isActive && digitalRead(BUTTON_PIN) == LOW) {
    delay(30); // Debounce
    if(digitalRead(BUTTON_PIN) == LOW) {
      
      dataToSend.id = SLAVE_ID;
      dataToSend.pressed = true;
      
      esp_now_send(masterAddress, (uint8_t *) &dataToSend, sizeof(dataToSend));
      
      // Feedback inmediato local (opcional, el maestro mandará confirmación también)
      isActive = false;
      digitalWrite(LED_PIN, LOW);
      
      while(digitalRead(BUTTON_PIN) == LOW) delay(10);
    }
  }
}
`

export const MacAddressCode = `/*
  HERRAMIENTA: OBTENER DIRECCION MAC
  Sube esto a CADA placa (Maestro y Esclavos) una por una.
  Abre el Monitor Serie a 115200 baudios.
  Copia la dirección MAC que aparece y anótala.
*/

#include <WiFi.h>

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_MODE_STA);
  Serial.println("\\n\\n=======================");
  Serial.print("MI DIRECCION MAC: ");
  
  // Imprime la MAC formateada para copiar al codigo (ej: {0x24, 0x6F...})
  uint8_t mac[6];
  WiFi.macAddress(mac);
  
  Serial.print("{");
  for(int i=0; i<6; i++) {
    Serial.printf("0x%02X", mac[i]);
    if(i<5) Serial.print(", ");
  }
  Serial.println("}");
  Serial.println("=======================\\n");
}

void loop() {
  // No hace nada mas
  delay(1000);
}
`
