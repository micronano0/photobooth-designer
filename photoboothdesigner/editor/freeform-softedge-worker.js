"use strict";

importScripts(
    "freeform-softedge.js?v=126.45.8.7c.1"
);

self.onmessage = event => {

    const request = event.data || {};
    const id = request.id;

    const started = performance.now();

    try {

        if (request.type === "ping") {

            self.postMessage({
                id,
                type: "ready",
                version: FreeformSoftEdge.VERSION
            });

            return;
        }

        if (request.type !== "create") {

            throw new Error(
                "Unbekannte Worker-Anfrage."
            );
        }

        if (!(request.alpha instanceof ArrayBuffer)) {

            throw new Error(
                "Ungueltige Alpha-Daten."
            );
        }

        const alpha = new Uint8Array(
            request.alpha
        );

        const result = FreeformSoftEdge.create(
            alpha,
            request.width,
            request.height,
            request.settings
        );

        self.postMessage({

            id,
            type: "result",

            x: result.x,
            y: result.y,

            width: result.width,
            height: result.height,

            alpha: result.alpha.buffer,

            duration:
                performance.now() - started

        }, [
            result.alpha.buffer
        ]);

    } catch (error) {

        self.postMessage({
            id,
            type: "error",
            message: error.message || String(error)
        });
    }
};
