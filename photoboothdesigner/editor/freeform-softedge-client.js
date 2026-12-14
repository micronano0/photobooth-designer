"use strict";

const FreeformSoftEdgeClient = (() => {

    const WORKER_URL =
        "freeform-softedge-worker.js?v=126.45.8.7c.1";

    const TIMEOUT = 60000;

    let worker = null;
    let pending = null;
    let sequence = 0;
    let timer = null;

    function clearTimer() {

        if (timer !== null) {

            clearTimeout(timer);
            timer = null;
        }
    }

    function terminateWorker() {

        if (worker) {

            worker.terminate();
            worker = null;
        }
    }

    function cancel() {

        const request = pending;

        pending = null;

        clearTimer();
        terminateWorker();

        if (request) {

            const error = new Error(
                "Berechnung abgebrochen."
            );

            error.name = "AbortError";

            request.reject(error);
        }
    }

    function finish(error, result) {

        const request = pending;

        pending = null;

        clearTimer();

        if (error) {

            terminateWorker();

            if (request) {
                request.reject(error);
            }

        } else if (request) {

            request.resolve(result);
        }
    }

    function createWorker() {

        const instance = new Worker(WORKER_URL);

        instance.onmessage = event => {

            if (
                worker !== instance ||
                !pending
            ) return;

            const response = event.data || {};

            if (response.id !== pending.id) return;

            if (response.type === "error") {

                finish(new Error(
                    response.message ||
                    "Fehler bei der Kantenberechnung."
                ));

                return;
            }

            if (response.type !== pending.expected) {

                finish(new Error(
                    "Unerwartete Worker-Antwort."
                ));

                return;
            }

            if (response.type === "result") {

                try {

                    if (
                        !(response.alpha instanceof ArrayBuffer) ||
                        !Number.isInteger(response.x) ||
                        !Number.isInteger(response.y) ||
                        !Number.isFinite(response.duration) ||
                        response.duration < 0
                    ) {
                        throw new Error(
                            "Ungueltiges Worker-Ergebnis."
                        );
                    }

                    response.alpha = new Uint8Array(
                        response.alpha
                    );

                    FreeformSoftEdge.validateMask(
                        response.alpha,
                        response.width,
                        response.height
                    );

                } catch (error) {

                    finish(error);
                    return;
                }
            }

            finish(null, response);
        };

        instance.onerror = event => {

            if (worker !== instance) return;

            event.preventDefault();

            finish(new Error(
                event.message ||
                "Softedge Worker fehlgeschlagen."
            ));
        };

        instance.onmessageerror = () => {

            if (worker !== instance) return;

            finish(new Error(
                "Worker-Daten konnten nicht gelesen werden."
            ));
        };

        return instance;
    }

    function request(
        type,
        payload,
        expected,
        transfer = []
    ) {

        if (pending) cancel();

        return new Promise((resolve, reject) => {

            const id = ++sequence;

            try {

                if (!worker) {

                    worker = createWorker();
                }

                pending = {
                    id,
                    expected,
                    resolve,
                    reject
                };

                timer = setTimeout(() => {

                    if (pending?.id !== id) return;

                    finish(new Error(
                        "Zeitlimit der Kantenberechnung erreicht."
                    ));

                }, TIMEOUT);

                worker.postMessage({

                    id,
                    type,
                    ...payload

                }, transfer);

            } catch (error) {

                if (pending?.id === id) {

                    finish(error);

                } else {

                    terminateWorker();
                    reject(error);
                }
            }
        });
    }

    async function create(
        alpha,
        width,
        height,
        settings
    ) {

        FreeformSoftEdge.validateMask(
            alpha, width, height
        );

        const options =
            FreeformSoftEdge.normalizeSettings(settings);

        // Eigene Kopie fuer den Transfer.
        // Die Originalmaske bleibt verfuegbar.

        const buffer = new Uint8Array(alpha).buffer;

        return request(

            "create",

            {
                alpha: buffer,
                width,
                height,
                settings: options
            },

            "result",

            [buffer]
        );
    }

    function ping() {

        return request(
            "ping",
            {},
            "ready"
        );
    }

    function isBusy() {

        return pending !== null;
    }

    return Object.freeze({
        create,
        ping,
        cancel,
        isBusy
    });

})();
