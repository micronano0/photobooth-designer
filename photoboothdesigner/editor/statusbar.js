"use strict";

// Erweiterte Statusleiste

(function () {

    let pending = false;

    function updateStatistics() {

        const objects = canvas.getObjects();

        let photos = 0;
        let texts = 0;
        let images = 0;

        for (const obj of objects) {

            switch (obj.designerType) {

                case "photo":
                    photos++;
                    break;

                case "text":
                    texts++;
                    break;

                case "image":
                    images++;
                    break;
            }
        }

        const selected = canvas.getActiveObjects().length;

        $("statusDimensions").textContent =
            designWidth + " × " + designHeight + " px";

        $("statusPhotos").textContent = photos;
        $("statusTexts").textContent = texts;
        $("statusImages").textContent = images;
        $("statusSelected").textContent = selected;

        $("statusSelected").parentElement.classList.toggle(
            "has-selection", selected > 0
        );
    }

    function scheduleStatistics() {

        if (pending) return;

        pending = true;

        requestAnimationFrame(() => {

            pending = false;

            updateStatistics();
        });
    }

    [
        "object:added",
        "object:removed",
        "object:modified",
        "selection:created",
        "selection:updated",
        "selection:cleared"
    ].forEach(event => {

        canvas.on(event, scheduleStatistics);
    });

    const originalUpdateCanvas = updateCanvas;

    updateCanvas = function (...args) {

        const result = originalUpdateCanvas.apply(this, args);

        scheduleStatistics();

        return result;
    };

    const originalUpdateProperties = updateProperties;

    updateProperties = function (...args) {

        const result =
            originalUpdateProperties.apply(this, args);

        scheduleStatistics();

        return result;
    };

    updateStatistics();

    console.log("Erweiterte Statusleiste bereit.");

})();
