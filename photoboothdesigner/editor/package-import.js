"use strict";

const originalFileOpen = openDesign;

openDesign = async function(file) {

    if (!file || projectBusy()) return;

    if (!/\.zip$/i.test(file.name)) {
        return originalFileOpen(file);
    }

    try {

        const maxSize = 100 * 1024 * 1024;

        if (file.size > maxSize) {
            throw new Error("ZIP-Datei ist größer als 100 MB.");
        }

        status("Projektpaket wird gelesen ...");

        const zip = await JSZip.loadAsync(file);

        const candidates = Object.values(zip.files)
            .filter(entry =>
                !entry.dir &&
                /\.json$/i.test(entry.name) &&
                !/\.collage\.json$/i.test(entry.name) &&
                !entry.name.startsWith("__MACOSX/")
            );

        if (candidates.length !== 1) {
            throw new Error(
                "Keine eindeutige Designer-Projektdatei im ZIP."
            );
        }

        const entry = candidates[0];

        if (entry._data?.uncompressedSize > maxSize) {
            throw new Error("Projektdatei ist zu groß.");
        }

        const content = await entry.async("uint8array");

        if (content.byteLength > maxSize) {
            throw new Error("Projektdatei ist zu groß.");
        }

        const jsonFile = new File(
            [content],
            entry.name.split("/").pop(),
            {type: "application/json"}
        );

        await originalFileOpen(jsonFile);

    } catch (error) {

        status("Importfehler: " + error.message);
        alert(error.message);
    }
};

$("designFile").accept = ".json,.zip";

console.log("ZIP-Projektimport bereit");
