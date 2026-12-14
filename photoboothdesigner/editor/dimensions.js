"use strict";

// Direkte Steuerung der Vorlagenabmessungen

(function () {

    const width = $("width");
    const height = $("height");

    const portrait = $("orientationPortrait");
    const landscape = $("orientationLandscape");

    let timer = null;
    let pending = false;

    function syncOrientation() {

        const isPortrait = designHeight > designWidth;
        const isLandscape = designWidth > designHeight;

        portrait.classList.toggle("active", isPortrait);
        landscape.classList.toggle("active", isLandscape);

        portrait.setAttribute(
            "aria-pressed", String(isPortrait)
        );

        landscape.setAttribute(
            "aria-pressed", String(isLandscape)
        );
    }

    function validDimensions() {

        const w = Number(width.value);
        const h = Number(height.value);

        return (
            Number.isInteger(w) &&
            Number.isInteger(h) &&
            w >= 100 && w <= 8000 &&
            h >= 100 && h <= 8000
        );
    }

    function cancelPending() {

        clearTimeout(timer);
        pending = false;
    }

    function restoreInputs() {

        cancelPending();

        width.value = designWidth;
        height.value = designHeight;

        syncOrientation();
    }

    function commit() {

        cancelPending();

        if (storageBusy || historyBusy || exportBusy) {
            restoreInputs();
            return;
        }

        if (!validDimensions()) return;

        if (
            Number(width.value) === designWidth &&
            Number(height.value) === designHeight
        ) return;

        recordHistory();

        resizeCanvas();

        syncOrientation();

        recordHistory();
        scheduleAutoSave();
    }

    for (const input of [width, height]) {

        input.addEventListener("input", () => {

            clearTimeout(timer);

            pending = true;

            if (validDimensions()) {

                timer = setTimeout(() => {

                    if (pending) commit();

                }, 600);
            }
        });

        input.addEventListener("change", () => {

            if (validDimensions()) {
                commit();
            } else {
                restoreInputs();
            }
        });

        input.addEventListener("keydown", event => {

            if (event.key === "Enter") {

                event.preventDefault();

                if (validDimensions()) {
                    commit();
                } else {
                    restoreInputs();
                }
            }

            if (event.key === "Escape") {

                restoreInputs();
            }
        });
    }

    function setOrientation(target) {

        if (storageBusy || historyBusy || exportBusy) return;

        cancelPending();

        if (!validDimensions()) restoreInputs();

        const w = Number(width.value);
        const h = Number(height.value);

        if (target === "portrait") {

            width.value = Math.min(w, h);
            height.value = Math.max(w, h);

        } else {

            width.value = Math.max(w, h);
            height.value = Math.min(w, h);
        }

        commit();
    }

    portrait.onclick = () => setOrientation("portrait");
    landscape.onclick = () => setOrientation("landscape");

    // Auch nach Projektwechsel und Undo/Redo aktualisieren.

    const originalUpdateCanvas = updateCanvas;

    updateCanvas = function (...args) {

        if (storageBusy || historyBusy) {
            cancelPending();
        }

        const result = originalUpdateCanvas.apply(this, args);

        syncOrientation();

        return result;
    };

    syncOrientation();

    console.log("Direkte Vorlagenabmessungen bereit.");

})();
