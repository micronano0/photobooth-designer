"use strict";

// Bearbeitbare Hintergrundebene

function syncBackgroundLayer() {

    const image = canvas.backgroundImage;

    $("bgColor").value = $("background").value;

    $("bgColor").disabled =
        $("background").disabled;

    $("bgTransparent").checked =
        $("transparentBackground").checked;

    $("bgMode").value =
        $("backgroundImageMode").value;

    $("bgMode").disabled = !image;

    $("bgRemove").disabled = !image;

    $("bgOpacity").disabled = !image;

    $("bgOpacity").value =
        $("backgroundImageOpacity").value;

    $("bgOpacityValue").textContent =
        $("backgroundImageOpacityValue").textContent;

    $("bgImageName").textContent =
        $("backgroundImageName").textContent;

    const thumbnail = $("bgThumbnail");

    thumbnail.hidden = !image;

    if (image) {

        const source = image.getSrc();

        if (thumbnail.getAttribute("src") !== source) {
            thumbnail.src = source;
        }

    } else {

        thumbnail.removeAttribute("src");
    }
}

// Vorhandene Hintergrundfunktionen erweitern

const originalSyncBackgroundControls =
    syncBackgroundControls;

syncBackgroundControls = function () {

    originalSyncBackgroundControls();

    syncBackgroundLayer();
};

const originalSyncBackgroundImageControls =
    syncBackgroundImageControls;

syncBackgroundImageControls = function () {

    originalSyncBackgroundImageControls();

    syncBackgroundLayer();
};

// Bedienelemente mit bestehender Verwaltung verbinden

$("bgColor").oninput = () => {

    $("background").value = $("bgColor").value;

    $("background").oninput();

    syncBackgroundLayer();
};

$("bgTransparent").onchange = () => {

    $("transparentBackground").checked =
        $("bgTransparent").checked;

    $("transparentBackground").onchange();

    syncBackgroundLayer();
};

$("bgLoad").onclick = () => {

    $("loadBackgroundImage").click();
};

$("bgRemove").onclick = () => {

    $("removeBackgroundImage").click();
};

$("bgMode").onchange = () => {

    $("backgroundImageMode").value =
        $("bgMode").value;

    $("backgroundImageMode").onchange();

    syncBackgroundLayer();
};

$("bgOpacity").oninput = () => {

    $("backgroundImageOpacity").value =
        $("bgOpacity").value;

    $("backgroundImageOpacity").oninput();

    syncBackgroundLayer();
};

$("bgOpacity").onchange = () => {

    $("backgroundImageOpacity").onchange();

    syncBackgroundLayer();
};

$("backgroundImageOpacity").addEventListener(
    "input", syncBackgroundLayer
);

$("backgroundImageMode").addEventListener(
    "change", syncBackgroundLayer
);

// Hintergrundauswahl beim Objektwechsel verlassen

function leaveBackgroundSelection() {

    if (!backgroundSelected) return;

    backgroundSelected = false;

    updateProperties();
    updateLayers();
}

canvas.on("selection:created", () => {

    backgroundSelected = false;

    updateProperties();
    updateLayers();
});

canvas.on("selection:updated", () => {

    backgroundSelected = false;

    updateProperties();
    updateLayers();
});

canvas.on("mouse:down", leaveBackgroundSelection);

// Eigenschaften beim Öffnen synchronisieren

const originalBackgroundUpdateProperties =
    updateProperties;

updateProperties = function (...args) {

    const result =
        originalBackgroundUpdateProperties.apply(this, args);

    if (backgroundSelected) {

        syncBackgroundLayer();
    }

    return result;
};

syncBackgroundLayer();
updateLayers();

console.log("Bearbeitbare Hintergrundebene bereit");

// Hintergrundeinstellungen in beide Richtungen synchronisieren

for (const id of [
    "background",
    "transparentBackground",
    "backgroundImageMode",
    "backgroundImageOpacity"
]) {

    for (const eventName of ["input", "change"]) {

        $(id).addEventListener(eventName, () => {
            queueMicrotask(syncBackgroundLayer);
        });
    }
}

// Beim Öffnen des Vorlagenmenüs aktualisieren

for (const menu of document.querySelectorAll("details.menu")) {

    menu.addEventListener("toggle", () => {

        if (!menu.open) return;

        if (!menu.contains($("background"))) return;

        syncBackgroundControls();
        syncBackgroundImageControls();
        syncBackgroundLayer();
    });
}


// Hintergrundbildvorschau im Vorlagenmenü

const originalSyncBackgroundLayer = syncBackgroundLayer;

syncBackgroundLayer = function () {

    originalSyncBackgroundLayer();

    const image = canvas.backgroundImage;
    const thumbnail = $("menuBgThumbnail");

    thumbnail.hidden = !image;

    if (image) {

        const source = image.getSrc();

        if (thumbnail.getAttribute("src") !== source) {
            thumbnail.src = source;
        }

    } else {

        thumbnail.removeAttribute("src");
    }
};

syncBackgroundLayer();
