"use strict";

const STORAGE_KEY = "photobooth-designer-autosave-v1";

const CUSTOM_PROPERTIES = [
    "designerName",
    "designerType",
    "designerShape",
    "designerLocked",
    "designerId",
    "designerDetectedShape",
    "designerContours",
    "designerFrameMode",
    "designerFramePresets",
    "designerIsOverlay",
    "designerGroupId",
    "designerGroupName",
    "designerFreeformGeometry",
    "designerFreeformSoftEdge",
    "designerFreeformColor"
];

let storageBusy = false;
let autoSaveRecoveryBlocked = false;
let storageTimer = null;
let lastSavedJSON = "";
let autoSaveReady = false;
let autoSaveQueue = Promise.resolve();
let autoSaveRevision = 0;
let autoSavePending = false;
let currentServerProject = null;

function storageStatus(message) {
    $("saveStatus").textContent = message;
}

let designerIdCounter = 0;

function newDesignerId() {
    return "obj-" +
        Date.now().toString(36) + "-" +
        (++designerIdCounter).toString(36) + "-" +
        Math.random().toString(36).slice(2, 12);
}

function ensureDesignerIds() {
    const used = new Set();

    for (const obj of canvas.getObjects()) {
        if (
            typeof obj.designerId !== "string" ||
            !obj.designerId ||
            used.has(obj.designerId)
        ) {
            do {
                obj.designerId = newDesignerId();
            } while (used.has(obj.designerId));
        }

        used.add(obj.designerId);
    }
}

function serializeDesign() {
    ensureDesignerIds();

    return {
        format: "photobooth-designer",
        version: 1,
        name: $("designName").value.trim()
            || "Unbenannte Vorlage",
        width: designWidth,
        height: designHeight,
        counters: {
            photo: photoCounter,
            text: textCounter,
            image: imageCounter
        },
        canvas: canvas.toObject([
            ...CUSTOM_PROPERTIES,
            "designerBackgroundName",
            "designerBackgroundMode"
        ])
    };
}


function canSaveOrExport() {

    if (autoSaveRecoveryBlocked) {

        status(
            "Speichern und Export gesperrt: " +
            "Bitte eine intakte Vorlage laden " +
            "oder ein neues Projekt erstellen."
        );

        return false;
    }

    if (
        storageBusy ||
        historyBusy ||
        (
            typeof FreeformSoftEdgeEvents !== "undefined" &&
            FreeformSoftEdgeEvents.isPending()
        ) ||
        (
            typeof FreeformSoftEdgeController !== "undefined" &&
            FreeformSoftEdgeController.isBusy()
        )
    ) {

        status(
            "Bitte laufende Bearbeitung abwarten."
        );

        return false;
    }

    return true;
}

