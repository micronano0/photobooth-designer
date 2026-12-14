"use strict";

const $ = id => document.getElementById(id);

let designWidth = 2400;
let designHeight = 1600;
let photoCounter = 0;

const canvas = new fabric.Canvas("canvas", {
    backgroundColor: "#ffffff",
    preserveObjectStacking: true,
    selection: true,
    selectionKey: "shiftKey",
    uniformScaling: false,
    targetFindTolerance: 2
});

function status(message) {
    $("status").textContent = message;
}

function updateCanvas() {
    let zoom = Number($("zoom").value);

    if ($("zoom").value === "fit") {

        const workspace = document.querySelector(".workspace");
        const style = getComputedStyle(workspace);

        const availableWidth = workspace.clientWidth
            - parseFloat(style.paddingLeft)
            - parseFloat(style.paddingRight) - 8;

        const availableHeight = workspace.clientHeight
            - parseFloat(style.paddingTop)
            - parseFloat(style.paddingBottom) - 8;

        zoom = Math.max(
            0.001,
            Math.min(
                availableWidth / designWidth,
                availableHeight / designHeight,
                1
            )
        );
    }

    canvas.setDimensions({
        width: Math.round(designWidth * zoom),
        height: Math.round(designHeight * zoom)
    });

    canvas.setViewportTransform([
        zoom, 0, 0, zoom, 0, 0
    ]);

    canvas.requestRenderAll();

    status(
        designWidth + " × " + designHeight +
        " px | Zoom: " + Math.round(zoom * 100) +
        " % | Objekte: " + canvas.getObjects().length
    );
}

function resizeCanvas() {
    const w = Number($("width").value);
    const h = Number($("height").value);

    if (!Number.isInteger(w) || !Number.isInteger(h) ||
        w < 100 || h < 100 || w > 8000 || h > 8000) {
        status("Ungültige Arbeitsflächengröße.");
        return;
    }

    designWidth = w;
    designHeight = h;

    fitBackgroundImage();

    updateCanvas();
}


function photoShapeName(shape) {
    const names = {
        rectangle: "Rechteck",
        rechteck: "Rechteck",
        circle: "Kreis",
        kreis: "Kreis",
        ellipse: "Oval",
        oval: "Oval",
        quadrat: "Quadrat",
        square: "Quadrat",
        freeform: "Freiform",
        freiform: "Freiform"
    };

    const key = String(shape || "").toLowerCase();

    if (key.includes("abgerundet") ||
        key.includes("rounded")) {
        return key.includes("quadrat")
            ? "Abgerundetes Quadrat"
            : "Abgerundetes Rechteck";
    }

    return names[key] || "Foto";
}

function addPhoto(
    shape = "rectangle",
    source = null,
    detectedShape = null
) {
    photoCounter++;

    let w = Math.round(designWidth * 0.35);
    let h = Math.round(designHeight * 0.35);

    if (shape === "circle") {
        w = h = Math.round(
            Math.min(designWidth, designHeight) * 0.35
        );
    }

    const options = {
        left: designWidth / 2,
        top: designHeight / 2,
        originX: "center",
        originY: "center",
        fill: ({
            rectangle: "#438bd1",
            circle: "#e69a36",
            ellipse: "#65b96e"
        })[shape] || "#91b5ce",
        strokeWidth: 0,
        cornerColor: "#ffffff",
        cornerStrokeColor: "#2479bd",
        borderColor: "#2479bd",
        transparentCorners: false,
        cornerSize: 10,
        lockScalingFlip: true
    };

    let photo;

    if (shape === "rectangle") {
        photo = new fabric.Rect({
            ...options,
            width: w,
            height: h
        });
    } else {
        photo = new fabric.Ellipse({
            ...options,
            rx: w / 2,
            ry: h / 2
        });
    }

    photo.designerName =
        photoShapeName(detectedShape || shape) +
        " " + photoCounter;

    photo.designerDetectedShape =
        detectedShape || shape;
    photo.designerType = "photo";
    photo.designerShape = shape;

    if (source) {
        photo.set({
            left: source.left + 60,
            top: source.top + 60,
            scaleX: source.width * source.scaleX / photo.width,
            scaleY: source.height * source.scaleY / photo.height,
            angle: source.angle,
            fill: source.fill
        });
    }

    canvas.add(photo);
    canvas.setActiveObject(photo);
    photo.setCoords();

    updateProperties();
    updateCanvas();
    updateLayers();

    return photo;
}

