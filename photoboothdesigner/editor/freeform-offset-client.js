"use strict";

const FreeformOffsetClient = (() => {

    const WORKER_URL =
        "freeform-offset-worker.js?v=126.45.7c.1a";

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

        if (worker !== null) {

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
                "Offset-Berechnung abgebrochen."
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

            if (worker !== instance) return;

            const response = event.data || {};

            if (!pending) return;

            if (response.id !== pending.id) return;

            if (response.type === "error") {

                finish(new Error(
                    response.message ||
                    "Unbekannter Offset-Fehler."
                ));

                return;
            }

            if (
                response.type !== pending.expected
            ) {

                finish(new Error(
                    "Unerwartete Worker-Antwort."
                ));

                return;
            }

            finish(null, response);
        };

        instance.onerror = event => {

            if (worker !== instance) return;

            event.preventDefault();

            finish(new Error(
                event.message ||
                "Offset-Worker fehlgeschlagen."
            ));
        };

        instance.onmessageerror = () => {

            if (worker !== instance) return;

            finish(new Error(
                "Offset-Worker-Antwort unlesbar."
            ));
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

                if (worker === null) {

                    worker = createWorker();
                }

                pending = {
                    id,
                    expected,
                    resolve,
                    reject
                };

                timer = setTimeout(() => {

                    if (
                        pending &&
                        pending.id === id
                    ) {

                        finish(new Error(
                            "Offset-Berechnung: " +
                            "Zeitlimit ueberschritten."
                        ));
                    }

                }, TIMEOUT);

                worker.postMessage({
                    id,
                    type,
                    ...payload
                });

            } catch (error) {

                if (
                    pending &&
                    pending.id === id
                ) {

                    finish(error);

                } else {

                    terminateWorker();
                    reject(error);
                }
            }
        });
    }

    function offset(
        geometry,
        delta = 0,
        options = {}
    ) {

        return request(
            "offset",
            {
                geometry,
                delta,
                options
            },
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
        offset,
        ping,
        cancel,
        isBusy
    });

})();
