# Photobooth Designer

Deutsch | [English](README.md)

**Version 0.12.2 — für Photobooth App 9.0.0**

Photobooth Designer ist ein grafischer Vorlagen- und Collageneditor, der direkt in die Administration der Photobooth-App integriert ist. Individuelle Fotobox-Vorlagen gestalten, transparente Fotoöffnungen erstellen und fertige Vorlagen in native Photobooth-Aktionen übertragen — ohne zusätzlichen Webserver im Produktivbetrieb.

## Screenshots

![Designer-Arbeitsfläche mit Fotoformen und Ebenen](docs/screenshots/designer.webp)

*Designer-Arbeitsfläche mit Fotoformen und Ebenen*

![Konturbearbeitung einer Freiform](docs/screenshots/contour-editor.webp)

*Konturbearbeitung einer Freiform*

![Übertragene Vorlage in Photobooth LiveView](docs/screenshots/liveview.webp)

*Übertragene Vorlage in Photobooth LiveView*

## Funktionen

- Individuelle Vorlagengrößen, Hintergründe, Texte, Grafiken und Fotoplatzhalter.
- Rechteckige, kreisförmige, ovale und frei geformte Fotoplatzhalter.
- Ebenen, Gruppen, Ausrichten, Verteilen, Drehen und Spiegeln.
- Farbpipette mit Freistellung und automatischer Erstellung von Fotoformen.
- Automatische Erkennung transparenter Öffnungen in vorhandenen PNG-Overlays.
- Freihand- und Punkt-für-Punkt-Zeichnung, Bézier-Konturbearbeitung, Glättung, Vereinfachung und Konturversatz.
- Kantenweichheit und Zusammenführen mehrerer Fotoformen zu einer gemeinsamen Fotomaske.
- Eigene Schriftarten, Projektverwaltung, Undo/Redo und Autosave über IndexedDB.
- PNG-Vorschau, PNG- und Collagen-JSON-Export sowie ZIP-Projektpakete.
- Direkte Übertragung als Einzelbild- oder Collage-Aktion mit optionalem LiveView-Rahmen.

## Systemvoraussetzungen

- Photobooth App **9.0.0** mit unterstütztem Frontend-Build.
- Debian 13 mit benutzerbezogener pipx-Installation: getestet auf x86-64 (Python 3.11.2) und Raspberry Pi 4 ARM64 (Python 3.13.5). Der Installer erkennt Python anhand des Photobooth-systemd-Benutzerdienstes automatisch. Beide Pfade `~/.local/pipx/venvs/photobooth-app/` und `~/.local/share/pipx/venvs/photobooth-app/` wurden getestet.
- Moderner Browser mit Canvas, IndexedDB und Web Workers.

Andere Photobooth-Versionen und Installationsvarianten sind nicht freigegeben. Vor der Installation die Photobooth-Konfiguration und Benutzerdaten sichern.

## Installation

Das Release-Archiv unter [Releases](https://github.com/micronano0/photobooth-designer/releases) herunterladen, entpacken und ein Terminal im entpackten Verzeichnis öffnen. Als Photobooth-Benutzer ausführen:

```bash
python3 manage.py check
./install.sh
```

Der Installer sichert betroffene Dateien, installiert die Integrationspatches und startet den Photobooth-Dienst neu.

Anschließend die Photobooth-Administration öffnen, das Plugin Photobooth Designer aktivieren und auf **Designer starten** klicken. Ein zusätzlicher Server ist nicht erforderlich.

## Deinstallation

Im entpackten Release-Verzeichnis ausführen:

```bash
./uninstall.sh
```

Private Projekte und importierte Schriftarten bleiben erhalten. Native Photobooth-Aktionen und übertragene Overlays sind von den bearbeitbaren Designer-Projekten getrennt.

## Dokumentation

- [Deutsches Benutzerhandbuch (PDF)](docs/Benutzerhandbuch-DE.pdf)
- [Englisches Benutzerhandbuch (PDF)](docs/User-Manual-EN.pdf)
- [Technische Dokumentation (Englisch)](TECHNICAL-DOCUMENTATION.md)
- [Änderungsverlauf](CHANGELOG.md)

## Bekannte Einschränkungen

Die native Collagenverarbeitung verwendet rechteckige Fotobereiche unter einem gemeinsamen PNG-Overlay. Überlappende rechteckige Rahmen können dazu führen, dass Fotos in anderen Öffnungen sichtbar werden. Überlappungen möglichst vermeiden und Vorlagen mit einer Testaufnahme prüfen.

Rasterbasierte Freiformen unterstützen keine individuelle Bézier-Konturbearbeitung. Autosave ist browserlokal und ersetzt weder das Speichern auf dem Server noch eine Datensicherung. Diese Version enthält keinen allgemeinen Editor für die Photobooth-Benutzeroberfläche.

## Rückmeldungen und Mitarbeit

Reproduzierbare Fehler und Verbesserungsvorschläge können unter [GitHub Issues](https://github.com/micronano0/photobooth-designer/issues) gemeldet werden. Bitte Designer- und Photobooth-Version, Installationsumgebung und Schritte zur Reproduktion angeben. Zugangsdaten und private Informationen aus Protokollen und Screenshots entfernen.

## Lizenz

MIT — Copyright 2026 micronano0. Siehe [LICENSE](LICENSE) und [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) für Lizenzhinweise der eingebundenen Bibliotheken.

Vielen Dank an das Photobooth-Projekt und die Entwickler der verwendeten Open-Source-Bibliotheken.