function applyLayerState(obj) {
    const locked = obj.designerLocked === true;

    obj.set({
        selectable: !locked && obj.visible,
        evented: !locked && obj.visible,
        perPixelTargetFind:
            obj.designerType === "image" ||
            obj.designerShape === "freeform",
        lockMovementX: locked,
        lockMovementY: locked,
        lockScalingX: locked,
        lockScalingY: locked,
        lockRotation: locked
    });

    obj.setCoords();
}

function toggleLayerState(obj, action) {
    if (typeof historyBusy !== "undefined" &&
        (historyBusy || storageBusy)) return;

    if (typeof recordHistory === "function") {
        recordHistory();
    }

    if (canvas.getActiveObjects().includes(obj)) {
        canvas.discardActiveObject();
    }

    if (action === "lock") {
        obj.designerLocked = !obj.designerLocked;
    }

    if (action === "visibility") {
        obj.set("visible", !obj.visible);
    }

    applyLayerState(obj);

    canvas.requestRenderAll();
    updateProperties();
    updateLayers();

    if (typeof updateAlignmentButtons === "function") {
        updateAlignmentButtons();
    }

    if (typeof recordHistory === "function") {
        recordHistory();
    }

    if (typeof scheduleAutoSave === "function") {
        scheduleAutoSave();
    }

    status(
        obj.designerName + ": " +
        (action === "lock"
            ? (obj.designerLocked ? "gesperrt" : "entsperrt")
            : (obj.visible ? "sichtbar" : "ausgeblendet"))
    );
}

let inlineRenameActive = false;
let layerDragActive = false;

function startInlineRename(obj, button) {
    if (inlineRenameActive || layerDragActive) return;
    if (historyBusy || storageBusy) return;

    inlineRenameActive = true;

    const oldName = obj.designerName;
    const input = document.createElement("input");

    input.type = "text";
    input.className = "layer-name-editor";
    input.value = oldName;
    input.maxLength = 120;

    let finished = false;

    function finish(save) {
        if (finished) return;

        finished = true;
        inlineRenameActive = false;

        const newName = input.value.trim();

        if (save && newName && newName !== oldName) {
            recordHistory();

            obj.designerName = newName;

            recordHistory();
            scheduleAutoSave();

            status("Ebene umbenannt: " + newName);
        }

        updateLayers();
        updateProperties();
        canvas.requestRenderAll();
    }

    input.addEventListener("keydown", event => {
        event.stopPropagation();

        if (event.key === "Enter") {
            event.preventDefault();
            finish(true);
        }

        if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
        }
    });

    input.addEventListener("click", event => {
        event.stopPropagation();
    });

    input.addEventListener("dblclick", event => {
        event.stopPropagation();
    });

    input.addEventListener("blur", () => {
        finish(true);
    });

    button.replaceWith(input);

    input.focus();
    input.select();
}

let lastLayerClick = null;
let lastLayerClickTime = 0;

let backgroundSelected = false;

