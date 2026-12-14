"use strict";

const FreeformSimplification = (() => {

    const WORKER_URL =
        "freeform-simplification-worker.js?v=126.45.6b.5a";

    const TIMEOUT = 30000;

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

        clearTimer();
        terminateWorker();

        const request = pending;

        pending = null;

        if (request) {

            const error = new Error(
                "Berechnung abgebrochen."
            );

            error.name = "AbortError";

            request.reject(error);
        }
    }

    function finish(error, result) {

        clearTimer();

        const request = pending;

        pending = null;

        if (!request) {
            return;
        }

        if (error) {

            terminateWorker();
            request.reject(error);

        } else {

            request.resolve(result);
        }
    }

    function createWorker() {

        const instance = new Worker(WORKER_URL);

        instance.onmessage = event => {

            if (worker !== instance || !pending) {
                return;
            }

            const response = event.data || {};

            if (response.id !== pending.id) {
                return;
            }

            if (response.type === "error") {

                finish(new Error(
                    response.message ||
                    "Unbekannter Berechnungsfehler."
                ));

                return;
            }

            if (response.type !== pending.expected) {

                finish(new Error(
                    "Unerwartete Worker-Antwort."
                ));

                return;
            }

            finish(null, response);
        };

        instance.onerror = event => {

            if (worker !== instance) {
                return;
            }

            event.preventDefault();

            finish(new Error(
                event.message ||
                "Web Worker konnte nicht ausgefuehrt werden."
            ));

            terminateWorker();
        };

        instance.onmessageerror = () => {

            if (worker !== instance) {
                return;
            }

            finish(new Error(
                "Worker-Antwort konnte nicht gelesen werden."
            ));

            terminateWorker();
        };

        return instance;
    }

    function request(type, payload, expected) {

        if (pending) {
            cancel();
        }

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

                    finish(new Error(
                        "Zeitlimit der Berechnung erreicht."
                    ));

                }, TIMEOUT);

                worker.postMessage({
                    ...payload,
                    id,
                    type
                });

            } catch (error) {

                if (pending && pending.id === id) {

                    finish(error);

                } else {

                    terminateWorker();
                    reject(error);
                }
            }
        });
    }

    function simplify(
        geometry,
        strength = 0.5,
        options = {}
    ) {

        return request(
            "simplify",
            {geometry, strength, options},
            "result"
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
        simplify,
        ping,
        cancel,
        isBusy
    });

})();
