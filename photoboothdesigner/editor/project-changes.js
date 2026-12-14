"use strict";

// Vergleichswert des zuletzt gespeicherten Projekts.

let savedProjectSignature = null;

function projectSignature(design = serializeDesign()) {

    const json = JSON.stringify(design);

    let a = 2166136261;
    let b = 5381;

    for (let i = 0; i < json.length; i++) {
        const c = json.charCodeAt(i);

        a = Math.imul(a ^ c, 16777619);
        b = Math.imul(b, 33) ^ c;
    }

    return json.length + ":" +
        (a >>> 0).toString(16) + ":" +
        (b >>> 0).toString(16);
}

function hasUnsavedChanges() {

    return projectSignature() !== savedProjectSignature;
}

function markProjectSaved(design = serializeDesign()) {

    savedProjectSignature = projectSignature(design);
}

function updateProjectSaveStatus(localOK = true) {

    const element = $("saveStatus");
    const dirty = hasUnsavedChanges();

    element.classList.toggle("project-dirty", dirty);
    element.classList.toggle("project-clean", !dirty);

    if (dirty) {

        element.textContent = localOK === null
            ? "Ungespeicherte Änderungen | Autosave läuft ..."
            : localOK
                ? "Ungespeicherte Änderungen | Lokal gesichert"
                : "Ungespeicherte Änderungen | Autosave fehlgeschlagen";

    } else {

        element.textContent = currentServerProject
            ? "Projekt gespeichert"
            : "Neue Vorlage";
    }

    element.title = currentServerProject ||
        "Noch keine Projektdatei zugeordnet";
}


// Gemeinsamer Dialog für alle Projektwechsel.

async function confirmProjectChange() {

    if (!hasUnsavedChanges()) return true;

    const dialog = $("saveChangesDialog");

    if (dialog.open) return false;

    const decision = await new Promise(resolve => {

        dialog.returnValue = "cancel";

        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue);
        }, {once: true});

        dialog.showModal();
    });

    if (decision === "discard") return true;

    if (decision !== "save") return false;

    const saved = await saveServerProject(false, true);

    return saved === true && !hasUnsavedChanges();
}


// Browserwarnung beim Verlassen der Seite.

window.addEventListener("beforeunload", event => {

    if (!autoSaveReady || storageBusy) return;

    if (!hasUnsavedChanges() && !autoSavePending) return;

    autoSave();

    event.preventDefault();
    event.returnValue = "";
});

console.log("Projekt-Aenderungserkennung bereit");