function updateLayers() {
    if (inlineRenameActive) return;

    const list = $("layers");
    const selected = canvas.getActiveObject();
    const objects = canvas.getObjects();
    const scrollPosition = list.scrollTop;

    list.replaceChildren();

    const symbols = {
        rectangle: "▭",
        circle: "○",
        ellipse: "⬭",
        freeform: "✦",
        text: "T",
        image: "▧"
    };

    [...objects].reverse().forEach(obj => {
        applyLayerState(obj);

        const row = document.createElement("div");
        row.className = "layer-entry";

        const button = document.createElement("button");
        button.className = "layer-row";

        if (canvas.getActiveObjects().includes(obj)) {
            button.classList.add("selected");
        }

        if (obj.designerLocked || !obj.visible) {
            button.classList.add("layer-inactive");
        }

        button.textContent =
            (symbols[obj.designerShape] || "▭") +
            "  " + obj.designerName;

        button.title = obj.designerName;

        button.onclick = (event) => {
            const now = performance.now();

            if (lastLayerClick === obj &&
                now - lastLayerClickTime < 450) {

                lastLayerClick = null;
                lastLayerClickTime = 0;

                button.renameObject(event);
                return;
            }

            lastLayerClick = obj;
            lastLayerClickTime = now;

            if (obj.designerLocked) {
                status(obj.designerName + " ist gesperrt.");
                return;
            }

            if (!obj.visible) {
                status(obj.designerName + " ist ausgeblendet.");
                return;
            }

            if (canvas.getActiveObject() === obj) return;

            canvas.setActiveObject(obj);
            canvas.requestRenderAll();
            updateProperties();
        };

        const visibility = document.createElement("button");

        visibility.className = "layer-icon";
        visibility.textContent = obj.visible ? "👁" : "—";

        visibility.title = obj.visible
            ? "Ebene ausblenden"
            : "Ebene einblenden";

        visibility.onclick = () =>
            toggleLayerState(obj, "visibility");

        const lock = document.createElement("button");

        lock.className = "layer-icon";
        lock.textContent = obj.designerLocked ? "🔒" : "🔓";

        lock.title = obj.designerLocked
            ? "Ebene entsperren"
            : "Ebene sperren";

        if (obj.designerLocked) {
            lock.classList.add("layer-locked");
        }

        lock.onclick = () =>
            toggleLayerState(obj, "lock");


        button.title = obj.designerName +
            " – Doppelklick zum Umbenennen";

        button.renameObject = (event) => {
            event.preventDefault();
            event.stopPropagation();

            if (historyBusy || storageBusy) return;

            startInlineRename(obj, button);
        };

        const grip = document.createElement("button");

        grip.className = "layer-grip";
        grip.textContent = "⠿";
        grip.title = "Ebene verschieben";
        grip.setAttribute(
            "aria-label",
            obj.designerName + " verschieben"
        );

        row.layerObject = obj;

        grip.addEventListener("pointerdown", event => {
            startLayerDrag(event, obj, row, grip);
        });

        row.append(grip, button, visibility, lock);
        list.appendChild(row);
    });

    const background = document.createElement("button");

    background.type = "button";
    background.className = "layer-background layer-row";

    background.classList.toggle(
        "selected",
        backgroundSelected && !canvas.getActiveObject()
    );

    const symbol = document.createElement("span");
    symbol.className = "bg-layer-symbol";
    symbol.textContent = "▧";

    const name = document.createElement("span");
    name.className = "bg-layer-name";
    name.textContent = canvas.backgroundImage
        ? "Hintergrund: " +
          (canvas.backgroundImage.designerBackgroundName || "Bild")
        : "Hintergrund";

    const lock = document.createElement("span");
    lock.className = "bg-layer-lock";
    lock.textContent = "🔒";
    lock.title = "Feste Hintergrundebene";

    background.append(symbol, name, lock);

    background.title = "Hintergrund bearbeiten";

    background.onclick = () => {

        canvas.discardActiveObject();

        backgroundSelected = true;

        canvas.requestRenderAll();

        updateProperties();
        updateLayers();
        updateAlignmentButtons();

        status("Hintergrund ausgewählt.");
    };

    list.appendChild(background);

    const index = objects.indexOf(selected);

    $("duplicate").disabled = index < 0;


    list.scrollTop = scrollPosition;
}




let textCounter = 0;
let imageCounter = 0;

function registerObject(
    obj, type, name, shape, insertAt = null
) {
    obj.designerType = type;
    obj.designerName = name;
    obj.designerShape = shape;

    if (insertAt === null) {
        canvas.add(obj);
    } else {
        canvas.insertAt(insertAt, obj);
    }

    canvas.setActiveObject(obj);
    obj.setCoords();

    updateProperties();
    updateCanvas();
    updateLayers();
}

function addText() {
    textCounter++;

    const text = new fabric.IText("Dein Text", {
        left: designWidth / 2,
        top: designHeight / 2,
        originX: "center",
        originY: "center",
        fontFamily: "Arial",
        fontSize: 120,
        fill: "#222222",
        textAlign: "center",
        cornerColor: "#ffffff",
        cornerStrokeColor: "#2479bd",
        borderColor: "#2479bd",
        transparentCorners: false,
        lockScalingFlip: true
    });

    registerObject(
        text, "text", "Text " + textCounter, "text"
    );
}

