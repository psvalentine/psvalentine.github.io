/**
 * Durachok — Offline UI Controller (pure JavaScript)
 * Handles setup screen, game table rendering, click & drag-and-drop play,
 * card flight animations, announcements, auto-done timer, and modals.
 */
(function (global) {
    "use strict";

    const E = global.DurachokEngine;
    const B = global.DurachokBots;
    const P = global.DurachokPrefs;

    const DONE_TIMEOUT_SECONDS = 8;
    const SHOWN_OPPONENT_CARDS = 8;
    const PILE_DEPTH = 4;

    /* ---------------- Inline SVG Icons ---------------- */
    const ICONS = {
        swords: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" y1="14" x2="9" y2="18"/><line x1="7" y1="17" x2="4" y2="20"/><line x1="3" y1="19" x2="5" y2="21"/></svg>`,
        shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>`,
        check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
        hand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>`,
        trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`,
        forward: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 17 20 12 15 7"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>`,
        crown: `<svg class="crown-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/></svg>`,
        bot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>`,
        lightbulb: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`,
        lightbulbOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16.8 11.2c.8-.9 1.2-2 1.2-3.2a6 6 0 0 0-9.3-5"/><path d="m2 2 20 20"/><path d="M6.3 6.3a4.67 4.67 0 0 0 1.2 5.2c.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`,
        volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>`,
        volumeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
        floatingCard: `<svg viewBox="0 0 512 512" aria-hidden="true"><g><path d="M290.133,460.8H128V213.333c0-4.719-3.823-8.533-8.533-8.533c-4.71,0-8.533,3.814-8.533,8.533v256c0,4.719,3.823,8.533,8.533,8.533h170.667c4.71,0,8.533-3.814,8.533-8.533S294.844,460.8,290.133,460.8z"/><path d="M401.041,0H110.95C92.117,0,76.8,15.317,76.8,34.15V477.85c0,18.833,15.317,34.15,34.15,34.15H401.05c18.833,0,34.15-15.317,34.15-34.15V34.15C435.2,15.317,419.883,0,401.041,0z M418.133,477.85c0,9.421-7.663,17.084-17.092,17.084H110.95c-9.421,0-17.084-7.663-17.084-17.084V34.15c0-9.421,7.663-17.084,17.084-17.084H401.05c9.421,0,17.084,7.663,17.084,17.084V477.85z"/><path d="M177.493,71.68l-25.6-34.133c-3.226-4.301-10.428-4.301-13.653,0l-25.6,34.133c-2.278,3.038-2.278,7.202,0,10.24l25.6,34.133c1.613,2.15,4.139,3.413,6.827,3.413s5.214-1.263,6.827-3.422l25.6-34.133C179.772,78.882,179.772,74.709,177.493,71.68z M145.067,96.708L130.133,76.8l14.933-19.908L160,76.8L145.067,96.708z"/><path d="M399.36,430.089l-25.6-34.133c-3.226-4.301-10.428-4.301-13.653,0l-25.6,34.133c-2.278,3.029-2.278,7.202,0,10.231l25.6,34.133c1.613,2.15,4.139,3.413,6.827,3.413s5.214-1.263,6.827-3.413l25.6-34.133C401.638,437.291,401.638,433.118,399.36,430.089z M366.933,455.108L352,435.2l14.933-19.908l14.933,19.908L366.933,455.108z"/><path d="M339.627,250.889l-76.8-102.4c-3.226-4.301-10.428-4.301-13.653,0l-76.8,102.4c-2.278,3.029-2.278,7.202,0,10.231l76.8,102.4c1.613,2.15,4.139,3.413,6.827,3.413s5.214-1.263,6.827-3.413l76.8-102.4C341.905,258.091,341.905,253.918,339.627,250.889z M256,344.175L189.867,256L256,167.825L322.133,256L256,344.175z"/><path d="M392.533,34.133H221.867c-4.71,0-8.533,3.814-8.533,8.533s3.823,8.533,8.533,8.533H384v247.467c0,4.719,3.823,8.533,8.533,8.533s8.533-3.814,8.533-8.533v-256C401.067,37.948,397.244,34.133,392.533,34.133z"/></g></svg>`,
    };

    /* ---------------- App State ---------------- */
    const state = {
        game: null,
        bots: null,
        humanName: P.get("playerName") || "Игрок",
        selected: null,
        arranged: null,
        seenRoundView: null,
        announcementTimer: null,
        introActive: false,
        introTimers: [],
        doneTimer: null,
        doneTimerKey: null,
        resultsShown: false,
        resultsTimer: null,
        shownHandFocus: null,
        lastConfig: null,
        drag: null,
        knownTableCards: new Set(),
    };

    /* ---------------- DOM References ---------------- */
    const $ = (id) => document.getElementById(id);

    const els = {
        floatingCards: $("floating-cards"),
        flightLayer: $("flight-layer"),
        dragOverlay: $("drag-overlay"),

        setupScreen: $("setup-screen"),
        setupForm: $("setup-form"),
        playerNameInput: $("player-name"),
        botCountGroup: $("bot-count-group"),
        difficultyGroup: $("difficulty-group"),
        deckGroup: $("deck-group"),
        optPassing: $("opt-passing"),
        btnResumeGame: $("btn-resume-game"),
        btnStartGame: $("btn-start-game"),
        setupStats: $("setup-stats"),

        gameScreen: $("game-screen"),
        btnHomeLogo: $("btn-home-logo"),
        gameModePill: $("game-mode-pill"),
        btnHints: $("btn-hints"),
        btnMute: $("btn-mute"),
        btnRestart: $("btn-restart"),
        btnMenu: $("btn-menu"),

        opponentsList: $("opponents-list"),
        deckPile: $("deck-pile"),
        tableArea: $("table-area"),
        announcementWrap: $("announcement-wrap"),
        discardPile: $("discard-pile"),

        hintBar: $("hint-bar"),
        playerNameLabel: $("player-name-label"),
        playerRoleBadge: $("player-role-badge"),
        spectateTip: $("spectate-tip"),
        sortSuit: $("sort-suit"),
        sortRank: $("sort-rank"),
        playerHand: $("player-hand"),
        actionCol: $("action-col"),

        resultsModal: $("results-modal"),
        resultsTitle: $("results-title"),
        resultsDesc: $("results-desc"),
        resultsList: $("results-list"),
        btnPlayAgain: $("btn-play-again"),
        btnBackSetup: $("btn-back-setup"),

        handsModal: $("hands-modal"),
        handsList: $("hands-list"),
        btnCloseHands: $("btn-close-hands"),
    };

    /* ---------------- Mobile Landscape Lock ---------------- */
    function isTouchDevice() {
        return window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    }

    function isCssRotated() {
        return (
            window.matchMedia &&
            window.matchMedia("(pointer: coarse) and (orientation: portrait)").matches
        );
    }

    function tryLockLandscape(withFullscreen = false) {
        if (!isTouchDevice()) return;

        const lockOri = () => {
            if (screen.orientation && typeof screen.orientation.lock === "function") {
                screen.orientation.lock("landscape").catch(() => {});
            }
        };

        const isStandalone =
            window.matchMedia("(display-mode: standalone)").matches ||
            window.matchMedia("(display-mode: fullscreen)").matches ||
            Boolean(window.navigator.standalone);

        if (withFullscreen && !isStandalone && !document.fullscreenElement) {
            const root = document.documentElement;
            const req = root.requestFullscreen || root.webkitRequestFullscreen;
            if (typeof req === "function") {
                Promise.resolve(req.call(root, { navigationUI: "hide" }))
                    .then(lockOri)
                    .catch(lockOri);
                return;
            }
        }

        lockOri();
    }

    /* ---------------- Helpers ---------------- */
    function pileLean(index) {
        return ((index * 37) % 24) - 12;
    }

    function fanStep(count) {
        return Math.min(4, 32 / Math.max(count, 1));
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function cardEl(card, isTrump, extraClass = "") {
        const div = document.createElement("div");
        div.className = `playing-card${!card ? " card-back" : ""}${isTrump ? " is-trump" : ""}${extraClass ? " " + extraClass : ""}`;
        if (card) {
            if (isTrump) div.dataset.trump = E.suitOf(card);
            const img = document.createElement("img");
            img.src = `./assets/cards/${card}.svg`;
            img.alt = E.cardName(card);
            img.draggable = false;
            div.appendChild(img);
        } else {
            div.setAttribute("aria-hidden", "true");
        }
        return div;
    }

    function roleBadgeHtml(action, turned, place) {
        if (place !== undefined) {
            return `<span class="role-badge badge-out">${ICONS.trophy}Вышел · ${place}-й</span>`;
        }
        if (action === "attack") {
            return turned
                ? `<span class="role-badge badge-done">${ICONS.check}Готово</span>`
                : `<span class="role-badge badge-attack">${ICONS.swords}Атакует</span>`;
        }
        if (action === "defend") {
            return turned
                ? `<span class="role-badge badge-taking">${ICONS.hand}Берёт</span>`
                : `<span class="role-badge badge-defend">${ICONS.shield}Защищается</span>`;
        }
        return "";
    }

    /* ---------------- Floating Background Cards ---------------- */
    function initFloatingCards() {
        const frag = document.createDocumentFragment();
        const count = 12;
        for (let depth = 0; depth < count; depth++) {
            const wrapper = document.createElement("div");
            wrapper.innerHTML = ICONS.floatingCard;
            const svg = wrapper.firstElementChild;
            const duration = 12 + Math.random() * 14;
            const scale = 0.4 + depth * 0.12;
            const rotate = Math.random() * 360;
            const blur = Math.max(depth - 7, 0);

            svg.classList.add("floating-card");
            svg.style.left = `${Math.random() * 110 - 5}%`;
            svg.style.setProperty("--dur", `${duration.toFixed(2)}s`);
            svg.style.setProperty("--delay", `${(-Math.random() * duration).toFixed(2)}s`);
            svg.style.setProperty("--card-scale", scale.toFixed(2));
            svg.style.setProperty("--card-rotate", `${rotate.toFixed(1)}deg`);
            if (blur > 0) svg.style.filter = `blur(${blur}px)`;

            frag.appendChild(svg);
        }
        els.floatingCards.appendChild(frag);
    }

    /* ---------------- Setup Screen ---------------- */
    function hasActiveGame() {
        return Boolean(state.game && !state.game.isFinished());
    }

    function syncSetupUI() {
        els.optPassing.checked = Boolean(P.get("allowPassing"));

        const deckSize = [24, 36, 52].includes(Number(P.get("deckSize")))
            ? Number(P.get("deckSize"))
            : 36;
        const botCount = Math.min(3, Math.max(1, Number(P.get("botCount")) || 1));

        els.botCountGroup.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.classList.toggle("active", Number(btn.dataset.bots) === botCount);
        });

        const diff = P.get("difficulty") || "normal";
        els.difficultyGroup.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.difficulty === diff);
        });

        els.deckGroup.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.classList.toggle("active", Number(btn.dataset.deck) === deckSize);
        });

        // Show "Вернуться в игру" if a game is currently paused
        const resumable = hasActiveGame();
        els.btnResumeGame.hidden = !resumable;
        els.btnStartGame.textContent = resumable ? "Начать новую игру" : "Начать игру";
        els.btnStartGame.classList.toggle("btn-primary", !resumable);
        els.btnStartGame.classList.toggle("btn-secondary", resumable);

        const games = Number(P.get("games")) || 0;
        const wins = Number(P.get("wins")) || 0;
        if (games > 0) {
            els.setupStats.hidden = false;
            els.setupStats.textContent = `Сыграно партий: ${games} · Побед: ${wins}`;
        } else {
            els.setupStats.hidden = true;
        }
    }

    function bindSetupEvents() {
        els.playerNameInput.addEventListener("input", () => {
            P.set("playerName", els.playerNameInput.value);
        });

        els.btnResumeGame.addEventListener("click", () => {
            tryLockLandscape(true);
            resumeGame();
        });

        els.botCountGroup.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                P.set("botCount", Number(btn.dataset.bots));
                syncSetupUI();
            });
        });

        els.difficultyGroup.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                P.set("difficulty", btn.dataset.difficulty);
                syncSetupUI();
            });
        });

        els.deckGroup.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                P.set("deckSize", Number(btn.dataset.deck));
                syncSetupUI();
            });
        });

        els.optPassing.addEventListener("change", () => {
            P.set("allowPassing", els.optPassing.checked);
        });

        els.setupForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const rawName = els.playerNameInput.value.trim();
            const playerName = rawName || "Игрок";
            P.set("playerName", playerName);

            const config = {
                playerName,
                botCount: Math.min(3, Math.max(1, Number(P.get("botCount")) || 1)),
                difficulty: P.get("difficulty") || "normal",
                deckSize: [24, 36, 52].includes(Number(P.get("deckSize")))
                    ? Number(P.get("deckSize"))
                    : 36,
                allowPassing: Boolean(P.get("allowPassing")),
            };
            tryLockLandscape(true);
            startNewGame(config);
        });
    }

    /* ---------------- Start / Stop Game ---------------- */
    function clearIntroTimers() {
        for (const t of state.introTimers) {
            clearTimeout(t);
        }
        state.introTimers = [];
        state.introActive = false;
    }

    function cleanupTimers() {
        clearIntroTimers();
        if (state.bots) {
            state.bots.stop();
            state.bots = null;
        }
        if (state.announcementTimer) {
            clearTimeout(state.announcementTimer);
            state.announcementTimer = null;
        }
        if (state.doneTimer) {
            clearTimeout(state.doneTimer);
            state.doneTimer = null;
            state.doneTimerKey = null;
        }
        if (state.resultsTimer) {
            clearTimeout(state.resultsTimer);
            state.resultsTimer = null;
        }
        cancelDrag();
    }

    function startNewGame(config) {
        cleanupTimers();
        state.lastConfig = { ...config };
        state.humanName = config.playerName;
        state.selected = null;
        state.arranged = null;
        state.seenRoundView = null;
        state.resultsShown = false;
        state.shownHandFocus = null;
        state.knownTableCards = new Set();

        els.resultsModal.hidden = true;
        els.handsModal.hidden = true;
        els.announcementWrap.innerHTML = "";
        els.flightLayer.innerHTML = "";

        // Pick unique random bot names that don't collide with playerName
        const availableNames = B.BOT_NAMES.filter(
            (n) => n.toLowerCase() !== config.playerName.toLowerCase(),
        );
        for (let i = availableNames.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [availableNames[i], availableNames[j]] = [availableNames[j], availableNames[i]];
        }
        const botConfigs = [];
        for (let i = 0; i < config.botCount; i++) {
            const name = availableNames[i] || `Бот ${i + 1}`;
            botConfigs.push({ name, difficulty: config.difficulty });
        }

        const allPlayers = [config.playerName, ...botConfigs.map((b) => b.name)];
        const game = new E.Game(allPlayers, {
            randomisePlayerOrder: false,
            deckSize: config.deckSize,
            allowPassing: config.allowPassing,
        });

        state.game = game;
        state.bots = new B.BotController(game, config.playerName, botConfigs, handleBotAction);

        // Mode pill text
        const diffLabel =
            config.difficulty === "easy"
                ? "Новичок"
                : config.difficulty === "hard"
                  ? "Сильный"
                  : "Обычный";
        const deckLabel =
            config.deckSize === 24
                ? "24 карты"
                : config.deckSize === 52
                  ? "52 карты"
                  : "36 карт";
        const passLabel = config.allowPassing ? "Переводной" : "Подкидной";
        els.gameModePill.innerHTML = `<strong>${deckLabel}</strong> · ${passLabel} · ${diffLabel}`;

        els.setupScreen.hidden = true;
        els.gameScreen.hidden = false;

        P.playSound("begin");
        renderHeaderControls();

        // Prepare opening banner sequence before gameplay begins
        const initialView = game.getStateForPlayer(config.playerName);
        state.introActive = true;
        state.seenRoundView = roundViewOf(initialView);
        renderAll([]);

        // Animate initial deal visually from deck
        requestAnimationFrame(() => animateInitialDeal(allPlayers.length));

        // Show Banner 1 (who has lowest trump) -> Banner 2 (your role) -> start game
        playOpeningSequence(initialView);
    }

    function openMenuFromGame() {
        if (!hasActiveGame()) {
            returnToMenu();
            return;
        }
        clearIntroTimers();
        if (state.announcementTimer) {
            clearTimeout(state.announcementTimer);
            state.announcementTimer = null;
        }
        els.announcementWrap.innerHTML = "";
        if (state.bots) state.bots.pause();
        clearDoneTimer();
        els.actionCol.innerHTML = "";
        cancelDrag();
        els.handsModal.hidden = true;
        els.gameScreen.hidden = true;
        els.setupScreen.hidden = false;
        syncSetupUI();
    }

    function resumeGame() {
        if (!hasActiveGame()) return;
        els.setupScreen.hidden = true;
        els.gameScreen.hidden = false;
        renderHeaderControls();
        renderAll([]);
        if (state.bots) state.bots.resume(300);
    }

    function returnToMenu() {
        cleanupTimers();
        state.game = null;
        els.resultsModal.hidden = true;
        els.handsModal.hidden = true;
        els.gameScreen.hidden = true;
        els.setupScreen.hidden = false;
        syncSetupUI();
    }

    /* ---------------- Actions & Move Dispatch ---------------- */
    function playHumanMove(move) {
        if (!state.game || state.game.isFinished() || state.introActive) return;

        // Snapshot current table card rects in case this move clears the table
        const tableSnapshot = snapshotTableCards();

        try {
            const actions = state.game.makeMove(state.humanName, move);
            state.selected = null;
            afterActions(actions, tableSnapshot);
        } catch (_err) {
            // Silently ignore invalid move
            state.selected = null;
            renderAll([]);
        }
    }

    function handleBotAction(_botName, _move, actions) {
        // Snapshot happened before bot acted? Since bots run synchronously in step(),
        // we intercept via a lightweight pre-snapshot? Even simpler: animate bot card arrival
        // directly from seat to table after render, and for table clearing use table area center!
        afterActions(actions, null);
    }

    function afterActions(actions, tableSnapshot) {
        if (actions.some((a) => a.type === "place" || a.type === "cover")) {
            P.playSound("place");
        }

        const pickup = actions.find((a) => a.type === "pickup") || null;
        const newRound = actions.some((a) => a.type === "new_round");

        // Trigger clear-table flight animation if round ended
        if (pickup || newRound) {
            animateTableClear(tableSnapshot, pickup);
        }

        renderAll(actions);

        // Animate newly arrived bot cards flying from bot seat
        requestAnimationFrame(() => {
            animateArrivals(actions);
            if (newRound) {
                animateReplenish();
            }
        });

        // Update seen-hands modal live if open
        if (!els.handsModal.hidden) {
            renderHandsModal();
        }

        if (state.game.isFinished()) {
            finishGame();
        } else if (state.bots) {
            state.bots.schedule(newRound ? 650 : 0);
        }
    }

    function finishGame() {
        if (state.resultsShown || !state.game) return;
        state.resultsShown = true;
        if (state.bots) state.bots.stop();
        clearDoneTimer();

        const results = state.game.getResults();
        const { winners, durak } = E.gameResult(results);
        const isDraw = durak === null && winners.includes(state.humanName) && winners.length > 1;
        const won = !isDraw && winners.includes(state.humanName);
        const lost = durak !== null && durak === state.humanName;

        P.set("games", (Number(P.get("games")) || 0) + 1);
        if (won) {
            P.set("wins", (Number(P.get("wins")) || 0) + 1);
        }

        state.resultsTimer = setTimeout(() => {
            P.playSound(lost ? "defeat" : "victory");
            showResultsModal(results, winners, durak);
        }, 550);
    }

    /* ---------------- Flight Animations ---------------- */
    function snapshotTableCards() {
        const items = [];
        els.tableArea.querySelectorAll(".attack-slot .playing-card").forEach((el) => {
            const rect = el.getBoundingClientRect();
            const img = el.querySelector("img");
            if (rect.width > 0) {
                items.push({ rect, src: img ? img.src : null });
            }
        });
        return items;
    }

    function animateTableClear(snapshot, pickup) {
        const targetSelector = pickup
            ? pickup.player === state.humanName
                ? "#player-hand"
                : `[data-seat="${CSS.escape(pickup.player)}"]`
            : '[data-pile="discard"]';
        const targetEl = document.querySelector(targetSelector);
        if (!targetEl) return;

        const targetRect = targetEl.getBoundingClientRect();
        const items =
            snapshot && snapshot.length > 0
                ? snapshot
                : [{ rect: els.tableArea.getBoundingClientRect(), src: null, fallback: true }];

        items.forEach((item, idx) => {
            const card = document.createElement("div");
            card.className = `playing-card flying-card${!item.src ? " card-back" : ""}`;
            const w = item.fallback ? 64 : item.rect.width;
            const h = item.fallback ? 90 : item.rect.height;
            const startX = item.fallback
                ? item.rect.left + item.rect.width / 2 - w / 2
                : item.rect.left;
            const startY = item.fallback
                ? item.rect.top + item.rect.height / 2 - h / 2
                : item.rect.top;

            card.style.width = `${w}px`;
            card.style.height = `${h}px`;
            card.style.left = `${startX}px`;
            card.style.top = `${startY}px`;
            if (item.src) {
                const img = document.createElement("img");
                img.src = item.src;
                card.appendChild(img);
            }
            els.flightLayer.appendChild(card);

            const dx = targetRect.left + targetRect.width / 2 - (startX + w / 2);
            const dy = targetRect.top + targetRect.height / 2 - (startY + h / 2);
            const scale = targetRect.height > 0 ? Math.min(1, targetRect.height / h) : 0.5;
            const rot = (pickup ? 0 : pileLean(idx)) + (isCssRotated() ? 90 : 0);
            const startRot = isCssRotated() ? 90 : 0;

            const anim = card.animate(
                [
                    { transform: `translate(0, 0) scale(1) rotate(${startRot}deg)`, opacity: 1 },
                    {
                        transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${rot}deg)`,
                        opacity: 0,
                    },
                ],
                {
                    duration: 420,
                    delay: idx * 45,
                    easing: "cubic-bezier(0.4, 0, 0.7, 1)",
                    fill: "forwards",
                },
            );
            anim.onfinish = () => card.remove();
        });
    }

    function animateArrivals(actions) {
        const playedBy = new Map();
        for (const a of actions) {
            if ((a.type === "place" || a.type === "cover") && a.player !== state.humanName) {
                playedBy.set(a.card, a.player);
            }
        }
        if (playedBy.size === 0) return;

        playedBy.forEach((playerName, cardCode) => {
            const seatEl = document.querySelector(`[data-seat="${CSS.escape(playerName)}"]`);
            const cardNode = els.tableArea.querySelector(
                `[data-table-card="${CSS.escape(cardCode)}"]`,
            );
            if (!seatEl || !cardNode) return;

            const from = seatEl.getBoundingClientRect();
            const to = cardNode.getBoundingClientRect();
            const dx = from.left + from.width / 2 - (to.left + to.width / 2);
            const dy = from.top + from.height / 2 - (to.top + to.height / 2);

            cardNode.animate(
                [
                    { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0.7 },
                    { transform: "translate(0, 0) scale(1)", opacity: 1 },
                ],
                {
                    duration: 300,
                    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                },
            );
        });
    }

    function flyBackFromDeck(targetEl, delayMs) {
        const deckEl = document.querySelector('[data-pile="deck"]');
        if (!deckEl || !targetEl) return;
        const from = deckEl.getBoundingClientRect();
        const to = targetEl.getBoundingClientRect();
        if (from.width === 0 || to.width === 0) return;

        const card = document.createElement("div");
        card.className = "playing-card card-back flying-card";
        card.style.width = `${from.width}px`;
        card.style.height = `${from.height}px`;
        card.style.left = `${from.left}px`;
        card.style.top = `${from.top}px`;
        card.style.opacity = "0";
        els.flightLayer.appendChild(card);

        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        const endScale = Math.max(0.35, Math.min(1, to.height / from.height));

        const rot = isCssRotated() ? 90 : 0;
        const anim = card.animate(
            [
                { transform: `translate(0, 0) scale(1) rotate(${rot}deg)`, opacity: 0.95 },
                { transform: `translate(${dx}px, ${dy}px) scale(${endScale}) rotate(${rot}deg)`, opacity: 0.1 },
            ],
            {
                duration: 340,
                delay: delayMs,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "forwards",
            },
        );
        anim.onfinish = () => card.remove();
    }

    function animateInitialDeal(playerCount) {
        const targets = [
            els.playerHand,
            ...Array.from(els.opponentsList.querySelectorAll("[data-seat]")),
        ];
        let step = 0;
        for (let round = 0; round < 3; round++) {
            for (const target of targets) {
                flyBackFromDeck(target, step * 55);
                step++;
            }
        }
    }

    function animateReplenish() {
        if (!state.game) return;
        const view = state.game.getStateForPlayer(state.humanName);
        if (view.deckSize === 0) return;
        const targets = [
            els.playerHand,
            ...Array.from(els.opponentsList.querySelectorAll("[data-seat]")),
        ];
        targets.forEach((t, i) => flyBackFromDeck(t, 220 + i * 65));
    }

    /* ---------------- Round Announcements ---------------- */
    function announcedRole(view) {
        const { player } = view;
        if (player.out !== null) return null;
        if (player.action === "defend") return "defend";
        return player.action === "attack" && player.beganRound ? "attack" : null;
    }

    function roundViewOf(view) {
        const everyone = [view.player, ...view.players];
        return {
            me: view.player.name,
            role: announcedRole(view),
            tableSize: Object.keys(view.tableTop).length,
            attacker: everyone.find((p) => p.beganRound)?.name ?? null,
            defender: everyone.find((p) => p.action === "defend")?.name ?? null,
        };
    }

    function sameRoundView(a, b) {
        return (
            a.me === b.me &&
            a.role === b.role &&
            a.tableSize === b.tableSize &&
            a.attacker === b.attacker &&
            a.defender === b.defender
        );
    }

    function computeAnnouncement(before, after) {
        // Check if attack was passed on
        let pass = null;
        if (
            before &&
            before.defender &&
            after.defender &&
            before.defender !== after.defender &&
            before.tableSize > 0 &&
            after.tableSize > before.tableSize
        ) {
            pass = { from: before.defender, to: after.defender };
        }

        if (pass && pass.to === after.me) {
            return { kind: "role", role: "defend", opponent: after.attacker, passedBy: pass.from };
        }
        if (pass) {
            return { kind: "passed", from: pass.from, to: pass.to, byMe: pass.from === after.me };
        }

        if (after.role === null) return null;
        const newRound = before === null || (before.tableSize > 0 && after.tableSize === 0);
        if (!newRound && before.role === after.role) return null;

        const opponent = after.role === "attack" ? after.defender : after.attacker;
        return { kind: "role", role: after.role, opponent, passedBy: null };
    }

    const BANNER_MS = 1150;

    function showAnnouncementBanner({ icon, title, detail, tone, trumpSuit, overCards = false }) {
        els.announcementWrap.classList.toggle("over-cards", overCards);
        const trumpAttr = trumpSuit ? ` data-trump="${trumpSuit}"` : "";
        els.announcementWrap.innerHTML = `
            <div class="announcement-card"${trumpAttr}>
                <p class="announcement-title ${tone}">${icon}<span>${escapeHtml(title)}</span></p>
                ${detail ? `<p class="announcement-detail">${escapeHtml(detail)}</p>` : ""}
            </div>
        `;

        if (state.announcementTimer) clearTimeout(state.announcementTimer);
        state.announcementTimer = setTimeout(() => {
            els.announcementWrap.innerHTML = "";
            state.announcementTimer = null;
        }, BANNER_MS);
    }

    function roleBannerConfig(content) {
        if (content.kind === "passed") {
            return {
                icon: ICONS.forward,
                title: "Перевод!",
                detail: content.byMe
                    ? `Теперь защищается ${content.to}`
                    : `${content.from} перевёл атаку на ${content.to}`,
                tone: "tone-passed",
            };
        }
        if (content.role === "attack") {
            return {
                icon: ICONS.swords,
                title: "Ваш ход",
                detail: content.opponent ? `Защищается ${content.opponent}` : "",
                tone: "tone-attack",
            };
        }
        return {
            icon: ICONS.shield,
            title: "Вы защищаетесь",
            detail: content.passedBy
                ? `${content.passedBy} перевёл атаку на вас`
                : content.opponent
                  ? `Атакует ${content.opponent}`
                  : "",
            tone: "tone-defend",
        };
    }

    function playOpeningSequence(initialView) {
        const { opening, trump } = initialView;
        const starterName = opening?.starter || roundViewOf(initialView).attacker || "";
        const lowestDetail = opening?.lowestTrumpCard
            ? `Младший козырь: ${E.cardShortName(opening.lowestTrumpCard)}`
            : "Козырей на руках нет — жребий";

        // Banner 1: who has the lowest trump and goes first (1.1s)
        showAnnouncementBanner({
            icon: `<span class="announcement-suit" aria-hidden="true">${E.suitSymbol(trump.suit)}</span>`,
            title: `${starterName} ходит`,
            detail: lowestDetail,
            tone: "tone-trump",
            trumpSuit: trump.suit,
            overCards: false,
        });

        const rv = roundViewOf(initialView);
        const roleContent = computeAnnouncement(null, rv);

        const finishIntro = () => {
            state.introActive = false;
            state.introTimers = [];
            if (!state.game || state.game.isFinished()) return;
            renderAll([]);
            if (state.bots) state.bots.schedule(120);
        };

        if (roleContent) {
            // Banner 2: "Ваш ход" or "Вы защищаетесь" with identical speed (1.1s)
            const tRole = setTimeout(() => {
                if (!state.game || !state.introActive) return;
                showAnnouncementBanner({ ...roleBannerConfig(roleContent), overCards: false });
            }, BANNER_MS);

            // Start gameplay right after Banner 2 finishes
            const tStart = setTimeout(finishIntro, BANNER_MS * 2);
            state.introTimers.push(tRole, tStart);
        } else {
            // 3-4 player game where human is neither opening attacker nor defender
            const tStart = setTimeout(finishIntro, BANNER_MS);
            state.introTimers.push(tStart);
        }
    }

    function updateAnnouncement(view) {
        const rv = roundViewOf(view);
        if (state.seenRoundView && sameRoundView(state.seenRoundView, rv)) {
            return;
        }
        const prev = state.seenRoundView;
        state.seenRoundView = rv;

        const content = computeAnnouncement(prev, rv);
        if (!content) return;

        showAnnouncementBanner({ ...roleBannerConfig(content), overCards: rv.tableSize > 0 });
    }

    /* ---------------- Auto-Done Countdown Timer ---------------- */
    function clearDoneTimer() {
        if (state.doneTimer) {
            clearTimeout(state.doneTimer);
            state.doneTimer = null;
            state.doneTimerKey = null;
        }
    }

    /* ---------------- Rendering ---------------- */
    function renderHeaderControls() {
        const hints = Boolean(P.get("hints"));
        const muted = Boolean(P.get("muted"));

        els.btnHints.innerHTML = hints ? ICONS.lightbulb : ICONS.lightbulbOff;
        els.btnHints.title = hints ? "Подсказки: вкл" : "Подсказки: выкл";
        els.btnHints.setAttribute("aria-pressed", String(hints));

        els.btnMute.innerHTML = muted ? ICONS.volumeOff : ICONS.volume;
        els.btnMute.title = muted ? "Звук: выкл" : "Звук: вкл";
        els.btnMute.setAttribute("aria-pressed", String(!muted));
    }

    function getCurrentHand(view) {
        const by = P.get("sortByRank") ? "rank" : "suit";
        return E.arrangeHand(view.player.deck, view.trump.suit, by, state.arranged);
    }

    function getTargets(view, holding) {
        if (!holding) return null;
        const table = E.tableCards(view);
        const cover = new Set();
        for (let i = 0; i < table.length; i++) {
            if (E.canCover(view, holding, i)) cover.add(i);
        }
        return {
            place: E.canPlace(view, holding),
            cover,
        };
    }

    function renderAll(_actions) {
        if (!state.game) return;
        const view = state.game.getStateForPlayer(state.humanName);
        const table = E.tableCards(view);
        const turn = E.turnOf(view);
        const hand = getCurrentHand(view);
        const playable = state.introActive
            ? new Set()
            : new Set(hand.filter((card) => E.movesFor(view, card).length > 0));

        // Deselect if selected card is no longer playable
        if (state.selected && !playable.has(state.selected)) {
            state.selected = null;
        }

        const holding =
            state.drag && playable.has(state.drag.card) ? state.drag.card : state.selected;
        const targets = getTargets(view, holding);
        const places = E.placesOf([view.player, ...view.players]);
        const seenHands = E.visibleHands(view);

        renderOpponents(view, places, seenHands);
        renderDeck(view);
        renderDiscard(view);
        renderTable(view, table, targets, holding);
        renderPlayerSection(view, table, turn, hand, playable, places, seenHands);
        updateAnnouncement(view);
    }

    function renderOpponents(view, places, seenHands) {
        const seenNames = new Set(seenHands.map((h) => h.name));
        els.opponentsList.innerHTML = "";

        for (const other of view.players) {
            const count = E.handSize(other);
            const shown = Math.min(count, SHOWN_OPPONENT_CARDS);
            const inRound = other.out === null && other.action !== "none" && !other.turned;
            const canSee = seenNames.has(other.name);

            const li = document.createElement("li");
            li.className = "opponent-seat";
            if (inRound && other.action === "attack") li.classList.add("is-attacking");
            if (inRound && other.action === "defend") li.classList.add("is-defending");
            if (other.out !== null) li.classList.add("is-out");
            if (canSee) {
                li.classList.add("is-clickable");
                li.title = `Посмотреть карты игрока ${other.name}`;
                li.addEventListener("click", () => {
                    state.shownHandFocus = other.name;
                    openHandsModal();
                });
            }

            const head = document.createElement("div");
            head.className = "opponent-head";
            head.innerHTML = `
                <span class="avatar" aria-hidden="true">${ICONS.bot}</span>
                <span class="opponent-name">${escapeHtml(other.name)}</span>
            `;
            li.appendChild(head);

            const cardsWrap = document.createElement("div");
            cardsWrap.className = "opponent-cards";
            cardsWrap.dataset.seat = other.name;
            for (let i = 0; i < shown; i++) {
                const faceCard =
                    other.deck.type === "visible" ? other.deck.cards[i] : undefined;
                const isTrump = faceCard ? E.suitOf(faceCard) === view.trump.suit : false;
                cardsWrap.appendChild(cardEl(faceCard, isTrump));
            }
            if (count !== null) {
                const countSpan = document.createElement("span");
                countSpan.className = "opponent-count";
                countSpan.textContent = String(count);
                cardsWrap.appendChild(countSpan);
            }
            li.appendChild(cardsWrap);

            const badge = roleBadgeHtml(other.action, other.turned, places.get(other.name));
            if (badge) {
                const badgeWrap = document.createElement("div");
                badgeWrap.innerHTML = badge;
                li.appendChild(badgeWrap.firstElementChild);
            }

            els.opponentsList.appendChild(li);
        }
    }

    function renderDeck(view) {
        const { deckSize, trump } = view;
        const backs = deckSize === null ? PILE_DEPTH : Math.min(Math.max(deckSize - 1, 0), PILE_DEPTH);
        const label =
            deckSize === null
                ? "Колода"
                : deckSize === 0
                  ? "Колода пуста"
                  : `Осталось: ${deckSize}`;

        els.deckPile.innerHTML = "";

        const stack = document.createElement("div");
        stack.className = "deck-stack";

        const anchor = document.createElement("span");
        anchor.className = "deck-anchor";
        anchor.dataset.pile = "deck";
        stack.appendChild(anchor);

        if (deckSize === null || deckSize > 0) {
            const trumpCard = cardEl(trump.card, true, "deck-trump-card");
            stack.appendChild(trumpCard);

            for (let depth = 0; depth < backs; depth++) {
                const back = cardEl(undefined, false, "deck-back-card");
                back.style.transform = `translate(${depth * -1.5}px, ${depth * -1.5}px)`;
                stack.appendChild(back);
            }
        } else {
            const emptySlot = document.createElement("span");
            emptySlot.className = `empty-trump-slot${E.isRedSuit(trump.suit) ? " is-red" : ""}`;
            emptySlot.textContent = E.suitSymbol(trump.suit);
            stack.appendChild(emptySlot);
        }

        els.deckPile.appendChild(stack);

        const meta = document.createElement("div");
        meta.className = "deck-meta";
        meta.innerHTML = `
            <span class="trump-pill" data-trump="${trump.suit}">
                Козырь
                <span class="trump-suit-sym${E.isRedSuit(trump.suit) ? " is-red" : ""}">${E.suitSymbol(trump.suit)}</span>
            </span>
            <span class="pile-label">${escapeHtml(label)}</span>
        `;
        els.deckPile.appendChild(meta);
    }

    function renderDiscard(view) {
        const count = view.discardSize;
        const shown = count === null ? PILE_DEPTH : Math.min(count, PILE_DEPTH);
        const label =
            count === null ? "Отбой" : count > 0 ? `В отбое: ${count}` : "Отбой";

        els.discardPile.innerHTML = "";
        const stack = document.createElement("div");
        stack.className = "discard-stack";
        stack.dataset.pile = "discard";

        if (count === 0) {
            const empty = document.createElement("span");
            empty.className = "discard-empty";
            empty.style.transform = `rotate(${pileLean(0)}deg)`;
            stack.appendChild(empty);
        } else {
            for (let depth = 0; depth < shown; depth++) {
                const back = cardEl(undefined, false, "discard-card");
                back.style.transform = `rotate(${pileLean(depth)}deg)`;
                stack.appendChild(back);
            }
        }

        els.discardPile.appendChild(stack);

        const p = document.createElement("p");
        p.className = "pile-label";
        p.textContent = label;
        els.discardPile.appendChild(p);
    }

    function renderTable(view, table, targets, holding) {
        const role = view.player.out === null ? view.player.action : "none";
        els.tableArea.className = "table-area";
        if (role === "attack") els.tableArea.classList.add("role-attack");
        if (role === "defend") els.tableArea.classList.add("role-defend");
        if (targets && targets.place) els.tableArea.classList.add("can-place");

        els.tableArea.innerHTML = "";

        const nextKnown = new Set();

        table.forEach((pair, position) => {
            nextKnown.add(pair.card);
            if (pair.coveredBy) nextKnown.add(pair.coveredBy);

            const slot = document.createElement("div");
            slot.className = "attack-slot";
            slot.dataset.slot = String(position);

            const bottom = document.createElement("div");
            bottom.className = "attack-bottom";
            const bottomCard = cardEl(
                pair.card,
                E.suitOf(pair.card) === view.trump.suit,
                state.knownTableCards.has(pair.card) ? "" : "card-enter",
            );
            bottomCard.dataset.tableCard = pair.card;
            bottom.appendChild(bottomCard);

            if (targets && targets.cover.has(position)) {
                const coverBtn = document.createElement("button");
                coverBtn.type = "button";
                coverBtn.className = "cover-target-btn";
                coverBtn.dataset.coverPos = String(position);
                coverBtn.setAttribute("aria-label", `Побить карту ${E.cardName(pair.card)}`);
                coverBtn.addEventListener("click", () => {
                    if (holding) {
                        playHumanMove({ type: "cover", card: holding, position });
                    }
                });
                bottom.appendChild(coverBtn);
            }
            slot.appendChild(bottom);

            if (pair.coveredBy) {
                const top = document.createElement("div");
                top.className = "attack-cover";
                const topCard = cardEl(
                    pair.coveredBy,
                    E.suitOf(pair.coveredBy) === view.trump.suit,
                    state.knownTableCards.has(pair.coveredBy) ? "" : "card-enter",
                );
                topCard.dataset.tableCard = pair.coveredBy;
                top.appendChild(topCard);
                slot.appendChild(top);
            }

            els.tableArea.appendChild(slot);
        });

        state.knownTableCards = nextKnown;

        if (targets && targets.place) {
            const placeBtn = document.createElement("button");
            placeBtn.type = "button";
            placeBtn.className = "place-target-btn";
            placeBtn.textContent =
                view.player.action === "defend"
                    ? "Перевести"
                    : table.length === 0
                      ? "Атаковать"
                      : "Подкинуть";
            placeBtn.addEventListener("click", () => {
                if (holding) {
                    playHumanMove({ type: "place", card: holding });
                }
            });
            els.tableArea.appendChild(placeBtn);
        }

        if (table.length === 0 && !(targets && targets.place) && !state.introActive) {
            const emptyMsg = document.createElement("p");
            emptyMsg.className = "table-empty-msg";
            emptyMsg.textContent = "Стол чист.";
            els.tableArea.appendChild(emptyMsg);
        }
    }

    function describeTurn(turn, { canPass, tableClear }) {
        switch (turn.kind) {
            case "out":
                return "Вы вышли из игры. Наблюдайте за остальными.";
            case "lead":
                return "Ваш ход. Сыграйте любую карту.";
            case "attack":
                return "Подкиньте карту подходящего достоинства или нажмите «Готово».";
            case "attackDone":
                return "Вы закончили ход. Ждём остальных.";
            case "defend":
                return canPass
                    ? "Отбейте карты, переведите атаку тем же достоинством или заберите карты."
                    : "Отбейте карты или нажмите «Беру».";
            case "taking":
                return "Вы забираете карты. Соперники ещё могут подкинуть.";
            case "defended":
                return tableClear
                    ? "Ожидание атаки."
                    : "Все карты побиты. Ждём решения атакующих.";
            case "wait":
                return turn.attacker && turn.defender
                    ? `${turn.attacker} атакует игрока ${turn.defender}. Вы сможете подкинуть позже.`
                    : "Ожидание следующего раунда.";
            default:
                return "";
        }
    }

    function renderPlayerSection(view, table, turn, hand, playable, places, seenHands) {
        const mustAct =
            !state.introActive &&
            (turn.kind === "lead" || turn.kind === "attack" || turn.kind === "defend");
        const canPass =
            view.player.action === "defend" && hand.some((card) => E.canPlace(view, card));

        // Hints
        if (P.get("hints")) {
            els.hintBar.hidden = false;
            const text = describeTurn(turn, { canPass, tableClear: table.length === 0 });
            els.hintBar.innerHTML = `<span class="hint-pill${mustAct ? " must-act" : ""}">${escapeHtml(text)}</span>`;
        } else {
            els.hintBar.hidden = true;
        }

        // Player info & role badge
        els.playerNameLabel.textContent = view.player.name;
        els.playerRoleBadge.innerHTML = roleBadgeHtml(
            view.player.action,
            view.player.turned,
            places.get(view.player.name),
        );

        // Spectate tip when player is out
        els.spectateTip.hidden = seenHands.length === 0;

        // Sort control active state
        const sortedBy = state.arranged ? null : P.get("sortByRank") ? "rank" : "suit";
        els.sortSuit.classList.toggle("active", sortedBy === "suit");
        els.sortRank.classList.toggle("active", sortedBy === "rank");

        // Fanned player hand
        els.playerHand.innerHTML = "";
        const middle = (hand.length - 1) / 2;
        const step = fanStep(hand.length);

        hand.forEach((card, index) => {
            const offset = index - middle;
            const rot = offset * step;
            const dip = Math.abs(offset) ** 2 * 0.6;
            const isPlayable = playable.has(card);
            const isSelected = state.selected === card;
            const isDimmed = mustAct && !isPlayable;
            const isDragging = state.drag && state.drag.card === card;

            const li = document.createElement("li");
            li.className = "hand-item";
            li.dataset.handCard = card;

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "hand-card-btn";
            if (isPlayable) btn.classList.add("is-playable");
            if (isSelected) btn.classList.add("is-selected");
            if (isDimmed) btn.classList.add("is-dimmed");
            if (isDragging) btn.classList.add("is-dragging");

            btn.style.setProperty("--rot", `${rot.toFixed(2)}deg`);
            btn.style.setProperty("--y", `${dip.toFixed(2)}px`);
            btn.dataset.card = card;
            btn.setAttribute("aria-pressed", String(isSelected));
            btn.setAttribute(
                "aria-label",
                `${isPlayable ? "Сыграть" : "Нельзя сыграть"}: ${E.cardName(card)}`,
            );

            btn.appendChild(cardEl(card, E.suitOf(card) === view.trump.suit));

            // Pointer down initiates drag-or-click
            btn.addEventListener("pointerdown", (e) => onCardPointerDown(e, card, isPlayable));

            li.appendChild(btn);
            els.playerHand.appendChild(li);
        });

        // ActionCard (Done / Take)
        renderActionCard(view, table, turn);
    }

    function renderActionCard(view, table, turn) {
        if (!E.canForfeit(view) || state.game.isFinished()) {
            clearDoneTimer();
            els.actionCol.innerHTML = "";
            return;
        }

        const isDefending = view.player.action === "defend";
        const defenderTaking = view.players.some((p) => p.action === "defend" && p.turned);
        const allCovered = table.length > 0 && table.every((c) => c.coveredBy !== null);
        const waitingOnMe = turn.kind === "attack" && (defenderTaking || allCovered);
        const roundKey = `${JSON.stringify(view.tableTop)}:${defenderTaking}:${isDefending}`;

        // Avoid recreating the button & restarting its CSS animation if key didn't change
        const existingBtn = els.actionCol.querySelector(".action-card");
        if (existingBtn && existingBtn.dataset.key === roundKey) {
            return;
        }

        clearDoneTimer();
        els.actionCol.innerHTML = "";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `action-card${isDefending ? " tone-danger" : ""}`;
        btn.dataset.key = roundKey;

        const label = isDefending ? "Беру" : allCovered ? "Бито" : "Готово";
        const icon = isDefending ? ICONS.hand : ICONS.check;

        btn.innerHTML = `
            ${waitingOnMe ? `<span class="action-timer-fill" style="--timeout:${DONE_TIMEOUT_SECONDS}s"></span>` : ""}
            ${icon}
            <span class="action-card-label">${label}</span>
        `;

        btn.addEventListener("click", () => {
            clearDoneTimer();
            playHumanMove({ type: "forfeit" });
        });

        els.actionCol.appendChild(btn);

        if (waitingOnMe) {
            state.doneTimerKey = roundKey;
            state.doneTimer = setTimeout(() => {
                if (state.doneTimerKey === roundKey && state.game && !state.game.isFinished()) {
                    clearDoneTimer();
                    playHumanMove({ type: "forfeit" });
                }
            }, DONE_TIMEOUT_SECONDS * 1000);
        }
    }

    /* ---------------- Click & Drag-and-Drop ---------------- */
    function handleCardPick(card) {
        if (!state.game) return;
        const view = state.game.getStateForPlayer(state.humanName);

        if (state.selected === card) {
            state.selected = null;
            renderAll([]);
            return;
        }

        const moves = E.movesFor(view, card);
        if (moves.length === 1) {
            playHumanMove(moves[0]);
        } else if (moves.length > 1) {
            state.selected = card;
            renderAll([]);
        }
    }

    function onCardPointerDown(e, card, isPlayable) {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();

        const startX = e.clientX;
        const startY = e.clientY;
        let draggingStarted = false;
        let ghost = null;

        const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;

            if (!draggingStarted) {
                if (Math.hypot(dx, dy) < 6) return;
                draggingStarted = true;
                state.selected = null;
                state.drag = { card, isPlayable };

                // Render drag ghost
                const view = state.game.getStateForPlayer(state.humanName);
                ghost = cardEl(
                    card,
                    E.suitOf(card) === view.trump.suit,
                    isCssRotated() ? "drag-ghost is-rotated" : "drag-ghost",
                );
                els.dragOverlay.innerHTML = "";
                els.dragOverlay.appendChild(ghost);
                renderAll([]);
            }

            if (ghost) {
                ghost.style.left = `${ev.clientX}px`;
                ghost.style.top = `${ev.clientY}px`;
            }

            updateDragHighlights(ev.clientX, ev.clientY);
        };

        const onUp = (ev) => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);

            if (!draggingStarted) {
                if (isPlayable) {
                    handleCardPick(card);
                }
                return;
            }

            const dropResult = resolveDrop(ev.clientX, ev.clientY, card, isPlayable);
            cancelDrag();

            if (dropResult) {
                if (dropResult.kind === "reorder") {
                    state.arranged = dropResult.order;
                    renderAll([]);
                } else if (dropResult.kind === "move") {
                    playHumanMove(dropResult.move);
                }
            } else {
                renderAll([]);
            }
        };

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
    }

    function updateDragHighlights(x, y) {
        els.tableArea.classList.remove("drag-over");
        els.tableArea
            .querySelectorAll(".cover-target-btn.drag-over")
            .forEach((b) => b.classList.remove("drag-over"));

        const hit = document.elementFromPoint(x, y);
        if (!hit) return;

        const coverBtn = hit.closest(".cover-target-btn");
        if (coverBtn) {
            coverBtn.classList.add("drag-over");
            return;
        }
        if (hit.closest("#table-area") && els.tableArea.classList.contains("can-place")) {
            els.tableArea.classList.add("drag-over");
        }
    }

    function resolveDrop(x, y, card, isPlayable) {
        if (!state.game) return null;
        const view = state.game.getStateForPlayer(state.humanName);
        const hit = document.elementFromPoint(x, y);
        if (!hit) return null;

        // 1. Reorder inside hand
        const handItem = hit.closest(".hand-item");
        if (handItem && handItem.dataset.handCard && handItem.dataset.handCard !== card) {
            const currentHand = getCurrentHand(view);
            const fromIdx = currentHand.indexOf(card);
            const toIdx = currentHand.indexOf(handItem.dataset.handCard);
            if (fromIdx !== -1 && toIdx !== -1) {
                const next = [...currentHand];
                next.splice(fromIdx, 1);
                next.splice(toIdx, 0, card);
                return { kind: "reorder", order: next };
            }
        }

        if (!isPlayable) return null;

        // 2. Dropped directly onto a cover target button or attack slot
        const coverBtn = hit.closest(".cover-target-btn");
        if (coverBtn) {
            const pos = Number(coverBtn.dataset.coverPos);
            if (E.canCover(view, card, pos)) {
                return { kind: "move", move: { type: "cover", card, position: pos } };
            }
        }

        const slot = hit.closest(".attack-slot");
        if (slot) {
            const pos = Number(slot.dataset.slot);
            if (E.canCover(view, card, pos)) {
                return { kind: "move", move: { type: "cover", card, position: pos } };
            }
        }

        // 3. Dropped onto the table area
        if (hit.closest("#table-area")) {
            if (E.canPlace(view, card)) {
                return { kind: "move", move: { type: "place", card } };
            }
            // Convenience: if card has exactly 1 valid cover move, dropping anywhere on table executes it
            const covers = E.movesFor(view, card).filter((m) => m.type === "cover");
            if (covers.length === 1) {
                return { kind: "move", move: covers[0] };
            }
        }

        return null;
    }

    function cancelDrag() {
        state.drag = null;
        els.dragOverlay.innerHTML = "";
        els.tableArea.classList.remove("drag-over");
    }

    /* ---------------- Modals ---------------- */
    function showResultsModal(results, winners, durak) {
        const me = state.humanName;
        const lost = durak !== null && durak === me;
        const isTopDraw = durak === null && winners.includes(me) && winners.length > 1;

        if (isTopDraw) {
            els.resultsTitle.textContent = "Ничья!";
            els.resultsDesc.textContent = "Все игроки вышли одновременно — дурака нет!";
        } else if (winners.includes(me)) {
            els.resultsTitle.textContent = "Вы победили!";
            els.resultsDesc.textContent =
                durak === null
                    ? "Оставшиеся игроки вышли одновременно — дурака нет!"
                    : `${durak} остался с картами на руках.`;
        } else if (lost) {
            els.resultsTitle.textContent = "Вы дурак!";
            els.resultsDesc.textContent = "Вы остались с картами на руках.";
        } else {
            els.resultsTitle.textContent =
                winners.length > 1 ? `Ничья: ${winners.join(", ")}` : `Победил ${winners[0]}`;
            els.resultsDesc.textContent =
                durak === null
                    ? "Оставшиеся игроки вышли одновременно — дурака нет!"
                    : `${durak} остался с картами на руках.`;
        }

        els.resultsList.innerHTML = "";
        let lastOut = Symbol("init");
        let displayRank = 0;
        results.forEach(({ name, out }, idx) => {
            if (out === null || out !== lastOut) {
                displayRank = idx + 1;
                lastOut = out;
            }
            const isWinner = winners.includes(name);
            const li = document.createElement("li");
            li.className = `result-row${name === me ? " is-me" : ""}`;
            li.innerHTML = `
                <span class="result-rank">${displayRank}</span>
                <span class="result-name">${escapeHtml(name)}</span>
                ${isWinner && !isTopDraw ? ICONS.crown : ""}
                ${name === durak ? `<span class="durak-tag">Дурак</span>` : ""}
            `;
            els.resultsList.appendChild(li);
        });

        els.resultsModal.hidden = false;
    }

    function openHandsModal() {
        renderHandsModal();
        els.handsModal.hidden = false;
    }

    function renderHandsModal() {
        if (!state.game) return;
        const view = state.game.getStateForPlayer(state.humanName);
        const hands = E.visibleHands(view, state.shownHandFocus || undefined);

        if (hands.length === 0) {
            els.handsModal.hidden = true;
            return;
        }

        els.handsList.innerHTML = "";
        for (const { name, cards } of hands) {
            const li = document.createElement("li");
            li.className = "seen-hand-item";

            const head = document.createElement("div");
            head.className = "seen-hand-head";
            head.innerHTML = `
                <span class="avatar" aria-hidden="true">${ICONS.bot}</span>
                <strong>${escapeHtml(name)}</strong>
                <span class="pile-label">${cards.length} карт</span>
            `;
            li.appendChild(head);

            const cardsRow = document.createElement("div");
            cardsRow.className = "seen-hand-cards";
            for (const c of cards) {
                cardsRow.appendChild(cardEl(c, E.suitOf(c) === view.trump.suit));
            }
            li.appendChild(cardsRow);
            els.handsList.appendChild(li);
        }
    }

    /* ---------------- Global UI Events ---------------- */
    function bindGameEvents() {
        els.btnHints.addEventListener("click", () => {
            P.set("hints", !P.get("hints"));
            renderHeaderControls();
            renderAll([]);
        });

        els.btnMute.addEventListener("click", () => {
            P.set("muted", !P.get("muted"));
            renderHeaderControls();
        });

        els.btnRestart.addEventListener("click", () => {
            if (state.lastConfig) startNewGame(state.lastConfig);
        });

        els.btnMenu.addEventListener("click", openMenuFromGame);
        els.btnHomeLogo.addEventListener("click", openMenuFromGame);

        els.sortSuit.addEventListener("click", () => {
            P.set("sortByRank", false);
            state.arranged = null;
            renderAll([]);
        });

        els.sortRank.addEventListener("click", () => {
            P.set("sortByRank", true);
            state.arranged = null;
            renderAll([]);
        });

        els.btnPlayAgain.addEventListener("click", () => {
            if (state.lastConfig) startNewGame(state.lastConfig);
        });

        els.btnBackSetup.addEventListener("click", returnToMenu);

        els.btnCloseHands.addEventListener("click", () => {
            els.handsModal.hidden = true;
        });

        els.handsModal.addEventListener("click", (e) => {
            if (e.target === els.handsModal) els.handsModal.hidden = true;
        });

        window.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                if (!els.setupScreen.hidden && hasActiveGame()) {
                    resumeGame();
                } else if (!els.handsModal.hidden) {
                    els.handsModal.hidden = true;
                } else if (state.selected) {
                    state.selected = null;
                    renderAll([]);
                }
            }
        });
    }

    /* ---------------- Preload Card Images ---------------- */
    function preloadCards() {
        const allCards = E.generateCardDeck(52);
        for (const code of allCards) {
            const img = new Image();
            img.src = `./assets/cards/${code}.svg`;
        }
    }

    /* ---------------- Bootstrap ---------------- */
    function init() {
        tryLockLandscape(false);
        window.addEventListener("orientationchange", () => tryLockLandscape(false));
        document.addEventListener("fullscreenchange", () => tryLockLandscape(false));
        preloadCards();
        initFloatingCards();
        els.playerNameInput.value = P.get("playerName") || "Игрок";
        syncSetupUI();
        bindSetupEvents();
        bindGameEvents();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
