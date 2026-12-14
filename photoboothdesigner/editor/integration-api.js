"use strict";

const designerAuthModule = import(
    "/assets/auth-CyfwoILm.js"
);

async function designerApiFetch(path, options = {}) {

    const url = new URL(path, location.origin);

    if (
        url.origin !== location.origin ||
        !url.pathname.startsWith(
            "/api/admin/photobooth-designer/"
        )
    ) {
        throw new Error("Ungueltige Designer-API-Adresse.");
    }

    const auth = await designerAuthModule;
    const token = auth.r();

    if (!token) {
        throw new Error(
            "Bitte zuerst in Photobooth anmelden."
        );
    }

    const headers = new Headers(options.headers || {});

    headers.set("Authorization", "Bearer " + token);

    const response = await fetch(url, {
        ...options,
        headers,
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error"
    });

    if (response.status === 401) {
        throw new Error(
            "Photobooth-Anmeldung fehlt oder ist abgelaufen."
        );
    }

    return response;
}

async function designerFontBuffer(fontId) {

    const response = await designerApiFetch(
        "/api/admin/photobooth-designer/fonts/" +
        encodeURIComponent(fontId)
    );

    if (!response.ok) {
        throw new Error("Schriftdatei nicht erreichbar.");
    }

    return response.arrayBuffer();
}