async function addImage(file) {
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"]
            .includes(file.type)) {
        status("Nicht unterstütztes Bildformat.");
        return;
    }

    if (file.size > 30 * 1024 * 1024) {
        status("Grafik ist größer als 30 MB.");
        return;
    }

    try {
        const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        const image = await fabric.FabricImage.fromURL(data);

        const scale = Math.min(
            designWidth * 0.6 / image.width,
            designHeight * 0.6 / image.height,
            1
        );

        image.set({
            left: designWidth / 2,
            top: designHeight / 2,
            originX: "center",
            originY: "center",
            scaleX: scale,
            scaleY: scale,
            cornerColor: "#ffffff",
            cornerStrokeColor: "#2479bd",
            borderColor: "#2479bd",
            transparentCorners: false,
            lockScalingFlip: true
        });

        imageCounter++;

        registerObject(
            image, "image",
            "Grafik " + imageCounter, "image"
        );

        status("Grafik geladen: " + file.name);

    } catch (error) {
        status("Bildfehler: " + error.message);
    }
}

async function duplicatePhoto() {

    if (groupActionBusy()) return;

    const obj = canvas.getActiveObject();

    if (
        !obj ||
        canvas.getActiveObjects().length !== 1 ||
        obj.designerLocked ||
        !obj.visible
    ) return;

    if (canvas.getObjects().length >= 500) {
        status("Maximal 500 Objekte erlaubt.");
        return;
    }

    const previousPointerEvents =
        document.body.style.pointerEvents;

    storageBusy = true;
    document.body.style.pointerEvents = "none";

    let success = false;

    try {

        const copy = await obj.clone(CUSTOM_PROPERTIES);

        if (obj.designerFreeformGeometry !== undefined) {

            copy.designerFreeformGeometry =
                JSON.parse(JSON.stringify(
                    obj.designerFreeformGeometry
                ));
        }


        if (obj.designerFreeformSoftEdge !== undefined) {

            copy.designerFreeformSoftEdge = {
                ...obj.designerFreeformSoftEdge
            };
        }

        if (obj.designerFreeformColor !== undefined) {
            copy.designerFreeformColor =
                obj.designerFreeformColor;
        }

        copy.designerId = newDesignerId();
        copy.designerLocked = false;

        if (obj.designerGroupId) {

            copy.designerGroupId = obj.designerGroupId;
            copy.designerGroupName = obj.designerGroupName;

        } else {

            delete copy.designerGroupId;
            delete copy.designerGroupName;
        }

        copy.set({
            left: obj.left + 60,
            top: obj.top + 60
        });

        const insertAt =
            canvas.getObjects().indexOf(obj) + 1;

        storageBusy = false;

        recordHistory();

        let name;

        if (obj.designerType === "photo") {

            name = photoShapeName(
                obj.designerDetectedShape ||
                obj.designerShape
            ) + " " + (++photoCounter);

            copy.designerDetectedShape =
                obj.designerDetectedShape ||
                obj.designerShape;

        } else if (obj.designerType === "text") {

            name = "Text " + (++textCounter);

        } else {

            name = "Grafik " + (++imageCounter);
        }

        storageBusy = true;

        registerObject(
            copy,
            obj.designerType,
            name,
            obj.designerShape,
            insertAt
        );

        applyLayerState(copy);

        success = true;

    } catch (error) {

        console.error(error);

        status(
            "Duplizieren fehlgeschlagen: " +
            error.message
        );

    } finally {

        storageBusy = false;

        document.body.style.pointerEvents =
            previousPointerEvents;
    }

    if (success) {

        updateLayers();
        updateProperties();
        updateAlignmentButtons();

        recordHistory();
        scheduleAutoSave();

        status("Objekt dupliziert.");
    }
}

function updateAppearance() {
    const obj = canvas.getActiveObject();

    $("appearance").hidden = !obj;
    $("textProperties").hidden =
        !obj || obj.designerType !== "text";

    if (!obj) return;

    $("opacity").value = Math.round(obj.opacity * 100);

    $("fillRow").hidden =
        obj.designerType === "image" ||
        obj.designerShape === "freeform";

    if (typeof obj.fill === "string") {
        $("objectColor").value =
            new fabric.Color(obj.fill).toHex()
                .replace(/^/, "#");
    }

    if (obj.designerType !== "text") return;

    if (document.activeElement !== $("textContent")) {
        $("textContent").value = obj.text;
    }

    $("fontFamily").value = obj.fontFamily;
    $("fontSize").value = Math.round(obj.fontSize);
    $("textAlign").value = obj.textAlign;

    $("bold").classList.toggle(
        "active", obj.fontWeight === "bold"
    );

    $("italic").classList.toggle(
        "active", obj.fontStyle === "italic"
    );

    $("underline").classList.toggle(
        "active", obj.underline === true
    );
}

