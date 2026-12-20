"use strict";

// Hilfemenue und Tastaturuebersicht

(function () {

    const shortcuts = [
        ["newDesign", "Neue Vorlage", "Strg + Alt + N"],
        ["loadDesign", "Meine Projekte öffnen", "Strg + O"],
        ["saveDesign", "Projekt speichern", "Strg + S"],
        ["projectSaveAs", "Speichern unter", "Strg + Shift + S"],
        ["undo", "Rückgängig", "Strg + Z"],
        ["redo", "Wiederholen", "Strg + Y"],
        [null, "Wiederholen (alternativ)", "Strg + Shift + Z"],
        ["selectAll", "Alle auswählen", "Strg + A"],
        ["duplicate", "Objekt duplizieren", "Strg + D"],
        ["groupLayers", "Gruppieren", "Strg + G"],
        ["ungroupLayers", "Gruppe auflösen", "Strg + Shift + G"],
        ["remove", "Objekte löschen", "Entf"],
        [null, "Auswahl aufheben", "Esc"],
        [null, "Auswahl um 1 px verschieben", "← ↑ ↓ →"],
        [null, "Auswahl um 10 px verschieben", "Shift + ← ↑ ↓ →"],
        [null, "Mehrere Ebenen auswählen", "Strg + Klick"],
        [null, "Ebenenbereich auswählen", "Shift + Klick"],
        [null, "Farbpipette: Farbe auswählen", "Klick"],
        [null, "Farbpipette: Farbe hinzufügen", "Strg + Klick"],
        [null, "Farbpipette: Farbe entfernen", "Alt + Klick"],
        [null, "Farbpipette: Abbrechen", "Esc"]
    ];

    // Tastenkombinationen in den Menues anzeigen

    for (const [id, label, keys] of shortcuts) {

        if (!id) continue;

        const buttons = document.querySelectorAll(
            '.menu-panel [data-action="' + id + '"], ' +
            '.menu-panel button[id="' + id + '"]'
        );

        for (const button of buttons) {

            const name = document.createElement("span");
            name.textContent = button.textContent.trim();

            const shortcut = document.createElement("span");
            shortcut.className = "menu-shortcut";
            shortcut.textContent = keys;

            button.classList.add("has-shortcut");
            button.replaceChildren(name, shortcut);
        }

        const original = $(id);

        if (original) {
            original.title = label + " (" + keys + ")";
        }
    }

    // Gemeinsamer Hilfedialog

    const dialog = document.createElement("dialog");

    dialog.id = "designerHelpDialog";
    dialog.className = "project-dialog designer-help-dialog";

    dialog.innerHTML = `
        <h2 id="designerHelpTitle"></h2>

        <div id="designerHelpContent"></div>

        <div class="project-dialog-footer">
            <span class="project-spacer"></span>
            <button id="designerHelpClose"
                    type="button">Schließen</button>
        </div>
    `;

    dialog.setAttribute(
        "aria-labelledby",
        "designerHelpTitle"
    );

    document.body.appendChild(dialog);

    $("designerHelpClose").onclick = () => dialog.close();

    function showHelp(title, content) {

        if (dialog.open) return;

        closeInterfaceMenus();

        $("designerHelpTitle").textContent = title;
        $("designerHelpContent").innerHTML = content;
        $("designerHelpContent").scrollTop = 0;

        dialog.showModal();
    }

    // Tastaturuebersicht

    $("helpShortcuts").onclick = () => {

        const rows = shortcuts.map(
            ([id, label, keys]) => `
                <tr>
                    <td>${label}</td>
                    <td><kbd>${keys}</kbd></td>
                </tr>
            `
        ).join("");

        showHelp("Tastatur- und Mausbedienung", `
            <table class="help-shortcuts-table">
                <thead>
                    <tr>
                        <th>Funktion</th>
                        <th>Tastenkombination</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>

            <p class="help-note">
                Während der Textbearbeitung oder bei
                geöffneten Dialogen sind die globalen
                Tastenkombinationen deaktiviert.
            </p>
        `);
    };

    // Kurzanleitung

    $("helpGuide").onclick = () => {

        showHelp("Kurzanleitung", `
            <h3>1. Vorlage erstellen</h3>
            <p>
                Über Datei → Neue Vorlage beginnen.
                Im Menü Vorlage die gewünschte Breite,
                Höhe und Ausrichtung festlegen.
                Die Arbeitsfläche kann über den Zoom
                vergrößert oder verkleinert werden.
            </p>

            <h3>2. Hintergrund gestalten</h3>
            <p>
                Eine Hintergrundfarbe, einen transparenten
                Hintergrund oder ein Hintergrundbild wählen.
                Der Hintergrund kann auch über die
                Hintergrundebene bearbeitet werden.
            </p>

            <h3>3. Fotoplatzhalter hinzufügen</h3>
            <p>
                Über die Werkzeugleiste oder das Objektmenü
                können Rechtecke, Kreise und Ovale hinzugefügt
                werden. Freiformen können mit der Farbpipette,
                durch manuelles Zeichnen oder durch
                Zusammenführen vorhandener Fotoformen entstehen:
            </p>

            <ul>
                <li>
                    <span style="color:#438bd1">■</span>
                    Rechteck – Blau
                </li>
                <li>
                    <span style="color:#e69a36">●</span>
                    Kreis – Orange
                </li>
                <li>
                    <span style="color:#65b96e">⬭</span>
                    Oval – Grün
                </li>
                <li>
                    <span style="color:#9b69cf">✦</span>
                    Freiform – Violett
                </li>
            </ul>

            <p>
                Position, Größe, Drehung und Farbe lassen
                sich direkt auf der Arbeitsfläche oder
                über die Eigenschaften einstellen.
                Ein Kreis kann durch Änderung seiner
                Breite oder Höhe auch zu einem Oval
                verformt werden.
            </p>

            <p class="help-note">
                Die Farben der Fotoplatzhalter dienen
                nur der Darstellung im Designer.
                Beim PNG-Export werden die Fotoöffnungen
                transparent ausgeschnitten.
            </p>


            <p>
                Fotoplatzhalter können durch Doppelklick
                auf ihren Namen in der Ebenenliste
                individuell benannt werden.
                Diese Namen werden auch in die
                Collage-Definition übernommen.
            </p>

            <h3>4. Texte und Grafiken hinzufügen</h3>
            <p>
                Texte und Grafiken frei positionieren,
                skalieren und drehen.
                Schriftarten, Farben, Schriftgrößen und
                Deckkraft können angepasst werden.
                Eigene Schriftarten lassen sich über
                Vorlage → Schriftarten importieren.
            </p>

            <h3>5. Ebenen organisieren</h3>
            <p>
                Die Ebenenliste zeigt die vorhandenen
                Objekte mit kleinen Vorschaubildern.
                Ebenen können per Drag &amp; Drop sortiert,
                per Doppelklick umbenannt,
                gesperrt oder ausgeblendet werden.
            </p>

            <p>
                Mit Strg können mehrere Ebenen ausgewählt
                werden. Mit Shift lässt sich ein
                zusammenhängender Bereich auswählen.
                Ein Rechtsklick öffnet das Kontextmenü
                mit weiteren Objektfunktionen.
            </p>

            <h3>6. Gruppen erstellen und bearbeiten</h3>
            <p>
                Mehrere ausgewählte Objekte lassen sich
                mit Strg + G gruppieren.
                Strg + Shift + G löst eine Gruppe wieder auf.
            </p>

            <ul>
                <li>
                    Gruppenkopf auswählen:
                    gesamte Gruppe bearbeiten.
                </li>
                <li>
                    Gruppenmitglied in der Ebenenliste
                    auswählen: einzelnes Objekt verschieben,
                    skalieren oder drehen.
                </li>
                <li>
                    Doppelklick auf den Gruppennamen:
                    Gruppe umbenennen.
                </li>
                <li>
                    Gruppen können gemeinsam gesperrt,
                    ausgeblendet und sortiert werden.
                </li>
            </ul>

            <p>
                Bei der Einzelbearbeitung bleibt die
                Gruppenzugehörigkeit erhalten.
                Vollständige Gruppen können gemeinsam
                verschoben, proportional skaliert
                und gedreht werden.
            </p>

            <h3>7. Objekte ausrichten und verteilen</h3>
            <p>
                Über das Objektmenü können Objekte
                linksbündig, rechtsbündig, oben,
                unten sowie horizontal oder vertikal
                zentriert werden.
            </p>

            <p>
                Einzelne Objekte oder vollständige Gruppen
                werden an der Vorlage ausgerichtet.
                Mehrere Ausrichtungseinheiten werden
                relativ zueinander ausgerichtet.
            </p>

            <p>
                Zum horizontalen oder vertikalen Verteilen
                sind mindestens drei Ausrichtungseinheiten
                erforderlich. Die Abstände zwischen den
                äußeren Objektkanten werden gleichmäßig
                berechnet.
            </p>

            <p>
                Reicht der bisherige Bereich nicht aus,
                wird die gesamte Vorlagenbreite oder
                Vorlagenhöhe verwendet.
                Ist auch dort nicht genügend Platz vorhanden,
                bleiben die Objekte unverändert.
                Eine entsprechende Meldung erscheint
                in der Statuszeile.
            </p>

            <p>
                Mit der Option
                <strong>Gruppenmitglieder einzeln ausrichten</strong>
                im Objektmenü können ausgewählte
                Gruppenmitglieder unabhängig voneinander
                ausgerichtet und verteilt werden.
                Ohne diese Option werden vollständige
                Gruppen als gemeinsame Einheit behandelt.
            </p>

            <p>
                Raster und magnetische Hilfslinien
                unterstützen die genaue Positionierung
                auf der Arbeitsfläche.
            </p>

            <h3>8. Objekte an die Vorlagengröße anpassen</h3>
            <p>
                Das Kontextmenü einzelner Grafiken und
                Fotoplatzhalter bietet drei Möglichkeiten:
            </p>

            <ul>
                <li>
                    <strong>Auf Vorlagengröße bringen:</strong>
                    Breite und Höhe exakt an die Vorlage
                    anpassen. Das Seitenverhältnis kann
                    sich dabei ändern.
                </li>
                <li>
                    <strong>Proportional einpassen:</strong>
                    Das gesamte Objekt bleibt innerhalb
                    der Vorlage sichtbar.
                </li>
                <li>
                    <strong>Proportional ausfüllen:</strong>
                    Die gesamte Vorlage wird ausgefüllt.
                    Teile des Objekts können über den
                    Vorlagenrand hinausragen.
                </li>
            </ul>

            <p>
                Das Objekt wird dabei zentriert und
                seine Drehung zurückgesetzt.
            </p>


            <h3>9. Objekte spiegeln</h3>

            <p>
                Grafiken, Texte und Fotoplatzhalter
                können horizontal und vertikal
                gespiegelt werden.
            </p>

            <ul>
                <li>
                    Objektmenü → Horizontal spiegeln
                    oder Vertikal spiegeln.
                </li>
                <li>
                    Die beiden Spiegelungsbuttons
                    in den Objekteigenschaften verwenden.
                </li>
                <li>
                    Rechtsklick auf eine Ebene oder
                    einen Gruppenkopf und die gewünschte
                    Spiegelung auswählen.
                </li>
            </ul>

            <p>
                Einzelne Objekte werden um ihren eigenen
                Mittelpunkt gespiegelt. Bei einer
                Mehrfachauswahl oder Gruppe wird die
                gesamte Anordnung um ihren gemeinsamen
                Mittelpunkt gespiegelt.
                Auch gedrehte Objekte werden berücksichtigt.
            </p>

            <p>
                Gesperrte oder ausgeblendete Objekte
                können nicht gespiegelt werden.
                Die Spiegelung wird beim Speichern,
                Duplizieren und Exportieren berücksichtigt
                und kann rückgängig gemacht werden.
            </p>

            <p class="help-note">
                Bei Fotoplatzhaltern wird die Form
                gespiegelt, nicht das später aufgenommene
                Kamerabild. Hintergrundbilder werden
                von dieser Objektfunktion nicht erfasst.
            </p>

            <h3>10. Farben freistellen – Farbpipette</h3>

            <p>
                Mit der Farbpipette können ausgewählte
                Farben in Grafiken und Hintergrundbildern
                transparent gemacht werden.
            </p>

            <ol>
                <li>
                    Eine Grafik oder die Hintergrundebene
                    auswählen.
                </li>
                <li>
                    In den Eigenschaften unter
                    Bildbearbeitung die Farbpipette öffnen.
                    Bei Grafiken steht zusätzlich
                    Farbe freistellen im Kontextmenü
                    zur Verfügung.
                </li>
                <li>
                    Die gewünschte Farbe direkt
                    im Bild anklicken.
                </li>
                <li>
                    Mit Strg + Klick weitere Farben
                    oder weitere Bereiche hinzufügen.
                    Mit Alt + Klick eine ausgewählte
                    Farbe entfernen.
                </li>
                <li>
                    Die Einstellungen anhand der
                    Live-Vorschau anpassen.
                </li>
                <li>
                    Das Ergebnis übernehmen oder
                    die Bearbeitung abbrechen.
                </li>
            </ol>

            <p>
                Die ausgewählten Farben werden mit
                Farbmuster, HEX-Wert und RGB-Werten
                angezeigt. Einzelne Farben oder die
                gesamte Auswahl können entfernt werden.
            </p>

            <ul>
                <li>
                    <strong>Farbtoleranz (0–100 %):</strong>
                    Bestimmt, wie stark andere Farben
                    von der gewählten Farbe abweichen dürfen.
                </li>
                <li>
                    <strong>Transparenzstärke (0–100 %):</strong>
                    Bestimmt, wie transparent die
                    ausgewählten Bildbereiche werden.
                </li>
                <li>
                    <strong>Kantenweichheit (0–30 px):</strong>
                    Erzeugt weichere Übergänge zwischen
                    ausgewählten und übrigen Bildbereichen.
                </li>
                <li>
                    <strong>Alle Bereiche:</strong>
                    Berücksichtigt passende Farben
                    im gesamten Bild. Ohne diese Option
                    werden zusammenhängende Bereiche
                    an den angeklickten Stellen ausgewählt.
                </li>
            </ul>

            <p>
                Die Vorschau verändert das Originalbild
                noch nicht dauerhaft. Erst beim Übernehmen
                wird das Ergebnis gespeichert.
                Abbrechen oder Esc stellt den vorherigen
                Zustand wieder her.
            </p>

            <h3>11. Freiform-Fotoplatzhalter erstellen</h3>

            <p>
                Mit der Farbpipette lassen sich aus
                beliebigen farbigen Bildbereichen
                individuelle Fotoplatzhalter erzeugen,
                beispielsweise Herzen, Sterne, Buchstaben
                oder unregelmäßige Formen.
            </p>

            <p>
                Neben der normalen Freistellung stehen
                zwei weitere Ergebnisvarianten zur Verfügung:
            </p>

            <ul>
                <li>
                    <strong>Nur transparent machen:</strong>
                    Die ausgewählten Bereiche werden
                    freigestellt, ohne neue Fotoobjekte
                    zu erzeugen.
                </li>
                <li>
                    <strong>Separate Fotoplatzhalter:</strong>
                    Jeder zusammenhängende ausgewählte
                    Bereich wird zu einem eigenen
                    Fotoobjekt.
                </li>
                <li>
                    <strong>Gemeinsamer Fotoplatzhalter:</strong>
                    Alle ausgewählten Bereiche werden
                    zu einem Fotoobjekt zusammengefasst.
                    Dasselbe Foto erscheint in mehreren
                    Ausschnitten.
                </li>
            </ul>

            <p>
                Freiformen werden violett dargestellt.
                Sie können verschoben, skaliert, gedreht,
                gespiegelt, umbenannt, dupliziert und
                gruppiert werden.
                Auch die tatsächliche Form wird in
                der Ebenenvorschau angezeigt.
            </p>

            <p>
                Innere Aussparungen bleiben erhalten.
                Die Kantenweichheit wird ebenfalls
                in den Fotoplatzhalter übernommen.
                Bei der Erstellung von Fotoobjekten
                ist die Transparenzstärke auf 100 %
                festgelegt.
            </p>

            <p class="help-note">
                Bei der Erstellung von Freiformen bleibt
                die ursprüngliche Grafik unverändert.
                Die neuen Fotoplatzhalter werden als
                eigene Ebenen eingefügt und erzeugen
                beim PNG-Export die transparenten
                Fotoöffnungen.
            </p>

            <h3>12. Vorhandene Overlays verwenden</h3>
            <p>
                Über Datei → PNG importieren ein
                vorhandenes Overlay laden.
                Anschließend über Vorlage →
                Overlay analysieren transparente
                Fotoöffnungen erkennen und daraus
                Fotoplatzhalter erstellen.
            </p>

            <p>
                Die erkannten Fotoplatzhalter können
                anschließend wie gewöhnliche Objekte
                bearbeitet werden.
            </p>

            <h3>13. Projekte speichern und Änderungen rückgängig machen</h3>
            <p>
                Projekte mit Strg + S speichern.
                Mit Strg + Shift + S kann ein Projekt
                unter einem anderen Namen gespeichert werden.
                Gespeicherte Projekte stehen unter
                Datei → Meine Projekte zur Verfügung.
            </p>

            <p>
                Änderungen können mit Strg + Z rückgängig
                gemacht und mit Strg + Y oder
                Strg + Shift + Z wiederholt werden.
            </p>

            <p>
                Der Änderungsverlauf unterstützt bis zu
                50 Rückgängig-Schritte innerhalb seines
                Speicherlimits. Identische eingebettete
                Bilddaten werden im Verlauf nur einmal
                gespeichert.
            </p>

            <h4>Automatische lokale Sicherung (Autosave)</h4>

            <p>
                Der Designer sichert das aktuelle Projekt
                automatisch im lokalen Browserspeicher
                (IndexedDB). Dadurch können auch große
                Projekte mit eingebetteten Grafiken
                automatisch gesichert werden.
            </p>

            <p>
                Beim erneuten Öffnen des Designers wird
                der zuletzt erfolgreich automatisch
                gesicherte Projektstand wiederhergestellt.
            </p>

            <ul>
                <li>
                    <strong>Lokal gesichert:</strong>
                    Die automatische Sicherung wurde
                    erfolgreich abgeschlossen.
                </li>
                <li>
                    <strong>Autosave läuft ...:</strong>
                    Der Speichervorgang ist noch nicht
                    abgeschlossen.
                </li>
                <li>
                    <strong>Autosave fehlgeschlagen:</strong>
                    Die aktuelle Änderung konnte nicht
                    automatisch gesichert werden.
                    Das Projekt sollte manuell gespeichert
                    werden.
                </li>
            </ul>

            <p>
                Vor dem Neuladen oder Schließen der Seite
                sollte die erfolgreiche Sicherung
                abgewartet werden.
            </p>

            <p>
                Die automatische Sicherung ist an den
                verwendeten Browser und die aufgerufene
                Serveradresse gebunden. Beim Löschen der
                Browserdaten kann sie verloren gehen.
                Sie ersetzt deshalb weder das manuelle
                Speichern mit Strg + S noch eine
                regelmäßige Datensicherung.
            </p>

            <h3>14. Vorlagen exportieren</h3>
            <p>
                Mit der PNG-Vorschau das Ergebnis prüfen.
                PNG-Overlay und Collage-JSON können
                einzeln exportiert werden.
            </p>

            <p>
                Über Projekt exportieren lässt sich ein
                ZIP-Paket mit PNG-Overlay, Collage-JSON
                und bearbeitbarer Projektdatei erstellen.
            </p>

            <h3>15. Vorlagen direkt an Photobooth übertragen</h3>
            <p>
                Über Datei → An Photobooth übertragen
                kann eine fertige Vorlage direkt in die
                Photobooth-App übernommen werden.
            </p>

            <p>
                Je nach Aufbau der Vorlage stehen
                folgende Aktionstypen zur Verfügung:
            </p>

            <ul>
                <li>
                    <strong>Einzelbild:</strong>
                    Für kompatible Vorlagen mit einer
                    einzelnen, ungedrehten Fotofläche.
                </li>
                <li>
                    <strong>Collage:</strong>
                    Für mehrere Fotoflächen oder
                    Vorlagen mit gedrehten Fotoplatzhaltern.
                    Auch eine Collage mit nur einer
                    Fotofläche ist möglich.
                </li>
            </ul>

            <p>
                Der Designer prüft automatisch,
                ob eine Vorlage für eine Einzelbildaktion
                geeignet ist.
            </p>

            <ul>
                <li>
                    <strong>Neue Aktion erstellen:</strong>
                    Einen Namen eingeben und eine neue
                    Photobooth-Aktion anlegen.
                </li>
                <li>
                    <strong>Bestehende Aktion aktualisieren:</strong>
                    Eine vorhandene Aktion auswählen und
                    deren Vorlage ersetzen.
                    Aktionsname, Countdown und Auslöser
                    bleiben erhalten.
                </li>
                <li>
                    <strong>Auch als LiveView-Rahmen verwenden:</strong>
                    Die Vorlage zusätzlich als allgemeinen
                    LiveView-Rahmen einstellen.
                    Der bisherige allgemeine Rahmen
                    wird dadurch ersetzt.
                </li>
            </ul>

            <p class="help-note">
                Beim Aktualisieren bleiben bisherige
                PNG-Dateien erhalten. Vorhandene native
                Texte und Hintergründe werden nicht
                automatisch deaktiviert.
                Bei Collagen werden die bisherigen
                Fotoplatzhalter durch die neue
                Collage-Definition ersetzt.
            </p>


            <h3>16. Freiformen manuell zeichnen</h3>

            <p>
                Über Freiform zeichnen in der Werkzeugleiste
                oder im Objektmenü kann eine individuelle
                Fotoöffnung erstellt werden.
            </p>

            <p>
                Die Kontur wird durch Stützpunkte aufgebaut.
                Gerade Abschnitte und Bézierkurven ermöglichen
                sowohl geometrische als auch organische Formen.
                Die fertige Kontur wird als eigener
                Fotoplatzhalter übernommen.
            </p>

            <p>
                Die Freiform kann anschließend wie andere
                Fotoobjekte positioniert, skaliert, gedreht,
                gespiegelt und gruppiert werden.
            </p>

            <h3>17. Konturen von Fotoformen bearbeiten</h3>

            <p>
                Rechtecke, Kreise, Ovale und Freiformen
                mit Vektorkontur können im Kontureditor
                individuell bearbeitet werden.
                Rechtsklick auf die Ebene →
                Kontur bearbeiten … oder ein Doppelklick
                auf das Fotoobjekt öffnet den Editor.
            </p>

            <p>
                Rechtecke besitzen zunächst vier Eckpunkte.
                Kreise und Ovale besitzen vier Stützpunkte
                mit Bézier-Kontrollgriffen.
                Sämtliche Konturwerkzeuge stehen auch
                für diese geometrischen Fotoformen bereit.
            </p>

            <p>
                Beim Übernehmen wird die geometrische
                Fotoform in eine bearbeitbare Freiform
                umgewandelt. Die ursprüngliche Objektfarbe,
                der Ebenenname und die Gruppenzugehörigkeit
                bleiben erhalten.
                Beim Abbrechen bleibt das ursprüngliche
                Fotoobjekt unverändert.
            </p>

            <ul>
                <li>
                    <strong>Stützpunkte:</strong>
                    Bestimmen den Verlauf der Kontur und
                    ermöglichen gezielte Formänderungen.
                </li>
                <li>
                    <strong>Bézierkurven:</strong>
                    Ermöglichen weiche, gekrümmte Übergänge.
                    Die Kontrollgriffe bestimmen Richtung
                    und Verlauf der Kurve.
                </li>
                <li>
                    <strong>Punktschutz:</strong>
                    Schützt wichtige Stützpunkte bei
                    automatischen Konturvereinfachungen.
                </li>
                <li>
                    <strong>Glätten:</strong>
                    Reduziert unruhige Konturverläufe.
                </li>
                <li>
                    <strong>Vereinfachen:</strong>
                    Reduziert die Anzahl der Stützpunkte.
                </li>
                <li>
                    <strong>Konturversatz:</strong>
                    Erweitert oder verkleinert die Kontur.
                </li>
            </ul>

            <p>
                Automatische Änderungen anhand der Vorschau
                kontrollieren und anschließend übernehmen
                oder abbrechen.
            </p>

            <p class="help-note">
                Nicht jede Freiform besitzt eine editierbare
                Vektorkontur. Freiformen auf Basis einer
                Bildmaske können weiterhin als normale
                Fotoobjekte bearbeitet werden.
            </p>

            <h3>18. Kantenweichheit bei Fotoformen</h3>

            <p>
                Die Kantenweichheit ermöglicht einen
                sanften Übergang zwischen Fotoöffnung
                und umgebender Vorlage.
                Anstelle einer harten Schnittkante
                entsteht ein teilweise transparenter
                Übergangsbereich.
            </p>

            <p>
                Kantenweichheit steht auch für Rechtecke,
                Kreise und Ovale über den Kontureditor
                zur Verfügung. Die Kontur muss dafür
                nicht zuvor verändert werden.
            </p>

            <p>
                Bei unterstützten Fotoformen mit
                bearbeitbarer Kontur wird die Maske
                nach einer Größenänderung neu berechnet.
                Die ursprüngliche Objektfarbe bleibt erhalten.
                Die eingestellte Kantenweichheit bleibt
                dabei in Vorlagenpixeln erhalten.
            </p>

            <p>
                Beispielsweise bleibt eine Kantenweichheit
                von 40 px auch nach einer Vergrößerung
                oder Verkleinerung bei 40 px.
                Dies gilt ebenfalls für unterstützte
                Gruppentransformationen.
            </p>

            <p>
                Verschieben, Drehen, Spiegeln und
                Änderungen des Ansichtszooms verändern
                die eingestellte Kantenweichheit nicht.
            </p>

            <p class="help-note">
                Bei rasterbasierten Freiformen ohne
                bearbeitbare Kontur wird die vorhandene
                Bildmaske einschließlich ihrer weichen
                Kanten gemeinsam skaliert.
            </p>

            <h3>19. Mehrere Fotoformen zusammenführen</h3>

            <p>
                Mehrere Fotoplatzhalter können zu einer
                gemeinsamen Freiform zusammengeführt werden.
                Dadurch kann dasselbe Kamerabild durch
                mehrere unterschiedliche Öffnungen
                sichtbar werden.
            </p>

            <ol>
                <li>
                    Mindestens zwei Fotoebenen auswählen.
                </li>
                <li>
                    Das Kontextmenü per Rechtsklick öffnen.
                </li>
                <li>
                    Fotoformen zusammenführen auswählen.
                </li>
            </ol>

            <p>
                Die ausgewählten Formen müssen sichtbar,
                entsperrt und ungruppiert sein.
                Sie müssen in der Ebenenreihenfolge
                unmittelbar aufeinanderfolgen.
                Andere Ebenen dürfen nicht dazwischenliegen.
            </p>

            <p>
                Überlappende Formen werden vereinigt.
                Räumlich getrennte Öffnungen bleiben
                als getrennte Ausschnitte innerhalb
                desselben Fotoplatzhalters erhalten.
            </p>

            <p>
                Die neue Freiform ersetzt die ursprünglichen
                Fotoobjekte. Ihre sichtbare Form und
                vorhandene weiche Kanten werden als
                gemeinsame Bildmaske übernommen.
            </p>

            <p>
                Die Zusammenführung kann mit Strg + Z
                rückgängig gemacht werden.
            </p>

            <p class="help-note">
                Die Zusammenführung ist keine Gruppierung.
                Es entsteht ein einziges Fotoobjekt ohne
                separat bearbeitbare Einzelkonturen.
                Eine kompatible Vorlage kann anschließend
                als native Einzelbildaktion an Photobooth
                übertragen werden.
            </p>

            <h3>20. Fotorahmen und Öffnungskonturen</h3>

            <p>
                Im Menü Ansicht können Öffnungskonturen
                und Fotorahmen ein- oder ausgeblendet werden.
            </p>

            <ul>
                <li>
                    <strong>Öffnungskonturen:</strong>
                    Verdeutlichen die tatsächliche Form
                    der späteren Fotoöffnungen.
                </li>
                <li>
                    <strong>Fotorahmen:</strong>
                    Zeigen die rechteckigen Bildbereiche
                    der ausgewählten Fotoplatzhalter.
                </li>
            </ul>

            <p>
                Fotorahmen und zugehörige Beschriftungen
                werden nur für ausgewählte Fotoobjekte
                angezeigt. Ohne Auswahl bleiben sie
                ausgeblendet.
            </p>

            <p>
                Diese Darstellungshilfen dienen ausschließlich
                der Bearbeitung im Designer und werden
                nicht in das PNG-Overlay exportiert.
            </p>

            <h3>21. Bekannte Einschränkungen</h3>

            <p>
                Photobooth 9.0.0 verarbeitet die Fotos
                einer Collage zunächst als rechteckige
                Bildbereiche. Das PNG-Overlay erzeugt
                anschließend die sichtbaren Fotoformen.
            </p>

            <p>
                Wenn sich die rechteckigen Begrenzungen
                verschiedener Fotoplatzhalter überschneiden,
                kann ein Foto teilweise im Ausschnitt
                eines anderen Fotos erscheinen.
                Dies ist auch möglich, wenn sich die
                sichtbaren Freiformen selbst nicht berühren.
            </p>

            <p>
                <strong>Empfehlung:</strong>
                Die rechteckigen Fotobereiche möglichst
                ohne Überschneidungen anordnen.
                Vorlagen mit einer Probeaufnahme prüfen.
            </p>

            <p>
                Individuelle Alphamasken pro Fotoplatzhalter
                sind als spätere Erweiterung vorgesehen.
            </p>

            <p class="help-note">
                Photobooth Designer dient zur Vorbereitung
                von Fotobox-Veranstaltungen.
                Vorlagen und Aktionen sollten vor Beginn
                einer Veranstaltung eingerichtet und
                mit einer Probeaufnahme geprüft werden.
            </p>
        `);
    };

    // Programminformationen

    $("helpAbout").onclick = () => {

        showHelp("Über Photobooth Designer", `
            <p>
                <strong>GitHub-Projektseite:</strong><br>
                <a href="https://github.com/micronano0/photobooth-designer"
                   target="_blank"
                   rel="noopener noreferrer">
                    micronano0/photobooth-designer ↗
                </a>
            </p>

            <div class="help-about-brand">
                <div class="help-about-logo">P</div>
                <h2>Photobooth Designer</h2>
                <p>Version 0.12.3</p>
            </div>

            <p>
                Grafischer Editor zur Erstellung
                individueller Fotobox-Vorlagen
                und Fotocollagen.
            </p>

            <table class="help-shortcuts-table">
                <tbody>
                    <tr>
                        <td>Zielsystem</td>
                        <td>Photobooth-App 9.0.0</td>
                    </tr>
                    <tr>
                        <td>Grafik-Engine</td>
                        <td>Fabric.js 7.4.0</td>
                    </tr>
                    <tr>
                        <td>ZIP-Engine</td>
                        <td>JSZip 3.10.1</td>
                    </tr>
                    <tr>
                        <td>Server</td>
                        <td>Photobooth-App / Python 3</td>
                    </tr>
                    <tr>
                        <td>Projektformat</td>
                        <td>JSON, Version 1</td>
                    </tr>
                    <tr>
                        <td>Betriebsart</td>
                        <td>Integriertes Photobooth-Plugin</td>
                    </tr>
                </tbody>
            </table>

            <p class="help-note">
                Photobooth Designer 0.12.3 ist für die
                Integration in Photobooth-App 9.0.0
                vorgesehen.
            </p>
        `);
    };

    console.log("Hilfemenue bereit.");

})();