function saveDesign() {
    if (!canSaveOrExport()) return;

    try {
        const design = serializeDesign();

        const filename = design.name.replace(
            /[\\/:*?"<>|]/g, "_"
        ) + ".json";

        const blob = new Blob(
            [JSON.stringify(design, null, 2)],
            {type: "application/json"}
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = filename;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        storageStatus("JSON-Download gestartet");
        status("Vorlage exportiert: " + filename);

    } catch (error) {
        status("Speicherfehler: " + error.message);
    }
}


function validateFreeformGeometry(obj) {

    if (obj.designerFreeformColor !== undefined) {

        if (
            obj.designerType !== "photo" ||
            obj.designerShape !== "freeform" ||
            typeof obj.designerFreeformColor !== "string" ||
            !/^#[0-9a-f]{6}$/i.test(
                obj.designerFreeformColor
            )
        ) {
            throw new Error(
                "Ungueltige Freiform-Farbe."
            );
        }
    }

    const geometry = obj.designerFreeformGeometry;

    // Freiformen ohne Vektordaten bleiben kompatibel.
    if (geometry === undefined) return;

    if (
        obj.designerType !== "photo" ||
        obj.designerShape !== "freeform"
    ) {
        throw new Error("Ungueltige Freiform-Geometrie.");
    }

    // Zentrale Validierung fuer Version 1 und 2.
    FreeformGeometry.validateGeometry(geometry);
}


function validateFreeformSoftEdge(obj) {

    const settings = obj.designerFreeformSoftEdge;

    // Aeltere Projekte bleiben kompatibel.

    if (settings === undefined) return;

    if (
        obj.designerType !== "photo" ||
        obj.designerShape !== "freeform" ||
        String(obj.type).toLowerCase() !== "image" ||
        obj.designerFreeformGeometry === undefined
    ) {
        throw new Error(
            "Ungueltige Freiform-Kantenweichheit."
        );
    }

    if (
        !settings ||
        typeof settings !== "object" ||
        Array.isArray(settings) ||
        Object.keys(settings).length !== 2 ||
        !Object.hasOwn(settings,"width") ||
        !Object.hasOwn(settings,"direction")
    ) {
        throw new Error(
            "Ungueltige Kantenweichheitsdaten."
        );
    }

    FreeformSoftEdge.validateSettings(settings);
}


function validateDesign(design) {
    if (!design ||
        design.format !== "photobooth-designer" ||
        design.version !== 1) {
        throw new Error("Unbekanntes Vorlagenformat.");
    }

    if (!Number.isInteger(design.width) ||
        !Number.isInteger(design.height) ||
        design.width < 100 || design.width > 8000 ||
        design.height < 100 || design.height > 8000) {
        throw new Error("Ungültige Arbeitsflächengröße.");
    }

    if (!design.canvas ||
        !Array.isArray(design.canvas.objects)) {
        throw new Error("Objektdaten fehlen.");
    }

    if (design.canvas.objects.length > 500) {
        throw new Error("Zu viele Objekte.");
    }

    if (design.canvas.overlayImage ||
        design.canvas.clipPath ||
        typeof design.canvas.background !== "string") {
        throw new Error("Nicht unterstützte Canvas-Daten.");
    }


    const bg = design.canvas.backgroundImage;

    if (bg) {
        if (String(bg.type).toLowerCase() !== "image" ||
            !/^data:image\/(png|jpeg|webp);base64,/i
                .test(bg.src || "") ||
            bg.clipPath || bg.shadow ||
            bg.filters?.length ||
            bg.resizeFilter ||
            typeof bg.fill === "object" && bg.fill !== null ||
            typeof bg.stroke === "object" && bg.stroke !== null) {
            throw new Error("Ungültiges Hintergrundbild.");
        }

        if (bg.designerBackgroundMode !== undefined &&
            !["contain", "cover", "stretch"]
                .includes(bg.designerBackgroundMode)) {
            throw new Error("Ungültiger Hintergrundmodus.");
        }
    }

    for (const obj of design.canvas.objects) {

        validateFreeformGeometry(obj);
        validateFreeformSoftEdge(obj);

        if (obj.designerGroupId !== undefined) {

            if (
                typeof obj.designerGroupId !== "string" ||
                !/^grp-[a-zA-Z0-9-]{1,120}$/
                    .test(obj.designerGroupId) ||
                typeof obj.designerGroupName !== "string" ||
                !obj.designerGroupName.trim() ||
                obj.designerGroupName.length > 120
            ) {
                throw new Error("Ungültige Gruppendaten.");
            }

        } else if (obj.designerGroupName !== undefined) {

            throw new Error("Gruppen-ID fehlt.");
        }

        const type = String(obj.type).toLowerCase();

        if (!["rect", "ellipse", "itext", "image"]
                .includes(type)) {
            throw new Error("Unbekannter Objekttyp.");
        }

        if (obj.clipPath || obj.shadow ||
            obj.filters?.length ||
            obj.resizeFilter ||
            typeof obj.fill === "object" && obj.fill !== null ||
            typeof obj.stroke === "object" && obj.stroke !== null) {
            throw new Error("Nicht unterstützte Objekteigenschaften.");
        }

        if (type === "image" &&
            !/^data:image\/(png|jpeg|webp);base64,/i
                .test(obj.src || "")) {
            throw new Error(
                "Nur eingebettete Grafiken sind erlaubt."
            );
        }
    }
}

function restoreCounters(design) {
    const objects = canvas.getObjects();

    function highest(type, prefix) {
        return Math.max(
            0,
            objects.filter(o => o.designerType === type).length,
            ...objects
                .filter(o => o.designerType === type)
                .map(o => {
                    const match = String(o.designerName)
                        .match(new RegExp("^" + prefix + " (\\d+)$"));

                    return match ? Number(match[1]) : 0;
                })
        );
    }

    photoCounter = Math.max(
        objects.filter(
            o => o.designerType === "photo"
        ).length,

        ...objects.filter(
            o => o.designerType === "photo"
        ).map(o => {
            const match = String(o.designerName)
                .match(/ (\d+)$/);

            return match ? Number(match[1]) : 0;
        }),
        Number(design.counters?.photo) || 0
    );

    textCounter = Math.max(
        highest("text", "Text"),
        Number(design.counters?.text) || 0
    );

    imageCounter = Math.max(
        highest("image", "Grafik"),
        Number(design.counters?.image) || 0
    );
}

async function applyDesign(design) {
    validateDesign(design);

    canvas.discardActiveObject();

    await canvas.loadFromJSON(
        design.canvas,
        (serialized, object) => {
            for (const key of CUSTOM_PROPERTIES) {
                if (serialized[key] !== undefined) {
                    object[key] = serialized[key];
                }
            }
        }
    );

    designWidth = design.width;
    designHeight = design.height;

    if (canvas.backgroundImage) {
        const bg = design.canvas.backgroundImage;

        canvas.backgroundImage.designerBackgroundName =
            bg?.designerBackgroundName || "Hintergrundbild";

        canvas.backgroundImage.designerBackgroundMode =
            bg?.designerBackgroundMode || "cover";

        fitBackgroundImage();
    }

    syncBackgroundImageControls();


    $("width").value = designWidth;
    $("height").value = designHeight;

    $("designName").value =
        String(design.name || "Unbenannte Vorlage")
            .slice(0, 120);

    syncBackgroundControls();

    restoreCounters(design);

    ensureDesignerIds();

    canvas.getObjects().forEach(applyLayerState);

    canvas.getObjects().forEach(obj => obj.setCoords());

    updateCanvas();
    updateProperties();
    updateLayers();
}

async function restoreDesign(design) {
    if (storageBusy) return false;

    validateDesign(design);

    const previous = serializeDesign();

    storageBusy = true;
    clearTimeout(storageTimer);

    try {

        await ensureDesignFonts(design.canvas);

        try {

            await applyDesign(design);

        } catch (error) {

            await applyDesign(previous);
            throw error;
        }

        autoSaveRecoveryBlocked = false;

        return true;

    } finally {
        storageBusy = false;
    }
}

async function openDesign(file) {
    if (!file || storageBusy) return;

    try {
        if (file.size > 100 * 1024 * 1024) {
            throw new Error("Vorlage ist größer als 100 MB.");
        }

        const design = JSON.parse(await file.text());

        validateDesign(design);

        if (!await confirmProjectChange()) return;

        if (!await restoreDesign(design)) return;

        currentServerProject = null;

        status("Vorlage geöffnet: " + design.name);
        autoSave();

    } catch (error) {
        status("Ladefehler: " + error.message);
    }
}

async function newDesign() {

    if (projectBusy()) return;

    if (!await confirmProjectChange()) return;

    storageBusy = true;

    try {
        canvas.discardActiveObject();
        canvas.clear();
        canvas.backgroundImage = undefined;
        syncBackgroundImageControls();


        canvas.backgroundColor = "#ffffff";

        designWidth = 2400;
        designHeight = 1600;

        photoCounter = 0;
        textCounter = 0;
        imageCounter = 0;

        $("width").value = designWidth;
        $("height").value = designHeight;
        $("background").value = "#ffffff";
        syncBackgroundControls();
        $("designName").value = "Unbenannte Vorlage";

        updateCanvas();
        updateProperties();
        updateLayers();

    } finally {
        storageBusy = false;
    }

    currentServerProject = null;

    autoSaveRecoveryBlocked = false;

    markProjectSaved();
    resetHistory();
    autoSave();

    status("Neue Vorlage erstellt.");
}



function autoSave() {

    if (
        !autoSaveReady ||
        storageBusy ||
        autoSaveRecoveryBlocked ||
        (
            typeof FreeformSoftEdgeEvents !== "undefined" &&
            FreeformSoftEdgeEvents.isPending()
        )
    ) {
        return Promise.resolve(false);
    }

    let json;

    try {
        const design = serializeDesign();

        design.serverProject = currentServerProject;
        design.savedProjectSignature = savedProjectSignature;

        json = JSON.stringify(design);

    } catch (error) {

        console.error("Autosave:", error);
        updateProjectSaveStatus(false);

        return Promise.resolve(false);
    }

    const revision = ++autoSaveRevision;

    autoSavePending = true;
    updateProjectSaveStatus(null);

    autoSaveQueue = autoSaveQueue.then(async () => {

        if (revision !== autoSaveRevision) return false;

        try {

            if (json !== lastSavedJSON) {

                await AutoSaveDB.write(json);
                lastSavedJSON = json;
            }

            if (revision === autoSaveRevision) {

                autoSavePending = false;
                updateProjectSaveStatus(true);
            }

            return true;

        } catch (error) {

            console.error("Autosave IndexedDB:", error);

            if (revision === autoSaveRevision) {

                autoSavePending = false;
                updateProjectSaveStatus(false);
            }

            return false;
        }
    });

    return autoSaveQueue;
}

function scheduleAutoSave() {

    if (
        typeof FreeformSoftEdgeEvents !== "undefined" &&
        FreeformSoftEdgeEvents.isPending()
    ) {
        return;
    }

    if (storageBusy) return;

    clearTimeout(storageTimer);

    storageTimer = setTimeout(autoSave, 800);
}

$("saveDesign").onclick = saveDesign;
$("newDesign").onclick = newDesign;


$("loadDesign").onclick = () => {
    if (!storageBusy) $("designFile").click();
};

$("designFile").onchange = async () => {
    const file = $("designFile").files[0];
    $("designFile").value = "";
    await openDesign(file);
};

[
    "object:added",
    "object:removed",
    "object:modified",
    "text:changed"
].forEach(event => {
    canvas.on(event, scheduleAutoSave);
});

document.addEventListener("input", scheduleAutoSave);
document.addEventListener("change", scheduleAutoSave);
document.addEventListener("click", scheduleAutoSave);

window.addEventListener("pagehide", autoSave);

async function initializeStorage() {
    try {
        const saved = await AutoSaveDB.restore();

        if (!saved) return;

        const design = JSON.parse(saved);

        if (!await restoreDesign(design)) return;

        currentServerProject =
            typeof design.serverProject === "string"
                ? design.serverProject
                : null;

        savedProjectSignature =
            typeof design.savedProjectSignature === "string"
                ? design.savedProjectSignature
                : null;

        lastSavedJSON = saved;

        updateProjectSaveStatus();
        status("Automatische Wiederherstellung erfolgreich.");

    } catch (error) {
        autoSaveRecoveryBlocked = true;

        storageStatus("Wiederherstellung fehlgeschlagen");

        status(error.message);

        alert(
            "Automatische Wiederherstellung fehlgeschlagen. " +
            error.message +
            " Die bisherige automatische Sicherung bleibt erhalten."
        );
    }
}

async function startAutoSave() {

    markProjectSaved();

    await initializeStorage();

    autoSaveReady = true;

    if (!autoSaveRecoveryBlocked) {
        updateProjectSaveStatus();
    }
}

console.log("Vorlagenverwaltung v0.4.0 bereit");
