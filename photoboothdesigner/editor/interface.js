"use strict";

const interfaceMenus =
    [...document.querySelectorAll(".menubar .menu")];

function closeInterfaceMenus(except = null) {
    for (const menu of interfaceMenus) {
        if (menu !== except) menu.open = false;
    }
}

for (const menu of interfaceMenus) {
    menu.addEventListener("toggle", () => {
        if (menu.open) closeInterfaceMenus(menu);
    });
}

document.addEventListener("click", event => {

    const proxy = event.target.closest("[data-action]");

    if (proxy) {
        const target = document.getElementById(
            proxy.dataset.action
        );

        if (target && !target.disabled) {
            closeInterfaceMenus();
            target.click();
        }

        return;
    }

    if (!event.target.closest(".menu")) {
        closeInterfaceMenus();
    }

    if (event.target.closest(".menu-panel button")) {
        closeInterfaceMenus();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeInterfaceMenus();
    }
});

document.getElementById("toggleSidebar").onclick = () => {
    document.body.classList.toggle("sidebar-hidden");
};

console.log("Neue Benutzeroberflaeche v0.10.0 bereit");

// Automatischer Zoom

let fitZoomFrame = null;

const fitZoomObserver = new ResizeObserver(() => {

    if ($("zoom").value !== "fit") return;

    if (fitZoomFrame !== null) {
        cancelAnimationFrame(fitZoomFrame);
    }

    fitZoomFrame = requestAnimationFrame(() => {

        fitZoomFrame = null;

        if ($("zoom").value === "fit") {
            updateCanvas();
        }
    });
});

fitZoomObserver.observe(
    document.querySelector(".workspace")
);

console.log("Automatischer Zoom bereit");

// Verstellbare Seitenleiste

const sidebarResizer = $("sidebarResizer");
const sidebarWidthKey = "photobooth-designer-sidebar-width";

const sidebarMinWidth = 260;
const sidebarMaxWidth = 600;
const sidebarDefaultWidth = 380;

let sidebarWidth = sidebarDefaultWidth;
let sidebarDrag = null;

function setSidebarWidth(width, save = false) {

    sidebarWidth = Math.round(
        Math.max(
            sidebarMinWidth,
            Math.min(sidebarMaxWidth, width)
        )
    );

    document.documentElement.style.setProperty(
        "--sidebar-width",
        sidebarWidth + "px"
    );

    sidebarResizer.setAttribute(
        "aria-valuenow", sidebarWidth
    );

    if (save) {
        try {
            localStorage.setItem(
                sidebarWidthKey,
                String(sidebarWidth)
            );
        } catch (error) {
            console.warn("Seitenleistenbreite:", error);
        }
    }
}

sidebarResizer.setAttribute("aria-valuemin", sidebarMinWidth);
sidebarResizer.setAttribute("aria-valuemax", sidebarMaxWidth);

try {

    const stored = localStorage.getItem(sidebarWidthKey);

    if (stored !== null && Number.isFinite(Number(stored))) {
        sidebarWidth = Number(stored);
    }

} catch (error) {
    console.warn("Seitenleistenbreite:", error);
}

setSidebarWidth(sidebarWidth);

sidebarResizer.addEventListener("pointerdown", event => {

    if (event.button !== 0 || sidebarDrag) return;

    event.preventDefault();

    sidebarDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWidth: document.querySelector(".sidebar")
            .getBoundingClientRect().width
    };

    sidebarResizer.setPointerCapture(event.pointerId);

    document.body.classList.add("sidebar-resizing");
});

sidebarResizer.addEventListener("pointermove", event => {

    if (!sidebarDrag ||
        sidebarDrag.pointerId !== event.pointerId) return;

    const delta = sidebarDrag.startX - event.clientX;

    setSidebarWidth(sidebarDrag.startWidth + delta);
});

function finishSidebarDrag(event) {

    if (!sidebarDrag ||
        sidebarDrag.pointerId !== event.pointerId) return;

    sidebarDrag = null;

    document.body.classList.remove("sidebar-resizing");

    setSidebarWidth(sidebarWidth, true);
}

sidebarResizer.addEventListener("pointerup", finishSidebarDrag);
sidebarResizer.addEventListener("pointercancel", finishSidebarDrag);
sidebarResizer.addEventListener("lostpointercapture", finishSidebarDrag);

sidebarResizer.addEventListener("dblclick", () => {
    setSidebarWidth(sidebarDefaultWidth, true);
});

sidebarResizer.addEventListener("keydown", event => {

    if (event.key === "ArrowLeft") {
        event.preventDefault();
        setSidebarWidth(sidebarWidth + 10, true);
    }

    if (event.key === "ArrowRight") {
        event.preventDefault();
        setSidebarWidth(sidebarWidth - 10, true);
    }

    if (event.key === "Home") {
        event.preventDefault();
        setSidebarWidth(sidebarDefaultWidth, true);
    }
});

