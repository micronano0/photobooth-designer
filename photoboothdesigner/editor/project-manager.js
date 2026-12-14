"use strict";

let projectRequestBusy = false;
let projectList = [];
let projectListMode = "all";
let selectedServerProject = null;

async function projectAPI(path, data) {
    const options = {
        cache: "no-store",
        credentials: "same-origin"
    };

    if (data !== undefined) {
        options.method = "POST";
        options.headers = {
            "Content-Type": "application/json"
        };
        options.body = JSON.stringify(data);
    }

    const response = await designerApiFetch("/api/admin/photobooth-designer/" + path, options);
    const result = await response.json();

    if (!response.ok) {
        const error = new Error(
            result.error || result.detail || "Serverfehler"
        );
        error.code = response.status;
        throw error;
    }

    return result;
}

function projectBusy() {
    return projectRequestBusy ||
        storageBusy ||
        historyBusy ||
        exportBusy ||
        overlayImportBusy;
}

function projectFilename(name) {
    return name.trim()
        .replace(/[\\/:*?"<>|]/g, "_")
        .replace(/\.json$/i, "") + ".json";
}

async function saveServerProject(
    saveAs = false,
    duringProjectChange = false
) {

    if (!canSaveOrExport()) return false;

    if (projectRequestBusy || storageBusy ||
        historyBusy || exportBusy ||
        (overlayImportBusy && !duringProjectChange)) {
        return false;
    }

    let name = currentServerProject;
    let overwrite = !!name && !saveAs;

    if (!name || saveAs) {

        const entered = prompt(
            "Projektname:",
            $("designName").value
        );

        if (!entered || !entered.trim()) return;

        name = projectFilename(entered);
        overwrite = false;
    }

    projectRequestBusy = true;

    try {

        const design = serializeDesign();
        design.name = name.replace(/\.json$/i, "");

        const payload = {
            name,
            design,
            overwrite
        };

        let result;

        try {
            result = await projectAPI(
                "project/save", payload
            );

        } catch (error) {

            if (error.code !== 409) throw error;

            if (!confirm(
                name + " existiert bereits.\nÜberschreiben?"
            )) return;

            payload.overwrite = true;

            result = await projectAPI(
                "project/save", payload
            );
        }

        currentServerProject = result.name;
        $("designName").value = design.name;

        markProjectSaved(design);
        autoSave();

        status("Projekt gespeichert: " + result.name);

        return true;

    } catch (error) {

        status("Speicherfehler: " + error.message);
        alert(error.message);

        return false;

    } finally {

        projectRequestBusy = false;
    }
}

async function openServerProject(name) {

    if (!name || projectBusy()) return;

    if (!await confirmProjectChange()) return;

    projectRequestBusy = true;

    try {

        const design = await projectAPI(
            "project/" + encodeURIComponent(name)
        );

        validateDesign(design);

        const restored = await restoreDesign(design);

        if (!restored) return;

        currentServerProject = name;

        markProjectSaved();
        resetHistory();
        autoSave();

        $("projectDialog").close();

        status("Projekt geöffnet: " + name);

        try {
            await projectAPI(
                "recent/opened", {name}
            );
        } catch (error) {
            console.warn("Verlauf:", error);
        }

    } catch (error) {

        status("Ladefehler: " + error.message);
        alert(error.message);

    } finally {

        projectRequestBusy = false;
    }
}

function renderProjectList() {

    const list = $("serverProjectList");
    const search = $("projectSearch").value
        .trim().toLowerCase();

    list.replaceChildren();

    selectedServerProject = null;
    $("projectOpenSelected").disabled = true;
    $("projectRename").disabled = true;
    $("projectDelete").disabled = true;

    const filtered = projectList.filter(item =>
        item.name.toLowerCase().includes(search)
    );

    if (!filtered.length) {

        const empty = document.createElement("p");

        empty.className = "project-empty";
        empty.textContent = "Keine Projekte vorhanden.";

        list.appendChild(empty);
        return;
    }

    for (const item of filtered) {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "project-list-entry";

        const title = document.createElement("strong");
        title.textContent = item.name;

        const info = document.createElement("small");

        if (item.opened) {

            info.textContent = "Geöffnet: " +
                new Date(item.opened)
                    .toLocaleString("de-DE");

        } else {

            info.textContent =
                (item.size / 1024).toFixed(1) +
                " KB | " +
                new Date(item.modified * 1000)
                    .toLocaleString("de-DE");
        }

        button.append(title, info);

        button.onclick = () => {

            list.querySelectorAll("button")
                .forEach(b =>
                    b.classList.remove("selected")
                );

            button.classList.add("selected");

            selectedServerProject = item.name;

            $("projectOpenSelected").disabled = false;
    $("projectRename").disabled = false;
    $("projectDelete").disabled = false;
        };

        button.ondblclick = () =>
            openServerProject(item.name);

        list.appendChild(button);
    }
}

async function showServerProjects(mode = "all") {

    if (projectBusy()) return;

    projectListMode = mode;

    $("projectDialogTitle").textContent =
        mode === "recent"
            ? "Zuletzt geöffnete Projekte"
            : "Meine Projekte";

    $("projectAllTab").classList.toggle(
        "primary", mode === "all"
    );

    $("projectRecentTab").classList.toggle(
        "primary", mode === "recent"
    );

    $("projectClearRecent").hidden =
        mode !== "recent";

    $("projectSearch").value = "";

    try {

        projectList = await projectAPI(
            mode === "recent" ? "recent" : "projects"
        );

        renderProjectList();

        if (!$("projectDialog").open) {
            $("projectDialog").showModal();
        }

    } catch (error) {

        status("Projektserver: " + error.message);
        alert(error.message);
    }
}

$("projectAllTab").onclick =
    () => showServerProjects("all");

$("projectRecentTab").onclick =
    () => showServerProjects("recent");

$("projectSearch").oninput = renderProjectList;

$("projectOpenSelected").onclick =
    () => openServerProject(selectedServerProject);

$("projectCancel").onclick =
    () => $("projectDialog").close();

$("projectClearRecent").onclick = async () => {

    if (!confirm("Verlauf leeren?")) return;

    try {

        await projectAPI("recent/clear", {});
        await showServerProjects("recent");

    } catch (error) {
        alert(error.message);
    }
};

const localImportAction = $("loadDesign").onclick;
const localExportAction = $("saveDesign").onclick;

$("projectImportLocal").onclick = localImportAction;


$("loadDesign").onclick =
    () => showServerProjects("all");

$("saveDesign").onclick =
    () => saveServerProject(false);

$("projectSaveAs").onclick =
    () => saveServerProject(true);


console.log("Server-Projektverwaltung v0.10.1 bereit");

// Projektverwaltung

$("projectRename").onclick = async () => {

    const name = selectedServerProject;

    if (!name || projectBusy()) return;

    const entered = prompt(
        "Neuer Projektname:",
        name.replace(/\.json$/i, "")
    );

    if (!entered || !entered.trim()) return;

    const newName = projectFilename(entered);

    if (newName === name) return;

    projectRequestBusy = true;

    try {

        const result = await projectAPI(
            "project/rename",
            {
                name: name,
                new_name: newName
            }
        );

        if (currentServerProject === name) {

            const wasClean = !hasUnsavedChanges();

            currentServerProject = result.name;

            $("designName").value =
                result.name.replace(/\.json$/i, "");

            if (wasClean) markProjectSaved();

            autoSave();
        }

        status(
            "Projekt umbenannt: " + result.name
        );

    } catch (error) {

        alert(error.message);

    } finally {

        projectRequestBusy = false;
        await showServerProjects(projectListMode);
    }
};


$("projectDelete").onclick = async () => {

    const name = selectedServerProject;

    if (!name || projectBusy()) return;

    if (!confirm(
        'Projekt "' + name +
        '" endgültig löschen?'
    )) return;

    projectRequestBusy = true;

    try {

        await projectAPI(
            "project/delete",
            {name: name}
        );

        if (currentServerProject === name) {

            currentServerProject = null;
            savedProjectSignature = null;

            autoSave();
        }

        status("Projekt gelöscht: " + name);

    } catch (error) {

        alert(error.message);

    } finally {

        projectRequestBusy = false;
        await showServerProjects(projectListMode);
    }
};

console.log("Projektverwaltung erweitert");
