"use strict";

const FreeformSoftEdgeTools = (() => {

    const M = FreeformSoftEdgeMask;

    function markup(prefix) {

        return `
        <div class="freeform-actions">
            <button id="${prefix}Open"
                    type="button"
                    disabled>Kantenweichheit …</button>
        </div>

        <div id="${prefix}Tools"
             class="freeform-offset-tools"
             hidden>

            <strong>Kantenweichheit</strong>

            <label for="${prefix}Direction">Richtung</label>

            <select id="${prefix}Direction">
                <option value="inside">Nach innen</option>
                <option value="outside">Nach außen</option>
                <option value="both">Beidseitig</option>
            </select>

            <label for="${prefix}Width">Breite</label>

            <div class="freeform-offset-distance">
                <input id="${prefix}Width"
                       type="number"
                       min="0"
                       max="500"
                       step="1"
                       value="0">
                <span>px</span>
            </div>

            <input id="${prefix}Slider"
                   aria-label="Kantenweichheit"
                   type="range"
                   min="0"
                   max="100"
                   step="1"
                   value="0">

            <div class="freeform-offset-scale">
                <span>0 px</span>
                <span>50</span>
                <span>100 px</span>
            </div>

            <p id="${prefix}Info"
               class="freeform-offset-info"
               role="status"></p>

            <div class="freeform-actions">
                <button id="${prefix}Apply"
                        class="primary"
                        type="button"
                        disabled>Kantenweichheit anwenden</button>
            </div>

        </div>`;
    }

    function create(prefix,hooks) {

        const $ = suffix =>
            document.getElementById(prefix+suffix);

        let base = null;
        let original = null;
        let preview = null;
        let timer = null;
        let pending = false;
        let sequence = 0;
        let undoSettings = null;

        function isActive() {

            return base !== null;
        }

        function getSettings() {

            return M.getSettings({
                width: $("Width").valueAsNumber,
                direction: $("Direction").value
            });
        }

        function setSettings(settings) {

            const s = M.getSettings(settings);

            $("Width").value = s.width;
            $("Slider").value = Math.min(100,s.width);
            $("Direction").value = s.direction;
        }

        function update() {

            $("Open").disabled =
                isActive() || !hooks.canOpen();

            $("Tools").hidden = !isActive();

            let valid = false;

            try {
                getSettings();
                valid = true;
            } catch {}

            $("Apply").disabled =
                !isActive() ||
                pending ||
                timer !== null ||
                !preview ||
                !valid;
        }

        function refresh() {

            update();
            hooks.render();
        }

        function stopCalculation() {

            sequence++;

            if(timer !== null) {

                clearTimeout(timer);
                timer = null;
            }

            if(pending) {

                FreeformSoftEdgeClient.cancel();
            }

            pending = false;
        }

        function clear() {

            stopCalculation();

            base = null;
            original = null;
            preview = null;
            undoSettings = null;

            $("Info").textContent = "";
            $("Tools").hidden = true;
            $("Apply").disabled = true;
        }

        async function calculate() {

            timer = null;

            if(!isActive()) return;

            const id = ++sequence;

            pending = true;

            try {

                const settings = getSettings();

                const result = await M.create(
                    base.mask,
                    settings,
                    base.matrix
                );

                if(id !== sequence) return;

                preview = result;

                $("Info").textContent = "";

            } catch(error) {

                if(id !== sequence) return;

                preview = null;

                $("Info").textContent =
                    error.message || String(error);

            } finally {

                if(id === sequence) {

                    pending = false;
                    refresh();
                }
            }
        }

        function schedule(delay=150) {

            if(!isActive()) return;

            stopCalculation();

            preview = null;

            try {

                const settings = getSettings();

                $("Info").textContent = "";

                if(settings.width === 0) {

                    preview = base.mask;
                    refresh();
                    return;
                }

            } catch {

                $("Info").textContent =
                    "Bitte ganze Pixelwerte zwischen " +
                    "0 und 500 eingeben.";

                refresh();
                return;
            }

            timer = setTimeout(calculate,delay);

            refresh();
        }

        function open() {

            if(isActive() || !hooks.canOpen()) return;

            try {

                base = hooks.getBase();

                original = M.getSettings(
                    hooks.getSettings()
                );

                setSettings(original);

                undoSettings = null;

                if(hooks.onOpen) hooks.onOpen();

                schedule(0);

            } catch(error) {

                clear();

                if(hooks.onError) hooks.onError(error);

                refresh();
            }
        }

        function cancel() {

            if(!isActive()) return;

            clear();

            if(hooks.onCancel) hooks.onCancel();

            refresh();
        }

        function apply() {

            if(!isActive() ||
               pending ||
               timer !== null ||
               !preview) return;

            try {

                hooks.onApply(
                    getSettings(),
                    preview
                );

            } catch(error) {

                $("Info").textContent =
                    error.message || String(error);

                refresh();
                return;
            }

            clear();
            refresh();
        }

        function handleHistory(event) {

            if(!isActive()) return false;

            if(!event.ctrlKey && !event.metaKey) {

                return false;
            }

            const key = event.key.toLowerCase();

            if(key !== "z" && key !== "y") {

                return false;
            }

            event.preventDefault();

            if(event.repeat) return true;

            const redo =
                key === "y" ||
                (key === "z" && event.shiftKey);

            if(redo) {

                if(undoSettings) {

                    setSettings(undoSettings);
                    undoSettings = null;
                    schedule(0);
                }

            } else {

                try {

                    const current = getSettings();

                    if(
                        current.width !== original.width ||
                        current.direction !== original.direction
                    ) {

                        undoSettings = current;

                        setSettings(original);
                        schedule(0);
                    }

                } catch {

                    setSettings(original);
                    schedule(0);
                }
            }

            return true;
        }

        $("Open").onclick = open;

        $("Width").oninput = () => {

            undoSettings = null;

            const value = $("Width").valueAsNumber;

            if(Number.isFinite(value)) {

                $("Slider").value =
                    Math.max(0,Math.min(100,value));
            }

            schedule();
        };

        $("Width").onchange = () => schedule(0);

        $("Slider").oninput = () => {

            undoSettings = null;

            $("Width").value = $("Slider").value;

            schedule();
        };

        $("Slider").onchange = () => schedule(0);

        $("Direction").onchange = () => {

            undoSettings = null;
            schedule(0);
        };

        $("Apply").onclick = apply;

        return Object.freeze({
            isActive,
            getPreview:()=>preview,
            update,
            open,
            clear,
            cancel,
            apply,
            handleHistory
        });
    }

    return Object.freeze({
        markup,
        create
    });

})();
