# Photobooth Designer 0.12.3

## 1. Beschreibung

Photobooth Designer ist ein grafischer Editor zur Erstellung
und Bearbeitung von Fotovorlagen und Collagen.

Fotos, Texte und Grafiken lassen sich frei positionieren,
skalieren, drehen und in Ebenen organisieren.

Die fertigen Vorlagen können direkt an Photobooth
übertragen werden.

## 2. Voraussetzungen

- Photobooth-App 9.0.0.
- Linux mit systemd-Benutzerdienst.
- Kompatible Photobooth-Frontend-Dateien.
- Moderner Browser.

## 3. Installation

ZIP-Datei entpacken und im entpackten Verzeichnis
ein Terminal öffnen.

Als Photobooth-Benutzer ohne sudo ausführen:

    bash install.sh

Anschließend den Browser-Cache leeren und den Browser
neu starten.

Cookies, Anmeldedaten und lokale Einstellungen
können erhalten bleiben.

## 4. Designer öffnen

Die Photobooth-Administration öffnen.

Unter Plugins den Eintrag Designer auswählen und
den Editor über die dort angebotene Schaltfläche öffnen.

## 5. Vorlagen gestalten

Der Editor unterstützt unter anderem:

- Rechteckige und kreisförmige Fotoflächen.
- Freiformmasken mit weichen Kanten.
- Texte und Grafiken.
- Freie Positionierung, Skalierung und Drehung.
- Ebenenverwaltung und Mehrfachauswahl.
- Sperren und Entsperren von Objekten.
- Ausrichten und Verteilen.
- Duplizieren und Entfernen.
- Rückgängig und Wiederholen.
- Automatische Zwischenspeicherung.
- Eigene Schriftarten.
- Einpassen und Ausfüllen von Fotoflächen.

Für eine ausführliche Beschreibung der einzelnen
Werkzeuge steht die integrierte Hilfe im Editor
zur Verfügung.

## 6. Projekte speichern

Projekte können gespeichert und später erneut
geladen und bearbeitet werden.

Eigene Projekte und Schriftarten befinden sich
im Photobooth-Datenverzeichnis unter:

    photobooth-designer/projects/
    photobooth-designer/fonts/

Übertragene Vorlagen befinden sich unter:

    userdata/photobooth-designer/

Seit Version 0.12.3 werden diese Pfade dynamisch
aus dem Photobooth-Datenverzeichnis abgeleitet.

## 7. Vorlagen übertragen

Die gewünschte Vorlage im Designer fertigstellen
und über die integrierte Übertragungsfunktion
an Photobooth übergeben.

Anschließend die Vorlage in Photobooth kontrollieren
und eine echte Fotoaufnahme beziehungsweise
Collagenserie durchführen.

Änderungen nicht während einer laufenden
Fotosession vornehmen.

## 8. Aktualisierung

Eine ältere Version zunächst mit ihrem zugehörigen
Deinstallationsskript entfernen.

Danach die neue Version installieren.

Bei mehreren installierten Plugins die getestete
Deinstallationsreihenfolge beachten.

## 9. Deinstallation

    bash uninstall.sh

Gespeicherte Projekte, eigene Schriftarten und
übertragene Vorlagen bleiben erhalten.

Browser-Cache leeren und Browser neu starten.

## 10. Alternatives Testsystem

Der Installer unterstützt einen alternativen
systemd-Benutzerdienst:

    bash install.sh --service DIENSTNAME

Deinstallation:

    bash uninstall.sh --service DIENSTNAME

Ohne diesen Parameter wird der normale Dienst
photobooth-app.service verwendet.

## 11. Kompatibilität und Tests

Version 0.12.3 wurde mit der offiziellen
Photobooth-App 9.0.0 unter Debian x86-64 und
Python 3.11.2 getestet.

- 23 erfolgreiche automatisierte Einzeltests.
- 10 erfolgreiche praktische Einzeltests.
- Bytegenaue Wiederherstellung der vier betroffenen
  Photobooth-Programmdateien nach Deinstallation.

Ein erneuter ARM64-Test dieser Version steht noch aus.

## 12. Gemeinsame Verwendung mehrerer Plugins

Getestete Installationsreihenfolge:

1. OverlayAnalyzer 1.0.1
2. Designer 0.12.3
3. Live Collage 1.0.1
4. Capture Recovery 0.1.2

Alle zwölf gemeinsamen Praxistests waren erfolgreich.

Die Deinstallation wurde in umgekehrter Reihenfolge
geprüft. Alle zwölf betroffenen Photobooth-Dateien
wurden bytegenau wiederhergestellt.

Andere Reihenfolgen wurden nicht ausdrücklich getestet.

Alle Plugins sind eigenständige Erweiterungen.

## 13. Lizenz

Siehe LICENSE und THIRD-PARTY-NOTICES.md.

Photobooth Designer ist eine eigenständige,
inoffizielle Erweiterung der Photobooth-App.
