"use strict";

const HISTORY_MAX_STEPS = 50;
const HISTORY_MAX_BYTES = 64 * 1024 * 1024;

let historyEntries = [];
let historyIndex = -1;
let historyBusy = false;
let historyTimer = null;
let historyReady = false;

function historySnapshot() {
    return JSON.stringify(serializeDesign());
}

// Gemeinsamer Bildspeicher fuer die History.

const historyImages = new Map();
const historyImageIds = new Map();

let historyImageCounter = 0;

function historyImageObjects(design) {

    const objects = [...(design.canvas.objects || [])];

    if (design.canvas.backgroundImage) {
        objects.push(design.canvas.backgroundImage);
    }

    return objects.filter(
        obj => String(obj.type).toLowerCase() === "image"
    );
}

function historyPack(snapshot) {

    const design = JSON.parse(snapshot);

    for (const obj of historyImageObjects(design)) {

        const source = obj.src;

        if (typeof source !== "string" ||
            !source.startsWith("data:image/")) {
            continue;
        }

        let id = historyImageIds.get(source);

        if (!id) {

            id = "history-image-" + (++historyImageCounter);

            historyImages.set(id, source);
            historyImageIds.set(source, id);
        }

        obj.src = id;
    }

    return JSON.stringify(design);
}

function historyUnpack(entry) {

    const design = JSON.parse(entry);

    for (const obj of historyImageObjects(design)) {

        if (typeof obj.src !== "string" ||
            !obj.src.startsWith("history-image-")) {
            continue;
        }

        const source = historyImages.get(obj.src);

        if (source === undefined) {
            throw new Error("History-Bilddaten fehlen.");
        }

        obj.src = source;
    }

    return design;
}

function historyCleanupImages() {

    const used = new Set();

    for (const entry of historyEntries) {

        const design = JSON.parse(entry);

        for (const obj of historyImageObjects(design)) {

            if (historyImages.has(obj.src)) {
                used.add(obj.src);
            }
        }
    }

    for (const [id, source] of historyImages) {

        if (!used.has(id)) {

            historyImages.delete(id);
            historyImageIds.delete(source);
        }
    }
}

function historyBytes() {

    let total = historyEntries.reduce(
        (sum, entry) => sum + entry.length * 2,
        0
    );

    for (const source of historyImages.values()) {
        total += source.length * 2;
    }

    return total;
}

function historyStatistics() {

    const snapshotBytes = historyEntries.reduce(
        (sum, entry) => sum + entry.length * 2,
        0
    );

    let imageBytes = 0;

    for (const source of historyImages.values()) {
        imageBytes += source.length * 2;
    }

    return {
        entries: historyEntries.length,
        index: historyIndex,
        images: historyImages.size,
        snapshotMB: (snapshotBytes / 1048576).toFixed(3),
        imageMB: (imageBytes / 1048576).toFixed(3),
        totalMB: (historyBytes() / 1048576).toFixed(3),
        limitMB: HISTORY_MAX_BYTES / 1048576
    };
}

function updateHistoryButtons() {
    $("undo").disabled =
        historyBusy || historyIndex <= 0;

    $("redo").disabled =
        historyBusy ||
        historyIndex >= historyEntries.length - 1;

    const undoCount = Math.max(0, historyIndex);
    const redoCount = Math.max(
        0, historyEntries.length - historyIndex - 1
    );

    $("historyStatus").textContent =
        undoCount + " zurück | " +
        redoCount + " vor";
}

function recordHistory() {

    if (
        typeof autoSaveRecoveryBlocked !== "undefined" &&
        autoSaveRecoveryBlocked
    ) {
        return;
    }


    if (
        typeof FreeformSoftEdgeEvents !== "undefined" &&
        FreeformSoftEdgeEvents.isPending()
    ) {
        return;
    }

    clearTimeout(historyTimer);

    if (!historyReady || historyBusy || storageBusy) {
        return;
    }

    try {
        const snapshot = historyPack(historySnapshot());

        if (snapshot === historyEntries[historyIndex]) {
            return;
        }

        // Nach Undo und neuer Bearbeitung
        // wird der bisherige Redo-Zweig verworfen.

        historyEntries.splice(historyIndex + 1);

        historyEntries.push(snapshot);
        historyIndex = historyEntries.length - 1;

        historyCleanupImages();

        while (
            historyEntries.length > HISTORY_MAX_STEPS + 1 ||
            (
                historyEntries.length > 1 &&
                historyBytes() > HISTORY_MAX_BYTES
            )
        ) {
            historyEntries.shift();
            historyIndex--;

            historyCleanupImages();
        }

        updateHistoryButtons();

    } catch (error) {
        status("Historienfehler: " + error.message);
    }
}

function scheduleHistory() {

    if (
        typeof autoSaveRecoveryBlocked !== "undefined" &&
        autoSaveRecoveryBlocked
    ) {
        return;
    }


    if (
        typeof FreeformSoftEdgeEvents !== "undefined" &&
        FreeformSoftEdgeEvents.isPending()
    ) {
        return;
    }

    if (!historyReady || historyBusy || storageBusy) {
        return;
    }

    clearTimeout(historyTimer);

    historyTimer = setTimeout(recordHistory, 350);
}