function setObjectProperty(key, value, textOnly = false) {
    const obj = canvas.getActiveObject();
    if (!obj) return;

    if (textOnly && obj.designerType !== "text") return;

    obj.set(key, value);

    if (obj.designerType === "text") {
        obj.initDimensions();
    }

    obj.setCoords();
    canvas.requestRenderAll();
    updateProperties();
}

function normalizeAngle(angle) {
    return ((angle % 360 + 540) % 360) - 180;
}

function updateProperties() {
    const obj = canvas.getActiveObject();

    if (obj) backgroundSelected = false;

    $("objectProperties").hidden = backgroundSelected;
    $("backgroundProperties").hidden = !backgroundSelected;

    updateAppearance();

    const isPhoto =
        canvas.getActiveObjects().length === 1 &&
        obj?.designerType === "photo";

    $("frameModeRow").hidden = !isPhoto;

    if (isPhoto) {

        const hasPresets = !!obj.designerFramePresets;

        for (const option of $("frameMode").options) {
            option.disabled =
                option.value !== "manual" &&
                !hasPresets;
        }

        $("frameMode").value = hasPresets
            ? (obj.designerFrameMode || "manual")
            : "manual";

        $("frameMode").disabled =
            !!obj.designerLocked;
    }

    if (canvas.getActiveObjects().length > 1) {
        $("appearance").hidden = true;
        $("textProperties").hidden = true;

        for (const id of [
            "x", "y", "ow", "oh",
            "angle", "remove"
        ]) {
            $(id).disabled = true;
        }

        for (const id of ["x", "y", "ow", "oh", "angle"]) {
            $(id).value = "";
        }

        $("info").textContent =
            canvas.getActiveObjects().length +
            " Objekte ausgewählt";

        return;
    }


    for (const id of ["x", "y", "ow", "oh", "angle", "remove"]) {
        $(id).disabled = !obj;
    }

    if (!obj) {
        for (const id of ["x", "y", "ow", "oh", "angle"]) {
            $(id).value = "";
        }
        $("info").textContent = "Kein Objekt ausgewählt";
        return;
    }

    $("x").value = Math.round(obj.left);
    $("y").value = Math.round(obj.top);
    $("ow").value = Math.round(obj.width * obj.scaleX);
    $("oh").value = Math.round(obj.height * obj.scaleY);
    $("angle").value = Math.round(normalizeAngle(obj.angle));

    $("info").textContent = obj.designerName || "Objekt";
}

// Objekteigenschaften direkt anwenden

let propertyTimer = null;

async function applyProperties(id, expectedObject) {

    if (storageBusy || historyBusy ||
        overlayImportBusy || exportBusy ||
        projectRequestBusy) return;

    const obj = canvas.getActiveObject();

    if (!obj ||
        obj !== expectedObject ||
        obj.designerLocked ||
        canvas.getActiveObjects().length !== 1) {
        return;
    }

    const input = $(id);

    if (input.value.trim() === "" ||
        !input.validity.valid) return;

    const value = Number(input.value);

    if (!Number.isFinite(value)) return;

    let property;
    let newValue;

    switch (id) {

        case "x":
            property = "left";
            newValue = value;
            break;

        case "y":
            property = "top";
            newValue = value;
            break;

        case "ow":
            if (value < 1 || !obj.width) return;
            property = "scaleX";
            newValue = value / obj.width;
            break;

        case "oh":
            if (value < 1 || !obj.height) return;
            property = "scaleY";
            newValue = value / obj.height;
            break;

        case "angle":
            property = "angle";
            newValue = normalizeAngle(value);
            break;

        default:
            return;
    }

    if (Math.abs(obj[property] - newValue) < 0.000001) {
        return;
    }

    let softEdgeSnapshot = null;

    if (id === "ow" || id === "oh") {
        try {
            softEdgeSnapshot =
                FreeformSoftEdgeController.capture(obj);
        } catch (error) {
            console.error(error);
            updateProperties();
            status(
                "Groessenaenderung nicht moeglich: " +
                error.message
            );
            return;
        }
    }

    recordHistory();

    if (obj.designerType === "photo") {
        obj.designerFrameMode = "manual";
        $("frameMode").value = "manual";
    }

    obj.set(property, newValue);
    obj.setCoords();

    if (softEdgeSnapshot) {

        try {
            await FreeformSoftEdgeController.refresh(
                softEdgeSnapshot
            );
        } catch (error) {
            return;
        }

        updateProperties();
    }

    canvas.requestRenderAll();

    recordHistory();
    scheduleAutoSave();
}

