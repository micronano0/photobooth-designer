"use strict";

// Dynamische Schriftartenverwaltung

let designerFontCatalog = [];
const designerFontFaces = new Map();

async function loadDesignerFont(family) {

    const variants = designerFontCatalog.filter(
        font => font.family === family
    );

    await Promise.all(variants.map(async font => {

        if (!designerFontFaces.has(font.id)) {

            const face = new FontFace(
                font.family,
                await designerFontBuffer(font.id),
                {
                    weight: String(font.weight),
                    style: font.font_style
                }
            );

            const loading = face.load().then(loaded => {
                document.fonts.add(loaded);
                return loaded;
            }).catch(error => {
                designerFontFaces.delete(font.id);
                throw error;
            });

            designerFontFaces.set(font.id, loading);
        }

        return designerFontFaces.get(font.id);
    }));
}

async function initializeDesignerFonts() {

    const response = await designerApiFetch("/api/admin/photobooth-designer/fonts", {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error("Schriftarten-API nicht erreichbar.");
    }

    designerFontCatalog = await response.json();

    const select = $("fontFamily");
    const previousFamily = select.value;

    for (const group of select.querySelectorAll("optgroup")) {
        group.remove();
    }

    const existing = new Set(
        [...select.options].map(option => option.value)
    );

    const families = [...new Set(
        designerFontCatalog.map(font => font.family)
    )].sort((a, b) => a.localeCompare(b, "de"));

    const group = document.createElement("optgroup");
    group.label = "Server-Schriftarten";

    for (const family of families) {

        if (existing.has(family)) continue;

        const option = document.createElement("option");

        option.value = family;
        option.textContent = family;

        group.appendChild(option);
    }

    select.appendChild(group);

    if ([...select.options].some(
        option => option.value === previousFamily
    )) {
        select.value = previousFamily;
    }


    console.log(
        "Schriftartenverwaltung:",
        families.length, "Schriftfamilien,",
        designerFontCatalog.length, "Schriftschnitte"
    );
}

$("fontFamily").onchange = async () => {

    const obj = canvas.getActiveObject();
    const family = $("fontFamily").value;

    if (!obj ||
        obj.designerType !== "text" ||
        obj.designerLocked) return;

    try {

        await loadDesignerFont(family);

        if (canvas.getActiveObject() !== obj ||
            $("fontFamily").value !== family ||
            obj.designerLocked) return;

        fabric.cache.clearFontCache(family);

        recordHistory();

        setObjectProperty("fontFamily", family, true);

        recordHistory();
        scheduleAutoSave();

        status("Schriftart: " + family);

    } catch (error) {

        console.error(error);

        updateProperties();

        status("Schriftart konnte nicht geladen werden: " + family);
    }
};

const designerFontsReady = initializeDesignerFonts();

designerFontsReady.catch(error => {
    console.error("Schriftartenverwaltung:", error);
});


/* Schriftarten vor Wiederherstellung und Export laden */

function collectDesignFonts(data) {

    const families = new Set();

    function visit(value) {

        if (!value || typeof value !== "object") return;

        if (typeof value.fontFamily === "string" &&
            value.fontFamily.trim()) {

            families.add(value.fontFamily.trim());
        }

        for (const item of Object.values(value)) {
            visit(item);
        }
    }

    visit(data);

    return [...families].sort(
        (a, b) => a.localeCompare(b, "de")
    );
}



async function ensureDesignFonts(data) {

    const families = collectDesignFonts(data);

    if (!families.length) return [];

    const missing = new Set();

    try {
        await designerFontsReady;
    } catch (error) {
        console.warn("Schriftartenkatalog:", error);
    }

    const available = new Set(
        designerFontCatalog.map(font => font.family)
    );

    const browserFonts = new Set(
        [...$("fontFamily").options]
            .filter(option =>
                option.parentElement.tagName !== "OPTGROUP"
            )
            .map(option => option.value)
    );

    await Promise.all(families.map(async family => {

        try {

            if (available.has(family)) {

                await loadDesignerFont(family);

            } else if (!browserFonts.has(family)) {

                missing.add(family);
            }

        } catch (error) {

            console.warn("Schriftart nicht ladbar:", family);

            missing.add(family);
        }

        fabric.cache.clearFontCache(family);
    }));

    if (missing.size) {

        const fallback = "Arial";

        if (available.has(fallback)) {
            try {
                await loadDesignerFont(fallback);
            } catch (error) {
                console.warn(error);
            }
        }

        function replaceMissing(value) {

            if (!value || typeof value !== "object") return;

            if (missing.has(value.fontFamily)) {
                value.fontFamily = fallback;
            }

            for (const item of Object.values(value)) {
                replaceMissing(item);
            }
        }

        replaceMissing(data);

        fabric.cache.clearFontCache(fallback);

        alert(
            "Folgende Schriftarten sind nicht verfügbar: " +
            Array.from(missing).sort().join(", ") +
            ". Sie werden durch Arial ersetzt."
        );
    }

    await document.fonts.ready;

    return [...missing];
}
