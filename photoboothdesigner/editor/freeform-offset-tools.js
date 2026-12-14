"use strict";

const FreeformOffsetTools = (() => {

    const G = FreeformGeometry;
    const C = FreeformOffsetClient;

    const CACHE_LIMIT = 24;
    const MAX_DISTANCE = 8000;

    function create(prefix, hooks) {

        const $ = suffix =>
            document.getElementById(prefix + suffix);

        let base = null;
        let preview = null;
        let timer = null;
        let pending = false;
        let ready = false;
        let sequence = 0;
        let undoValue = null;

        const cache = new Map();

        function isActive() {

            return base !== null;
        }

        function distance() {

            return $("Distance").valueAsNumber;
        }

        function validDistance(value) {

            return Number.isInteger(value) &&
                Math.abs(value) <= MAX_DISTANCE;
        }

        function setDistance(value) {

            $("Distance").value = value;

            $("Slider").value = Math.max(
                -100, Math.min(100, value)
            );
        }

        function stopCalculation() {

            sequence++;

            clearTimeout(timer);
            timer = null;

            if (pending) {

                C.cancel();
            }

            pending = false;
            ready = false;
        }

        function update() {

            const active = isActive();

            $("Open").disabled =
                active || !hooks.canOpen();

            $("Tools").hidden = !active;

            

            $("Apply").disabled =
                !active ||
                !ready ||
                pending ||
                timer !== null ||
                !preview ||
                !validDistance(distance()) ||
                distance() === 0;
        }

        function refresh() {

            update();
            hooks.render();
        }

        function clear() {

            stopCalculation();

            base = null;
            preview = null;
            undoValue = null;

            cache.clear();

            $("Tools").hidden = true;
            
            $("Apply").disabled = true;
        }

        function showResult(result) {

            preview = result;
            ready = true;

            $("Original").textContent =
                base.points.length;

            $("Remaining").textContent =
                result.points.length;

            $("Info").textContent = "";
        }

        async function calculate() {

            timer = null;

            if (!base) return;

            const currentBase = base;
            const id = ++sequence;
            const delta = distance();
            const join = $("Join").value;

            if (!validDistance(delta)) {

                pending = false;
                ready = false;
                preview = null;

                $("Remaining").textContent = "–";

                $("Info").textContent =
                    "Bitte ganze Pixelwerte zwischen -8000 und 8000 eingeben.";

                refresh();

                return;
            }

            pending = true;
            ready = false;

            refresh();

            try {

                const key = JSON.stringify([
                    delta, join
                ]);

                let result;
                

                if (delta === 0) {

                    result = G.upgradeGeometry(
                        currentBase
                    );

                } else if (cache.has(key)) {

                    result = cache.get(key);

                } else {

                    const input = hooks.toWorker
                        ? hooks.toWorker(currentBase)
                        : currentBase;

                    const response = await C.offset(
                        input,
                        delta,
                        {join}
                    );

                    if (
                        sequence !== id ||
                        base !== currentBase
                    ) return;

                    result = hooks.fromWorker
                        ? hooks.fromWorker(response.geometry)
                        : response.geometry;

                    

                    G.validateGeometry(result);

                    if (hooks.validateResult) {

                        hooks.validateResult(result);
                    }

                    if (cache.size >= CACHE_LIMIT) {

                        cache.delete(
                            cache.keys().next().value
                        );
                    }

                    cache.set(key, result);
                }

                if (
                    sequence !== id ||
                    base !== currentBase
                ) return;

                showResult(result);

            } catch (error) {

                if (
                    sequence !== id ||
                    base !== currentBase
                ) return;

                preview = null;
                ready = false;

                $("Remaining").textContent = "–";

                $("Info").textContent =
                    error.message || String(error);

            } finally {

                if (
                    sequence === id &&
                    base === currentBase
                ) {

                    pending = false;
                    refresh();
                }
            }
        }

        function schedule(delay = 100) {

            if (!base) return;

            stopCalculation();

            preview = null;

            if (!validDistance(distance())) {

                $("Remaining").textContent = "–";

                $("Info").textContent =
                    "Bitte ganze Pixelwerte zwischen -8000 und 8000 eingeben.";

                refresh();

                return;
            }

            if (distance() === 0) {

                showResult(
                    G.upgradeGeometry(base)
                );

                refresh();

                return;
            }

            pending = true;

            $("Remaining").textContent = "–";

            $("Info").textContent = "";

            timer = setTimeout(
                calculate, delay
            );

            refresh();
        }

        function open() {

            if (
                isActive() ||
                !hooks.canOpen()
            ) return;

            try {

                base = G.upgradeGeometry(
                    hooks.getGeometry()
                );

                preview = G.upgradeGeometry(base);

                ready = true;
                undoValue = null;

                cache.clear();

                setDistance(0);

                $("Join").value = "round";

                $("Tools").hidden = false;

                showResult(preview);

                if (hooks.onOpen) {

                    hooks.onOpen();
                }

                refresh();

            } catch (error) {

                clear();
                refresh();

                if (hooks.onError) {

                    hooks.onError(error);
                }
            }
        }

        function cancel() {

            if (!base) return;

            clear();

            if (hooks.onCancel) {

                hooks.onCancel();
            }

            refresh();
        }

        function apply() {

            if (
                !base ||
                !ready ||
                pending ||
                timer !== null ||
                !preview ||
                !validDistance(distance()) ||
                distance() === 0
            ) return;

            const result = G.upgradeGeometry(
                preview
            );

            try {

                G.validateGeometry(result);

                if (hooks.validateResult) {

                    hooks.validateResult(result);
                }

                hooks.onApply(result);

            } catch (error) {

                $("Info").textContent =
                    error.message || String(error);

                refresh();

                return;
            }

            clear();

            refresh();
        }

        

        function handleHistory(event) {

            if (!base) return false;

            if (
                !event.ctrlKey &&
                !event.metaKey
            ) return false;

            const key = event.key.toLowerCase();

            if (
                key !== "z" &&
                key !== "y"
            ) return false;

            event.preventDefault();

            if (event.repeat) return true;

            const redo =
                key === "y" ||
                (key === "z" && event.shiftKey);

            const current = distance();

            if (redo) {

                if (
                    current !== 0 ||
                    undoValue === null
                ) return true;

                setDistance(undoValue);

                undoValue = null;

            } else {

                if (
                    current === 0 ||
                    !validDistance(current)
                ) return true;

                undoValue = current;

                setDistance(0);
            }

            schedule(0);

            return true;
        }

        function getPreview() {

            return preview || base;
        }

        function getBase() {

            return base;
        }

        $("Open").onclick = open;

        $("Slider").oninput = () => {

            undoValue = null;

            setDistance(
                Number($("Slider").value)
            );

            schedule();
        };

        $("Slider").onchange = () => {

            schedule(0);
        };

        $("Distance").oninput = () => {

            undoValue = null;

            const value = distance();

            if (validDistance(value)) {

                $("Slider").value = Math.max(
                    -100, Math.min(100, value)
                );
            }

            schedule();
        };

        $("Distance").onchange = () => {

            const value = distance();

            if (Number.isFinite(value)) {
                setDistance(Math.round(value));
            }

            schedule(0);
        };

        $("Join").onchange = () => {

            undoValue = null;

            schedule(0);
        };

        
        
        $("Apply").onclick = apply;

        return Object.freeze({
            isActive,
            getBase,
            getPreview,
            update,
            clear,
            open,
            cancel,
            apply,
            handleHistory
        });
    }

    return Object.freeze({
        create
    });

})();
