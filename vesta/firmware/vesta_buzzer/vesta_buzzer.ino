#include <WiFi.h>
#include <WebServer.h>
#include "secrets.h"

const int BUZZER_PIN = 13;
const int LED_PIN = 2;

// Set port in the IP address
WebServer server(80);

// The landing page functiom
void handleRoot() {
  server.send(200, "text/plain", "It is working bro chill.");
}

// The Buzz function
void handleBuzz() {
  server.send(200, "text/plain", "Hello! The VESTA buzzer is here.");
  Serial.println("Buzz request received!");
  digitalWrite(BUZZER_PIN, HIGH);
  digitalWrite(LED_PIN, HIGH);
  delay(1500);
  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_PIN, LOW);
}

// Connect to hotspot
void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(2, OUTPUT);
  delay(1000);

  // Print dots while waiting hotspot connection
  WiFi.begin(WIFI_NAME, WIFI_PASS);
  Serial.print("Connecting");
  while(WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    digitalWrite(LED_PIN, HIGH);
    delay(250);
    digitalWrite(LED_PIN, LOW);
    delay(250);
  }

  // Print IP address after connected
  Serial.println("");
  Serial.print("Connected! My IP address is: ");
  Serial.println(WiFi.localIP());

  // Starts web server
  server.on("/", handleRoot);
  server.on("/buzz", handleBuzz);
  server.begin();
  Serial.println("Web server started");
}

void loop() {
  server.handleClient();
}