/**
 * Durachok — Sound & Preferences helpers (pure JavaScript)
 */
(function (global) {
    "use strict";

    const STORAGE_KEY = "durachok_offline_prefs_v3";

    const DEFAULTS = {
        muted: false,
        hints: false,
        sortByRank: true,
        playerName: "Игрок",
        botCount: 1,
        difficulty: "normal",
        deckSize: 36,
        allowPassing: false,
        wins: 0,
        games: 0,
    };

    function loadPrefs() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return { ...DEFAULTS };
            const parsed = { ...DEFAULTS, ...JSON.parse(raw) };
            if (![24, 36, 52].includes(Number(parsed.deckSize))) {
                parsed.deckSize = parsed.shortGameDeck === false ? 52 : 36;
            }
            parsed.deckSize = Number(parsed.deckSize);
            parsed.botCount = Math.min(3, Math.max(1, Number(parsed.botCount) || 1));
            delete parsed.shortGameDeck;
            return parsed;
        } catch (_e) {
            return { ...DEFAULTS };
        }
    }

    let prefs = loadPrefs();

    function getPref(key) {
        return prefs[key];
    }

    function setPref(key, value) {
        prefs[key] = value;
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
        } catch (_e) {
            // Ignore storage quota / private mode errors
        }
        return value;
    }

    const SOUND_FILES = {
        begin: "./assets/sounds/begin.mp3",
        place: "./assets/sounds/place.mp3",
        victory: "./assets/sounds/victory.mp3",
        defeat: "./assets/sounds/defeat.mp3",
    };

    function playSound(name) {
        if (getPref("muted")) return;
        const src = SOUND_FILES[name];
        if (!src) return;
        try {
            const audio = new Audio(src);
            audio.volume = 0.4;
            audio.play().catch(() => {});
        } catch (_e) {
            // Ignore playback errors before user interaction
        }
    }

    global.DurachokPrefs = {
        get: getPref,
        set: setPref,
        playSound,
    };
})(window);
