"use strict";

const AutoSaveDB = (() => {

    const DB_NAME = "photobooth-designer";
    const STORE = "autosave";
    const KEY = "current";

    let connection = null;

    function open() {

        if (connection) return connection;

        connection = new Promise((resolve, reject) => {

            const request = indexedDB.open(DB_NAME, 1);

            request.onupgradeneeded = () => {
                const db = request.result;

                if (!db.objectStoreNames.contains(STORE)) {
                    db.createObjectStore(STORE);
                }
            };

            request.onsuccess = () => {

                const db = request.result;

                db.onversionchange = () => {
                    db.close();
                    connection = null;
                };

                resolve(db);
            };

            request.onerror = () => reject(request.error);

        }).catch(error => {
            connection = null;
            throw error;
        });

        return connection;
    }

    async function read() {

        const db = await open();

        return new Promise((resolve, reject) => {

            const tx = db.transaction(STORE, "readonly");
            const request = tx.objectStore(STORE).get(KEY);

            tx.oncomplete = () =>
                resolve(request.result ?? null);

            tx.onabort = () =>
                reject(tx.error || new Error("Lesen abgebrochen."));
        });
    }

    async function write(json) {

        const db = await open();

        return new Promise((resolve, reject) => {

            const tx = db.transaction(STORE, "readwrite");

            tx.oncomplete = () => resolve();

            tx.onabort = () =>
                reject(tx.error || new Error("Speichern abgebrochen."));

            tx.objectStore(STORE).put(json, KEY);
        });
    }

    async function restore() {

        const saved = await read();

        if (saved !== null) return saved;

        const legacy = localStorage.getItem(STORAGE_KEY);

        if (legacy !== null) {

            const design = JSON.parse(legacy);
            validateDesign(design);

            await write(legacy);

            localStorage.removeItem(STORAGE_KEY);
        }

        return legacy;
    }

    return {read, write, restore};

})();
