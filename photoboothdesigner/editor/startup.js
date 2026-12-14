"use strict";

async function initializeDesigner() {

    try {

        document.body.inert = true;

        try {
            await startAutoSave();
            await initializeHistory();
        } finally {
            document.body.inert = false;
        }

        FreeformSoftEdgeEvents.install();

        console.log("Designer-Initialisierung abgeschlossen.");

    } catch (error) {

        console.error("Designer-Initialisierung fehlgeschlagen:", error);
        status("Initialisierungsfehler: " + error.message);
    }
}

initializeDesigner();