function removePhoto() {
    if (storageBusy || historyBusy) return;

    const objects = canvas.getActiveObjects().filter(
        obj => obj.visible &&
               obj.selectable &&
               !obj.designerLocked
    );

    if (!objects.length) return;

    recordHistory();

    storageBusy = true;

    try {
        canvas.discardActiveObject();

        for (const obj of objects) {
            canvas.remove(obj);
        }

        updateProperties();
        updateCanvas();
        updateLayers();
        updateAlignmentButtons();

        canvas.requestRenderAll();

    } finally {
        storageBusy = false;
    }

    recordHistory();
    scheduleAutoSave();

    status(objects.length + " Objekt(e) gelöscht.");
}




$("add").onclick = () => addPhoto("rectangle");
$("addCircle").onclick = () => addPhoto("circle");
$("addEllipse").onclick = () => addPhoto("ellipse");
$("duplicate").onclick = duplicatePhoto;

$("addText").onclick = addText;

$("addImage").onclick = () => {
    $("imageFile").click();
};

$("imageFile").onchange = async () => {
    const file = $("imageFile").files[0];
    $("imageFile").value = "";
    await addImage(file);
};

$("opacity").oninput = () => {
    const value = Number($("opacity").value);

    if (value >= 0 && value <= 100) {
        setObjectProperty("opacity", value / 100);
    }
};

$("objectColor").oninput = () => {
    setObjectProperty("fill", $("objectColor").value);
};

$("textContent").oninput = () => {
    setObjectProperty("text", $("textContent").value, true);
};

$("fontFamily").onchange = () => {
    setObjectProperty(
        "fontFamily", $("fontFamily").value, true
    );
};

$("fontSize").onchange = () => {
    const size = Number($("fontSize").value);

    if (size >= 1 && size <= 2000) {
        setObjectProperty("fontSize", size, true);
    }
};

$("textAlign").onchange = () => {
    setObjectProperty(
        "textAlign", $("textAlign").value, true
    );
};

$("bold").onclick = () => {
    const obj = canvas.getActiveObject();
    if (!obj) return;

    setObjectProperty(
        "fontWeight",
        obj.fontWeight === "bold" ? "normal" : "bold",
        true
    );
};

$("italic").onclick = () => {
    const obj = canvas.getActiveObject();
    if (!obj) return;

    setObjectProperty(
        "fontStyle",
        obj.fontStyle === "italic" ? "normal" : "italic",
        true
    );
};

$("underline").onclick = () => {
    const obj = canvas.getActiveObject();
    if (!obj) return;

    setObjectProperty("underline", !obj.underline, true);
};

canvas.on("text:changed", updateProperties);
canvas.on("text:editing:exited", updateProperties);











$("remove").onclick = removePhoto;

// Direkte Eingabe der geometrischen Eigenschaften

for (const id of ["x", "y", "ow", "oh", "angle"]) {

    const input = $(id);

    let pending = false;
    let editedObject = null;

    function commit() {

        clearTimeout(propertyTimer);

        if (!pending) return;

        pending = false;

        applyProperties(id, editedObject).catch(error => {
            console.error(error);
            status(
                "Eigenschaft konnte nicht geaendert werden: " +
                error.message
            );
        });
    }

    input.addEventListener("input", () => {

        clearTimeout(propertyTimer);

        editedObject = canvas.getActiveObject();
        pending = true;

        propertyTimer = setTimeout(commit, 400);
    });

    input.addEventListener("change", commit);

    input.addEventListener("blur", () => {
        commit();
        updateProperties();
    });

    input.addEventListener("keydown", event => {

        if (event.key === "Enter") {
            event.preventDefault();
            commit();
            updateProperties();
        }

        if (event.key === "Escape") {
            clearTimeout(propertyTimer);
            pending = false;
            updateProperties();
        }
    });
}
$("zoom").onchange = updateCanvas;

function syncBackgroundControls() {
    const color = new fabric.Color(
        canvas.backgroundColor || "transparent"
    );

    const transparent = color.getAlpha() === 0;

    $("transparentBackground").checked = transparent;
    $("background").disabled = transparent;

    if (!transparent) {
        $("background").value = "#" + color.toHex();
    }

    canvas.wrapperEl.classList.toggle(
        "transparent-canvas",
        transparent
    );
}