function resetHistory() {
    clearTimeout(historyTimer);

    const snapshot = historyPack(historySnapshot());

    historyEntries = [snapshot];
    historyIndex = 0;

    historyCleanupImages();

    updateHistoryButtons();
}

function historyChangedObjects(before, after) {

    const previous = before.canvas.objects || [];
    const restored = after.canvas.objects || [];

    const previousById = new Map(
        previous.map(obj => [obj.designerId, obj])
    );

    const changed = [];

    for (const obj of restored) {
        const old = previousById.get(obj.designerId);

        if (
            !old ||
            JSON.stringify(old) !== JSON.stringify(obj)
        ) {
            changed.push(obj.designerId);
        }
    }

    // Reine Änderungen der Ebenenreihenfolge erkennen.
    if (
        changed.length === 0 &&
        previous.length === restored.length
    ) {
        for (let n = 0; n < restored.length; n++) {
            if (
                previous[n].designerId !==
                restored[n].designerId
            ) {
                changed.push(restored[n].designerId);
            }
        }
    }

    return changed;
}

function selectHistoryObjects(ids) {

    canvas.discardActiveObject();

    const wanted = new Set(ids);

    const objects = canvas.getObjects().filter(
        obj =>
            wanted.has(obj.designerId) &&
            obj.visible &&
            obj.selectable &&
            !obj.designerLocked
    );

    if (objects.length === 1) {
        canvas.setActiveObject(objects[0]);

    } else if (objects.length > 1) {
        const selection = new fabric.ActiveSelection(
            objects,
            {canvas}
        );

        canvas.setActiveObject(selection);
    }

    updateProperties();
    updateLayers();
    updateAlignmentButtons();

    canvas.requestRenderAll();

    return objects;
}

async function moveHistory(direction) {
    if (
        typeof FreeformSoftEdgeEvents !== "undefined" &&
        FreeformSoftEdgeEvents.isPending()
    ) {
        return;
    }

    if (!historyReady || historyBusy || storageBusy) {
        return;
    }

    // Noch nicht erfasste Änderungen übernehmen.
    recordHistory();

    const target = historyIndex + direction;

    if (target < 0 ||
        target >= historyEntries.length) {
        return;
    }

    historyBusy = true;

    clearTimeout(historyTimer);
    clearTimeout(storageTimer);

    document.body.classList.add("history-busy");

    updateHistoryButtons();

    try {
        const design = historyUnpack(
            historyEntries[target]
        );

        const before = historyUnpack(
            historyEntries[historyIndex]
        );

        const changedIds = historyChangedObjects(
            before, design
        );

        const restored = await restoreDesign(design);

        if (!restored) {
            throw new Error(
                "Vorlage konnte nicht wiederhergestellt werden."
            );
        }

        historyIndex = target;

        const affected = selectHistoryObjects(changedIds);

        autoSave();

        const action = direction < 0
            ? "Rückgängig"
            : "Wiederholt";

        const names = affected.map(
            obj => obj.designerName || "Objekt"
        );

        status(
            action +
            (names.length
                ? ": " + names.join(", ")
                : ": Vorlagenänderung")
        );

    } catch (error) {
        status("Historienfehler: " + error.message);

    } finally {
        historyBusy = false;

        document.body.classList.remove(
            "history-busy"
        );

        updateHistoryButtons();
    }
}

$("undo").onclick = () => moveHistory(-1);
$("redo").onclick = () => moveHistory(1);

// Abgeschlossene Objektänderungen

[
    "object:added",
    "object:removed",
    "object:modified",
    "text:editing:exited"
].forEach(event => {
    canvas.on(event, recordHistory);
});

canvas.on("text:changed", scheduleHistory);

// Änderungen über die Benutzeroberfläche

document.addEventListener("input", scheduleHistory);
document.addEventListener("change", recordHistory);
document.addEventListener("click", recordHistory);

// Tastenkombinationen



// Neue Vorlage beginnt mit eigener Historie.

const originalNewDesign = $("newDesign").onclick;

$("newDesign").onclick = async () => {
    const before = historySnapshot();

    await originalNewDesign();

    if (historySnapshot() !== before) {
        resetHistory();
    }
};

// Geladene Vorlagen beginnen ebenfalls
// mit einer neuen Historie.

const originalLoadDesign = $("designFile").onchange;

$("designFile").onchange = async () => {
    const before = historySnapshot();

    await originalLoadDesign();

    if (historySnapshot() !== before) {
        resetHistory();
    }
};

// Warten, bis die automatische
// Vorlagenwiederherstellung abgeschlossen ist.

async function initializeHistory() {
    while (storageBusy) {
        await new Promise(
            resolve => setTimeout(resolve, 100)
        );
    }

    historyReady = true;

    resetHistory();

    console.log(
        "Änderungshistorie v0.8.4 bereit"
    );
}
