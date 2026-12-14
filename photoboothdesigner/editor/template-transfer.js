"use strict";

(() => {

    const dialog = $("transferDialog");
    const form = $("transferForm");
    const nameInput = $("transferName");
    const liveviewInput = $("transferLiveview");
    const message = $("transferMessage");
    const confirmButton = $("confirmTransfer");
    const cancelButton = $("cancelTransfer");

    const imageRadio = form.querySelector(
        '[value="image"]'
    );

    const collageRadio = form.querySelector(
        '[value="collage"]'
    );

    const newFields = $("transferNewFields");
    const updateFields = $("transferUpdateFields");
    const targetInput = $("transferTarget");

    const newRadio = form.querySelector(
        '[name="transferMode"][value="new"]'
    );

    const updateRadio = form.querySelector(
        '[name="transferMode"][value="update"]'
    );

    let transferring = false;
    let transferCompleted = false;
    let availableActions = {image: [], collage: []};

    function selectedKind() {
        return imageRadio.checked ? "image" : "collage";
    }

    function selectedMode() {
        return updateRadio.checked ? "update" : "new";
    }

    function selectedTarget() {
        if (targetInput.value === "") return null;

        return availableActions[selectedKind()].find(
            action => String(action.index) === targetInput.value
        ) || null;
    }

    function updateTransferControls() {

        const updating = selectedMode() === "update";

        newFields.hidden = updating;
        updateFields.hidden = !updating;

        nameInput.disabled = updating;
        nameInput.required = !updating;

        targetInput.disabled = !updating;
        targetInput.required = updating;

        confirmButton.textContent = updating
            ? "Aktualisieren"
            : "Übertragen";

        confirmButton.disabled =
            transferring ||
            transferCompleted ||
            (updating && !selectedTarget());
    }

    function populateTargets() {

        targetInput.replaceChildren(
            new Option("Bitte auswählen …", "")
        );

        for (const action of availableActions[selectedKind()]) {

            targetInput.add(
                new Option(action.name, String(action.index))
            );
        }

        updateTransferControls();
    }

    async function loadTransferActions() {

        availableActions = {image: [], collage: []};

        const response = await designerApiFetch(
            "/api/admin/photobooth-designer/actions"
        );

        if (!response.ok) {
            throw new Error("Aktionsliste konnte nicht geladen werden.");
        }

        const result = await response.json();

        if (
            !Array.isArray(result.image) ||
            !Array.isArray(result.collage)
        ) {
            throw new Error("Ungültige Aktionsliste.");
        }

        availableActions = result;
    }

    newRadio.addEventListener("change", updateTransferControls);
    updateRadio.addEventListener("change", updateTransferControls);

    imageRadio.addEventListener("change", populateTargets);
    collageRadio.addEventListener("change", populateTargets);

    targetInput.addEventListener("change", updateTransferControls);

    function busy() {
        return transferring ||
               exportBusy ||
               storageBusy ||
               historyBusy ||
               overlayImportBusy;
    }

    function blobToDataURL(blob) {

        return new Promise((resolve, reject) => {

            const reader = new FileReader();

            reader.onload = () => resolve(reader.result);

            reader.onerror = () => reject(
                new Error("PNG konnte nicht gelesen werden.")
            );

            reader.readAsDataURL(blob);
        });
    }


    async function checkSingleCompatibility(collage) {

        const photos = collage.merge_definition;

        if (photos.length !== 1) {
            return "Mehrere Fotoflächen benötigen eine Collage.";
        }

        const photo = photos[0];

        if (photo.rotate !== 0) {
            return "Gedrehte Fotoflächen benötigen eine Collage.";
        }

        const png = await createOverlayPNG();
        const bitmap = await createImageBitmap(png);

        try {

            const preview = document.createElement("canvas");

            preview.width = bitmap.width;
            preview.height = bitmap.height;

            const ctx = preview.getContext("2d", {
                willReadFrequently: true
            });

            ctx.drawImage(bitmap, 0, 0);

            const pixels = ctx.getImageData(
                0, 0, preview.width, preview.height
            ).data;

            let left = preview.width;
            let top = preview.height;
            let right = 0;
            let bottom = 0;

            for (let y = 0; y < preview.height; y++) {

                for (let x = 0; x < preview.width; x++) {

                    const alpha = pixels[
                        (y * preview.width + x) * 4 + 3
                    ];

                    if (alpha < 255) {

                        if (x < left) left = x;
                        if (y < top) top = y;
                        if (x + 1 > right) right = x + 1;
                        if (y + 1 > bottom) bottom = y + 1;
                    }
                }
            }

            if (right <= left || bottom <= top) {
                return "Keine transparente Fotofläche erkannt.";
            }

            const expected = [
                photo.pos_x,
                photo.pos_y,
                photo.pos_x + photo.width,
                photo.pos_y + photo.height
            ];

            const actual = [left, top, right, bottom];

            const compatible = actual.every(
                (value, index) =>
                    Math.abs(value - expected[index]) <= 2
            );

            if (!compatible) {
                return "Die PNG-Transparenzgrenzen stimmen nicht " +
                       "mit der Fotofläche überein. " +
                       "Bitte als Collage übertragen.";
            }

            return "";

        } finally {

            bitmap.close();
        }
    }

    $("openTransferDialog").onclick = async () => {


        if (!canSaveOrExport()) return;

        if (busy()) return;

        try {

            canvas.discardActiveObject();
            canvas.requestRenderAll();

            const collage = createCollageData();
            const photos = collage.merge_definition;


            imageRadio.disabled = true;
            collageRadio.checked = true;
            liveviewInput.checked = false;

            transferCompleted = false;
            newRadio.checked = true;
            updateRadio.disabled = true;

            availableActions = {image: [], collage: []};

            populateTargets();

            nameInput.value = String(
                $("designName").value || "Neue Vorlage"
            ).trim().slice(0, 120);


            $("transferInfo").textContent =
                designWidth + " × " +
                designHeight + " px | " +
                photos.length + " Fotofläche(n)";

            message.textContent =
                "Einzelbild-Kompatibilität wird geprüft …";

            confirmButton.disabled = true;
            cancelButton.disabled = true;
            cancelButton.textContent = "Abbrechen";

            transferring = true;
            exportBusy = true;

            dialog.showModal();

            try {

                const reason =
                    await checkSingleCompatibility(collage);

                imageRadio.disabled = Boolean(reason);
                imageRadio.checked = !reason;
                collageRadio.checked = Boolean(reason);

                message.textContent = reason
                    ? reason
                    : "Einzelbild und Collage sind möglich.";

                confirmButton.disabled = false;

            } catch (error) {

                imageRadio.disabled = true;
                collageRadio.checked = true;

                message.textContent =
                    "Einzelbildprüfung fehlgeschlagen: " +
                    error.message;

                confirmButton.disabled = false;

            } finally {

                transferring = false;
                exportBusy = false;
                cancelButton.disabled = false;
            }

            transferring = true;
            exportBusy = true;

            confirmButton.disabled = true;
            cancelButton.disabled = true;

            try {

                await loadTransferActions();

                updateRadio.disabled = false;

            } catch (error) {

                updateRadio.disabled = true;

                message.textContent +=
                    "\n\nBestehende Aktionen konnten nicht geladen werden.";

                console.error(error);

            } finally {

                transferring = false;
                exportBusy = false;
                cancelButton.disabled = false;

                populateTargets();
            }

            nameInput.focus();
            nameInput.select();

        } catch (error) {

            status("Transfer: " + error.message);
        }
    };

    cancelButton.onclick = () => {

        if (!transferring) dialog.close();
    };

    dialog.addEventListener("cancel", event => {

        if (transferring) event.preventDefault();
    });

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (!canSaveOrExport()) return;

        if (busy()) return;

        if (transferCompleted) return;

        const mode = selectedMode();
        const target = selectedTarget();

        if (mode === "update" && !target) {

            message.textContent =
                "Bitte eine bestehende Aktion auswählen.";

            return;
        }

        const name = mode === "update"
            ? target.name
            : nameInput.value.trim();

        if (!name) {

            message.textContent =
                "Bitte einen Aktionsnamen eingeben.";

            return;
        }

        const kind = imageRadio.checked
            ? "image"
            : "collage";

        const controls = [...form.elements];

        const previousDisabled = controls.map(
            control => control.disabled
        );

        transferring = true;
        exportBusy = true;

        controls.forEach(
            control => control.disabled = true
        );

        let success = false;

        try {

            message.textContent =
                "Vorlage wird erstellt …";

            canvas.discardActiveObject();
            canvas.requestRenderAll();

            const collage = createCollageData();
            const png = await createOverlayPNG();

            const data = {
                kind: kind,
                name: name,
                mode: mode,
                target_index: target ? target.index : null,
                target_name: target ? target.name : null,
                png: await blobToDataURL(png),
                collage: collage,
                liveview: liveviewInput.checked
            };

            message.textContent =
                "Vorlage wird an Photobooth übertragen …";

            const response = await designerApiFetch(
                "/api/admin/photobooth-designer/transfer",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(data)
                }
            );

            const result = await response.json();

            if (!response.ok || !result.ok) {

                throw new Error(
                    typeof result.detail === "string"
                        ? result.detail
                        : "Übertragung fehlgeschlagen."
                );
            }

            success = true;
            transferCompleted = true;

            message.textContent =
                "Vorlage erfolgreich übertragen!\n\n" +
                "Aktion: " + result.name + "\n" +
                "Typ: " + (
                    kind === "image"
                        ? "Einzelbild"
                        : "Collage"
                ) + "\n\n" +
                (result.mode === "update"
                    ? "Die bestehende Aktion wurde aktualisiert."
                    : "Die neue Aktion wurde in Photobooth angelegt.") +
                (result.liveview
                    ? "\n\nLiveView-Rahmen wurde ebenfalls eingestellt."
                    : "");

            status(
                "Photobooth-Transfer erfolgreich: " +
                result.name
            );

        } catch (error) {

            console.error(error);

            message.textContent =
                "Fehler: " + error.message;

            status("Transferfehler: " + error.message);

        } finally {

            transferring = false;
            exportBusy = false;

            controls.forEach((control, index) => {
                control.disabled = previousDisabled[index];
            });

            if (success) {

                confirmButton.disabled = true;
                cancelButton.textContent = "Schließen";
            }
        }
    });

    console.log("Photobooth-Transfer bereit");

})();