function applyBackground(transparent) {
    if (historyBusy || storageBusy) return;

    recordHistory();

    canvas.backgroundColor = transparent
        ? "rgba(0,0,0,0)"
        : $("background").value;

    syncBackgroundControls();

    canvas.requestRenderAll();

    recordHistory();
    scheduleAutoSave();

    status(
        transparent
            ? "Transparenter Hintergrund"
            : "Hintergrund: " + $("background").value
    );
}

$("background").oninput = () => {
    applyBackground(false);
};

$("transparentBackground").onchange = () => {
    applyBackground(
        $("transparentBackground").checked
    );
};

syncBackgroundControls();



$("theme").onclick = () => {
    document.body.classList.toggle("light");
};

[
    "selection:created",
    "selection:updated",
    "selection:cleared",
    "object:moving",
    "object:scaling",
    "object:rotating",
    "object:modified"
].forEach(event => {
    canvas.on(event, updateProperties);
});


const labelAlphaCache = new WeakMap();

function labelPointCovered(obj, point) {

    if (!obj.visible || obj.opacity <= 0 ||
        !obj.containsPoint(point)) {
        return false;
    }

    if (obj.designerType !== "image") {
        return true;
    }

    try {
        const element = obj.getElement();

        let cached = labelAlphaCache.get(element);

        if (!cached) {
            const w = element.naturalWidth || element.width;
            const h = element.naturalHeight || element.height;

            const surface = document.createElement("canvas");

            surface.width = w;
            surface.height = h;

            const ctx = surface.getContext("2d", {
                willReadFrequently: true
            });

            ctx.drawImage(element, 0, 0);

            const rgba = ctx.getImageData(0, 0, w, h).data;
            const alpha = new Uint8Array(w * h);

            for (let n = 0; n < alpha.length; n++) {
                alpha[n] = rgba[n * 4 + 3];
            }

            cached = {width: w, height: h, alpha};

            labelAlphaCache.set(element, cached);

            surface.width = 0;
            surface.height = 0;
        }

        const local = fabric.util.transformPoint(
            point,
            fabric.util.invertTransform(
                obj.calcTransformMatrix()
            )
        );

        const x = Math.floor(
            local.x + obj.width / 2 + (obj.cropX || 0)
        );

        const y = Math.floor(
            local.y + obj.height / 2 + (obj.cropY || 0)
        );

        if (
            x < 0 || y < 0 ||
            x >= cached.width ||
            y >= cached.height
        ) return false;

        return cached.alpha[
            y * cached.width + x
        ] * obj.opacity >= 128;

    } catch (error) {
        return true;
    }
}

canvas.on("after:render", ({ctx}) => {
    const zoom = canvas.getZoom();

    ctx.save();
    ctx.transform(...canvas.viewportTransform);

    for (const obj of canvas.getActiveObjects()) {
        
        if (obj.designerType !== "photo" ||
            !obj.designerName || !obj.visible) continue;
    

        const center = obj.getCenterPoint();

        // Nummern verdeckter Objekte nicht darüber zeichnen.
        const objects = canvas.getObjects();
        const index = objects.indexOf(obj);

        if (objects.slice(index + 1).some(
            other => labelPointCovered(other, center)
        )) continue;

        ctx.save();
        ctx.translate(center.x, center.y);

        // Tatsächliche Objektgröße ohne Zoom.
        const width = Math.round(
            obj.getScaledWidth()
        );

        const height = Math.round(
            obj.getScaledHeight()
        );

        const sizeText =
            width + " × " + height + " px";

        const maxWidth = Math.max(
            1, width * 0.80
        );

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#23465c";

        // Objektname.
        ctx.font = "bold " + (15 / zoom) + "px Arial";

        ctx.fillText(
            obj.designerName,
            0, -9 / zoom,
            maxWidth
        );

        // Live-Größenanzeige.
        ctx.font = (12 / zoom) + "px Arial";

        ctx.fillText(
            sizeText,
            0, 10 / zoom,
            maxWidth
        );

        ctx.restore();
    }

    ctx.restore();
});

[
    "selection:created",
    "selection:updated",
    "selection:cleared",
    "object:added",
    "object:removed",
    "object:modified"
].forEach(event => {
    canvas.on(event, updateLayers);
});

updateCanvas();
updateProperties();
updateLayers();


console.log("Fabric.js Version:", fabric.version);
console.log("Photobooth Designer v0.8.5 bereit");
