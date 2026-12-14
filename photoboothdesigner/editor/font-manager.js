"use strict";

// Grafische Schriftartenverwaltung

(() => {

    const dialog = $("fontManagerDialog");
    const list = $("fontManagerList");

    let filter = "all";
    let busy = false;

    function message(text, error = false) {

        const element = $("fontManagerMessage");

        element.textContent = text;
        element.classList.toggle("error", error);
    }

    function setBusy(value) {

        busy = value;

        for (const id of [
            "fontImport",
            "fontRefresh",
            "fontManagerClose"
        ]) {
            $(id).disabled = value;
        }
    }

    const previewObserver = new IntersectionObserver(
        entries => {

            for (const entry of entries) {

                if (!entry.isIntersecting) continue;

                const preview = entry.target;

                previewObserver.unobserve(preview);

                const family = preview.dataset.family;

                loadFontPreview(family).then(font => {

                    preview.style.fontFamily = family;

                    if (font) {

                        preview.style.fontWeight =
                            font.weight;

                        preview.style.fontStyle =
                            font.font_style;
                    }

                }).catch(() => {

                    preview.title =
                        "Schriftvorschau nicht verfügbar";
                });
            }
        },
        {
            root: list,
            rootMargin: "50px"
        }
    );

    function usesFont(value, families) {

        if (!value || typeof value !== "object") {
            return false;
        }

        if (typeof value.fontFamily === "string" &&
            families.has(value.fontFamily.toLowerCase())) {
            return true;
        }

        return Object.values(value).some(
            item => usesFont(item, families)
        );
    }

    async function deleteFonts(fonts) {

        if (busy || !fonts.length) return;

        const ids = [...new Set(
            fonts.map(font => font.id)
        )];

        const affected = designerFontCatalog.filter(
            font => ids.includes(font.id)
        );

        const names = [...new Set(
            affected.map(font => font.family)
        )];

        const families = new Set(
            names.map(name => name.toLowerCase())
        );

        const usedInCurrent = usesFont(
            serializeDesign().canvas, families
        );

        const historyUsage = historyEntries.reduce(
            (count, entry, index) => {

                if (index === historyIndex) return count;

                const design = JSON.parse(entry);

                return count + (
                    usesFont(design.canvas, families) ? 1 : 0
                );
            },
            0
        );

        setBusy(true);

        try {

            message("Prüfe Schriftartenverwendung …");

            const usage = await projectAPI(
                "fonts/usage", { ids }
            );

            const projects = usage.projects;

            if (
                usedInCurrent ||
                projects.length ||
                historyUsage
            ) {

                const lines = [
                    names.join(", ") +
                    " kann nicht entfernt werden.",
                    "",
                    "Verwendung:"
                ];

                if (usedInCurrent) {
                    lines.push(
                        "• Aktuell geöffneter Entwurf"
                    );
                }

                if (historyUsage) {

                    lines.push("");
                    lines.push("Undo/Redo-Historie:");

                    lines.push(
                        "• " + historyUsage +
                        " gespeicherte Bearbeitungsstände"
                    );
                }

                if (projects.length) {

                    lines.push("");
                    lines.push("Gespeicherte Projekte:");

                    for (const project of projects) {
                        lines.push("• " + project);
                    }
                }

                lines.push("");
                lines.push(
                    "Gespeicherte Projekte: " +
                    projects.length
                );

                message(lines.join("\n"), true);

                return;
            }

            message("");

        } catch (error) {

            message(
                "Verwendungsprüfung fehlgeschlagen: " +
                error.message,
                true
            );

            return;

        } finally {

            setBusy(false);
        }

        if (!confirm(
            "Eigene Schriftdateien entfernen?" +
            "\\n\\n" + names.join("\\n") +
            "\\n\\nAnzahl Dateien: " + ids.length
        )) return;

        setBusy(true);

        try {

            const result = await projectAPI(
                "fonts/delete", { ids }
            );

            for (const id of result.deleted.ids) {

                const loading = designerFontFaces.get(id);

                if (loading) {

                    designerFontFaces.delete(id);

                    try {
                        document.fonts.delete(await loading);
                    } catch (error) {
                        console.warn(error);
                    }
                }
            }

            for (const family of result.deleted.families) {
                fabric.cache.clearFontCache(family);
            }

            await refresh();

            message(
                result.deleted.removed +
                " Schriftdateien entfernt."
            );

            status("Schriftarten entfernt.");

        } catch (error) {

            message(error.message, true);

        } finally {

            setBusy(false);
        }
    }

    function canApplyFont() {

        const obj = canvas.getActiveObject();

        return Boolean(
            obj &&
            obj.designerType === "text" &&
            !obj.designerLocked &&
            canvas.getActiveObjects().length === 1
        );
    }

    async function applyManagedFont(family) {

        if (busy || !canApplyFont()) return;

        setBusy(true);

        try {

            const select = $("fontFamily");

            select.value = family;

            if (select.value !== family) {
                throw new Error(
                    "Schriftart nicht in der Auswahl vorhanden."
                );
            }

            await select.onchange();

            const obj = canvas.getActiveObject();

            if (!obj || obj.fontFamily !== family) {
                throw new Error(
                    "Schriftart konnte nicht angewendet werden."
                );
            }

            syncFontPicker();

            canvas.requestRenderAll();

            message("Schriftart angewendet: " + family);

            render();

        } catch (error) {

            message(error.message, true);

        } finally {

            setBusy(false);
        }
    }

    function render() {

        previewObserver.disconnect();

        list.replaceChildren();

        const search = $("fontManagerSearch").value
            .trim()
            .toLocaleLowerCase("de");

        const families = new Map();

        for (const font of designerFontCatalog) {

            if (!families.has(font.family)) {
                families.set(font.family, []);
            }

            families.get(font.family).push(font);
        }

        const systemCount = [...families.values()]
            .filter(fonts => fonts.some(
                font => font.source === "system"
            )).length;

        const customCount = [...families.values()]
            .filter(fonts => fonts.some(
                font => font.source === "custom"
            )).length;

        $("fontTabAll").textContent =
            "Alle (" + families.size + ")";

        $("fontTabSystem").textContent =
            "System (" + systemCount + ")";

        $("fontTabCustom").textContent =
            "Eigene (" + customCount + ")";

        for (const [id, value] of [
            ["fontTabAll", "all"],
            ["fontTabSystem", "system"],
            ["fontTabCustom", "custom"]
        ]) {

            $(id).classList.toggle(
                "primary", filter === value
            );
        }

        const sorted = [...families.entries()].sort(
            (a, b) => a[0].localeCompare(b[0], "de")
        );

        let shown = 0;

        for (const [family, fonts] of sorted) {

            if (!family.toLocaleLowerCase("de")
                .includes(search)) continue;

            if (filter !== "all" &&
                !fonts.some(font =>
                    font.source === filter
                )) continue;

            shown++;

            const row = document.createElement("div");
            row.className = "font-manager-entry";

            const heading = document.createElement("div");
            heading.className = "font-manager-heading";

            const name = document.createElement("strong");
            name.textContent = family;

            const source = document.createElement("span");
            source.className = "font-manager-source";

            const custom = fonts.some(
                font => font.source === "custom"
            );

            const system = fonts.some(
                font => font.source === "system"
            );

            source.textContent = custom
                ? (system ? "System + Eigene" : "Eigene")
                : "System";

            source.classList.toggle("custom", custom);

            heading.append(name, source);

            const details = document.createElement("div");

            details.className = "font-manager-details";

            details.textContent =
                fonts.length + " Schriftschnitte · " +
                [...new Set(fonts.map(
                    font => font.format.toUpperCase()
                ))].join(", ");

            const preview = document.createElement("div");

            preview.className = "font-manager-preview";
            preview.dataset.family = family;
            preview.textContent = "Aa Bb Cc 123 – Fotobox";

            row.append(heading, details, preview);

            const customFonts = fonts.filter(
                font => font.source === "custom"
            );

            if (customFonts.length) {

                const actions = document.createElement("div");
                actions.className = "font-manager-actions";

                if (customFonts.length > 1) {

                    const select = document.createElement("select");

                    const all = document.createElement("option");

                    all.value = "all";
                    all.textContent = "Alle eigenen Schriftschnitte";

                    select.appendChild(all);

                    for (const font of customFonts) {

                        const option = document.createElement("option");

                        option.value = font.id;
                        option.textContent =
                            font.style + " (" + font.weight + ")";

                        select.appendChild(option);
                    }

                    actions.appendChild(select);

                    const remove = document.createElement("button");

                    remove.type = "button";
                    remove.className = "font-delete";
                    remove.textContent = "Entfernen";

                    remove.onclick = () => deleteFonts(
                        select.value === "all"
                            ? customFonts
                            : customFonts.filter(
                                font => font.id === select.value
                            )
                    );

                    actions.appendChild(remove);

                } else {

                    const remove = document.createElement("button");

                    remove.type = "button";
                    remove.className = "font-delete";
                    remove.textContent = "Entfernen";

                    remove.onclick = () => deleteFonts(customFonts);

                    actions.appendChild(remove);
                }

                row.appendChild(actions);

            } else {

                source.textContent = "🔒 System";
            }


            let actions = row.querySelector(
                ".font-manager-actions"
            );

            if (!actions) {

                actions = document.createElement("div");
                actions.className = "font-manager-actions";

                row.appendChild(actions);
            }

            const apply = document.createElement("button");

            apply.type = "button";
            apply.className = "font-apply primary";

            const active = canvas.getActiveObject();

            const applied = canApplyFont() &&
                active.fontFamily === family;

            apply.textContent = applied
                ? "✓ Angewendet"
                : "Anwenden";

            apply.disabled = !canApplyFont() || applied;

            apply.title = canApplyFont()
                ? "Schriftart dem Textobjekt zuweisen"
                : "Kein bearbeitbares Textobjekt ausgewählt";

            apply.onclick = () => applyManagedFont(family);

            actions.prepend(apply);

            row.classList.toggle(
                "font-manager-applied", applied
            );

            list.appendChild(row);

            previewObserver.observe(preview);
        }

        if (!shown) {

            const empty = document.createElement("p");

            empty.className = "font-manager-empty";

            empty.textContent =
                filter === "custom" && !customCount
                    ? "Noch keine eigenen Schriftarten importiert."
                    : "Keine passenden Schriftarten gefunden.";

            list.appendChild(empty);
        }

        $("fontManagerCount").textContent =
            shown + " von " + families.size +
            " Schriftfamilien · " +
            designerFontCatalog.length +
            " Schriftschnitte";
    }

    async function refresh() {

        await initializeDesignerFonts();

        render();
    }

    $("manageFonts").onclick = async () => {

        if (busy || projectBusy()) return;

        closeFontPicker();

        $("fontManagerSearch").value = "";
        filter = "all";

        message("");

        dialog.showModal();

        setBusy(true);

        try {

            await refresh();

        } catch (error) {

            message(error.message, true);

        } finally {

            setBusy(false);
        }
    };

    $("fontManagerSearch").oninput = render;

    $("fontTabAll").onclick = () => {
        filter = "all";
        render();
    };

    $("fontTabSystem").onclick = () => {
        filter = "system";
        render();
    };

    $("fontTabCustom").onclick = () => {
        filter = "custom";
        render();
    };

    $("fontRefresh").onclick = async () => {

        if (busy) return;

        setBusy(true);

        try {

            await refresh();

            message("Schriftartenliste aktualisiert.");

        } catch (error) {

            message(error.message, true);

        } finally {

            setBusy(false);
        }
    };

    $("fontManagerClose").onclick = () => {

        if (!busy) dialog.close();
    };

    dialog.addEventListener("cancel", event => {

        if (busy) event.preventDefault();
    });

    $("fontImport").onclick = () => {

        if (!busy) $("fontImportFiles").click();
    };

    function readFontFile(file) {

        return new Promise((resolve, reject) => {

            const reader = new FileReader();

            reader.onload = () => {

                const data = String(reader.result);

                resolve(data.slice(data.indexOf(",") + 1));
            };

            reader.onerror = reject;

            reader.readAsDataURL(file);
        });
    }

    $("fontImportFiles").onchange = async () => {

        const files = [...$("fontImportFiles").files];

        $("fontImportFiles").value = "";

        if (!files.length || busy) return;

        setBusy(true);

        let imported = 0;
        const errors = [];

        try {

            for (let i = 0; i < files.length; i++) {

                const file = files[i];

                message(
                    "Importiere " + (i + 1) +
                    " von " + files.length +
                    ": " + file.name
                );

                try {

                    if (!file.size ||
                        file.size > 20 * 1024 * 1024) {

                        throw new Error(
                            "Ungültige Dateigröße (max. 20 MB)."
                        );
                    }

                    const content = await readFontFile(file);

                    await projectAPI("fonts/import", {
                        filename: file.name,
                        content: content
                    });

                    imported++;

                } catch (error) {

                    errors.push(
                        file.name + ": " + error.message
                    );
                }
            }

            filter = "custom";

            $("fontManagerSearch").value = "";

            await refresh();

            message(
                imported + " von " + files.length +
                " Schriftdateien importiert." +
                (errors.length
                    ? "\n\n" + errors.join("\n")
                    : ""),
                errors.length > 0
            );

            status(
                imported + " Schriftdateien importiert."
            );

        } catch (error) {

            message(error.message, true);

        } finally {

            setBusy(false);
        }
    };

    console.log("Schriftartenverwaltung bereit");

})();
