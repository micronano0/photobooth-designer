"use strict";

// Durchsuchbare Schriftartenauswahl mit Vorschau

const fontPickerSelect = $("fontFamily");
const fontPickerButton = $("fontPickerButton");
const fontPickerPanel = $("fontPickerPanel");
const fontPickerList = $("fontPickerList");

function syncFontPicker() {

    const obj = canvas.getActiveObject();

    const family = obj?.designerType === "text"
        ? obj.fontFamily
        : fontPickerSelect.value;

    $("fontPickerValue").textContent = family || "Schriftart";

    fontPickerButton.disabled = (
        !obj ||
        obj.designerType !== "text" ||
        obj.designerLocked ||
        canvas.getActiveObjects().length !== 1
    );

    if (fontPickerButton.disabled) {
        closeFontPicker();
    }
}

function closeFontPicker() {

    fontPickerPanel.hidden = true;

    fontPickerButton.setAttribute(
        "aria-expanded", "false"
    );
}

async function loadFontPreview(family) {

    const variants = designerFontCatalog.filter(
        font => font.family === family
    );

    if (!variants.length) return null;

    variants.sort((a, b) => {

        const score = font =>
            Math.abs(font.weight - 400) +
            (font.font_style === "normal" ? 0 : 1000);

        return score(a) - score(b);
    });

    const font = variants[0];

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

    await designerFontFaces.get(font.id);

    return font;
}

const fontPreviewObserver = new IntersectionObserver(
    entries => {

        for (const entry of entries) {

            if (!entry.isIntersecting) continue;

            const preview = entry.target;

            fontPreviewObserver.unobserve(preview);

            const family = preview.dataset.family;

            loadFontPreview(family).then(font => {

                preview.style.fontFamily = family;

                if (font) {

                    preview.style.fontWeight = font.weight;
                    preview.style.fontStyle = font.font_style;
                }

            }).catch(error => {

                preview.title =
                    "Schriftvorschau nicht verfügbar";

                console.warn(family, error);
            });
        }
    },
    {
        root: fontPickerList,
        rootMargin: "50px"
    }
);

function renderFontPicker() {

    fontPreviewObserver.disconnect();

    fontPickerList.replaceChildren();

    const search = $("fontSearch").value
        .trim()
        .toLocaleLowerCase("de");

    const families = [...new Set(
        [...fontPickerSelect.options]
            .map(option => option.value)
    )].sort((a, b) => a.localeCompare(b, "de"));

    const filtered = families.filter(
        family => family.toLocaleLowerCase("de")
            .includes(search)
    );

    for (const family of filtered) {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "font-picker-entry";

        button.classList.toggle(
            "selected",
            family === fontPickerSelect.value
        );

        const name = document.createElement("span");

        name.className = "font-picker-name";
        name.textContent = family;

        const preview = document.createElement("span");

        preview.className = "font-picker-preview";
        preview.dataset.family = family;
        preview.textContent = "Aa Bb Cc 123";

        button.append(name, preview);

        button.onclick = async () => {

            fontPickerSelect.value = family;

            closeFontPicker();

            await fontPickerSelect.onchange();

            syncFontPicker();
        };

        fontPickerList.appendChild(button);

        fontPreviewObserver.observe(preview);
    }

    $("fontPickerCount").textContent =
        filtered.length + " von " +
        families.length + " Schriftarten";

    fontPickerList.scrollTop = 0;
}

fontPickerButton.onclick = () => {

    if (!fontPickerPanel.hidden) {

        closeFontPicker();

        return;
    }

    fontPickerPanel.hidden = false;

    fontPickerButton.setAttribute(
        "aria-expanded", "true"
    );

    $("fontSearch").value = "";

    renderFontPicker();

    $("fontSearch").focus();
};

$("fontSearch").oninput = renderFontPicker;

document.addEventListener("pointerdown", event => {

    if (!$("fontPicker").contains(event.target)) {
        closeFontPicker();
    }
});

document.addEventListener("keydown", event => {

    if (event.key === "Escape" &&
        !fontPickerPanel.hidden) {

        closeFontPicker();

        fontPickerButton.focus();
    }
});

const originalFontPickerUpdateProperties = updateProperties;

updateProperties = function (...args) {

    const result =
        originalFontPickerUpdateProperties.apply(this, args);

    syncFontPicker();

    return result;
};

new MutationObserver(() => {

    if (!fontPickerPanel.hidden) {
        renderFontPicker();
    }

    syncFontPicker();

}).observe(fontPickerSelect, {
    childList: true,
    subtree: true
});

// Schnellzugriff auf die Schriftartenverwaltung

const fontManageShortcut = document.createElement("button");

fontManageShortcut.type = "button";
fontManageShortcut.id = "fontManageShortcut";
fontManageShortcut.textContent = "Schriftarten verwalten …";

fontManageShortcut.onclick = () => {

    closeFontPicker();

    $("manageFonts").click();
};

fontPickerPanel.appendChild(fontManageShortcut);

syncFontPicker();

// Schriftartenanzeige bei Objektwechsel aktualisieren

canvas.on("selection:created", syncFontPicker);
canvas.on("selection:updated", syncFontPicker);
canvas.on("selection:cleared", syncFontPicker);


// Schriftartenauswahl im sichtbaren Fenster positionieren

function positionFontPicker() {

    if (fontPickerPanel.hidden) return;

    const rect = fontPickerButton.getBoundingClientRect();

    const width = Math.min(
        Math.max(rect.width, 240),
        window.innerWidth - 16
    );

    fontPickerPanel.style.width = width + "px";

    fontPickerPanel.style.left = Math.max(
        8,
        Math.min(
            rect.right - width,
            window.innerWidth - width - 8
        )
    ) + "px";

    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;

    const openUp = below < 340 && above > below;

    const available = openUp ? above : below;

    fontPickerList.style.maxHeight =
        Math.max(50, Math.min(260, available - 125)) + "px";

    if (openUp) {

        fontPickerPanel.style.top = "auto";

        fontPickerPanel.style.bottom =
            window.innerHeight - rect.top + 4 + "px";

    } else {

        fontPickerPanel.style.bottom = "auto";

        fontPickerPanel.style.top =
            rect.bottom + 4 + "px";
    }
}

fontPickerButton.addEventListener(
    "click", positionFontPicker
);

window.addEventListener("resize", positionFontPicker);

$("propertiesPanel").addEventListener(
    "scroll", closeFontPicker
);

new ResizeObserver(positionFontPicker).observe(
    fontPickerButton
);