console.log("Verstellbare Seitenleiste bereit");

// Schnellzugriff Seitenleiste

const sidebarCollapse = $("sidebarCollapse");

function syncSidebarCollapse() {

    const hidden = document.body.classList.contains(
        "sidebar-hidden"
    );

    const label = hidden
        ? "Seitenleiste einblenden"
        : "Seitenleiste ausblenden";

    sidebarCollapse.title = label;

    sidebarCollapse.setAttribute("aria-label", label);
    sidebarCollapse.setAttribute("aria-expanded", !hidden);
}

sidebarCollapse.onclick = () => {
    $("toggleSidebar").click();
};

$("toggleSidebar").addEventListener(
    "click", syncSidebarCollapse
);

syncSidebarCollapse();


// Einklappbare Seitenleistenbereiche

for (const button of document.querySelectorAll(".panel-toggle")) {

    const panel = $(button.dataset.panel + "Panel");

    const key = "photobooth-designer-panel-" +
        button.dataset.panel;

    function setPanelExpanded(expanded, save = false) {

        panel.hidden = !expanded;

        button.setAttribute(
            "aria-expanded",
            String(expanded)
        );

        if (save) {
            try {
                localStorage.setItem(
                    key,
                    expanded ? "open" : "closed"
                );
            } catch (error) {
                console.warn("Panel-Zustand:", error);
            }
        }
    }

    let expanded = true;

    try {
        expanded = localStorage.getItem(key) !== "closed";
    } catch (error) {
        console.warn("Panel-Zustand:", error);
    }

    setPanelExpanded(expanded);

    button.addEventListener("click", () => {
        setPanelExpanded(panel.hidden, true);
    });
}

console.log("Einklappbare Seitenleistenbereiche bereit");


// Vertikal verstellbare Seitenleistenbereiche

(() => {

    const sidebar = document.querySelector(".sidebar");
    const resizer = $("panelResizer");
    const layersPanel = $("layersPanel");
    const propertiesPanel = $("propertiesPanel");

    const storageKey =
        "photobooth-designer-panel-height";

    const defaultRatio = 35;

    let ratio = defaultRatio;
    let drag = null;

    function setRatio(value, save = false) {

        ratio = Math.max(
            10,
            Math.min(85, value)
        );

        sidebar.style.setProperty(
            "--layers-height", ratio + "%"
        );

        resizer.setAttribute(
            "aria-valuemin", "10"
        );

        resizer.setAttribute(
            "aria-valuemax", "85"
        );

        resizer.setAttribute(
            "aria-valuenow", Math.round(ratio)
        );

        if (save) {
            try {
                localStorage.setItem(
                    storageKey, String(ratio)
                );
            } catch (error) {
                console.warn(error);
            }
        }
    }

    try {

        const saved = localStorage.getItem(storageKey);

        if (saved !== null &&
            Number.isFinite(Number(saved))) {

            ratio = Number(saved);
        }

    } catch (error) {
        console.warn(error);
    }

    setRatio(ratio);

    resizer.addEventListener("pointerdown", event => {

        if (event.button !== 0 ||
            layersPanel.hidden ||
            propertiesPanel.hidden) return;

        event.preventDefault();

        drag = {
            pointerId: event.pointerId,
            startY: event.clientY,
            startRatio: ratio,
            height: sidebar.clientHeight
        };

        resizer.setPointerCapture(event.pointerId);

        document.body.classList.add("panel-resizing");
    });

    resizer.addEventListener("pointermove", event => {

        if (!drag ||
            drag.pointerId !== event.pointerId) return;

        const delta = event.clientY - drag.startY;

        setRatio(
            drag.startRatio +
            delta / drag.height * 100
        );
    });

    function finishDrag(event) {

        if (!drag ||
            drag.pointerId !== event.pointerId) return;

        drag = null;

        document.body.classList.remove("panel-resizing");

        setRatio(ratio, true);
    }

    resizer.addEventListener("pointerup", finishDrag);
    resizer.addEventListener("pointercancel", finishDrag);
    resizer.addEventListener("lostpointercapture", finishDrag);

    resizer.addEventListener("dblclick", () => {
        setRatio(defaultRatio, true);
    });

    resizer.addEventListener("keydown", event => {

        if (event.key === "ArrowUp") {
            event.preventDefault();
            setRatio(ratio - 2, true);
        }

        if (event.key === "ArrowDown") {
            event.preventDefault();
            setRatio(ratio + 2, true);
        }

        if (event.key === "Home") {
            event.preventDefault();
            setRatio(defaultRatio, true);
        }
    });

    console.log("Vertikale Blockverstellung bereit");

})();
