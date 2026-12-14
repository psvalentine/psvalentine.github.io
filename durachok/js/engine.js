/**
 * Durachok — Offline Durak Game Engine (pure JavaScript)
 * Ported from packages/engine for static browser execution (GitHub Pages / local).
 */
(function (global) {
    "use strict";

    const CardNumerics = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
    const CardSuits = { H: "♡", D: "♢", C: "♣", S: "♤" };
    const TableSize = 6;
    const FirstDiscardTableSize = 5;

    const RANK_NAMES_RU = {
        "2": "2",
        "3": "3",
        "4": "4",
        "5": "5",
        "6": "6",
        "7": "7",
        "8": "8",
        "9": "9",
        "10": "10",
        J: "Валет",
        Q: "Дама",
        K: "Король",
        A: "Туз",
    };

    const SUIT_NAMES_RU = {
        H: "червей",
        D: "бубен",
        C: "треф",
        S: "пик",
    };

    const SUIT_NAMES_NOM_RU = {
        H: "Черви",
        D: "Бубны",
        C: "Трефы",
        S: "Пики",
    };

    const SUIT_SYMBOLS = { H: "♥", D: "♦", C: "♣", S: "♠" };
    const SUIT_ORDER = ["S", "H", "C", "D"];

    const VALID_DECK_SIZES = [24, 36, 52];

    const DEFAULT_SETTINGS = {
        randomisePlayerOrder: false,
        deckSize: 36,
        allowPassing: false,
    };

    function shuffleArray(array) {
        let currentIndex = array.length;
        while (currentIndex !== 0) {
            const randomIndex = Math.floor(Math.random() * currentIndex);
            currentIndex -= 1;
            const tmp = array[currentIndex];
            array[currentIndex] = array[randomIndex];
            array[randomIndex] = tmp;
        }
        return array;
    }

    function getRandomKey(map) {
        const keys = Array.from(map.keys());
        return keys[Math.floor(Math.random() * keys.length)];
    }

    function cardFromString(card) {
        const suit = card.slice(-1);
        const rawNumeric = card.slice(0, -1);

        if (!Object.prototype.hasOwnProperty.call(CardSuits, suit)) {
            throw new Error(`Invalid card suit: ${card}`);
        }
        const idx = CardNumerics.indexOf(rawNumeric);
        if (idx === -1) {
            throw new Error(`Invalid card numeric: ${card}`);
        }

        return {
            value: idx + 2,
            suit,
            card,
        };
    }

    function generateCardDeck(deckSize = 36) {
        const startIdx = deckSize === 24 ? 7 : deckSize === 52 ? 0 : 4;
        const numerics = CardNumerics.slice(startIdx);
        const suits = Object.keys(CardSuits);
        const deck = [];
        for (const label of numerics) {
            for (const suit of suits) {
                deck.push(`${label}${suit}`);
            }
        }
        return deck;
    }

    function suitOf(card) {
        return card.slice(-1);
    }

    function rankOf(card) {
        return card.slice(0, -1);
    }

    function cardName(card) {
        const rank = rankOf(card);
        const suit = suitOf(card);
        return `${RANK_NAMES_RU[rank] || rank} ${SUIT_NAMES_RU[suit] || suit}`;
    }

    function cardShortName(card) {
        const rank = rankOf(card);
        const suit = suitOf(card);
        return `${RANK_NAMES_RU[rank] || rank} ${SUIT_SYMBOLS[suit] || suit}`;
    }

    function suitName(suit) {
        return SUIT_NAMES_NOM_RU[suit] || suit;
    }

    function suitSymbol(suit) {
        return SUIT_SYMBOLS[suit] || suit;
    }

    function isRedSuit(suit) {
        return suit === "H" || suit === "D";
    }

    function sortHand(cards, trumpSuit, by = "suit") {
        const order = (card) => {
            const { suit, value } = cardFromString(card);
            const suitIndex = suit === trumpSuit ? SUIT_ORDER.length : SUIT_ORDER.indexOf(suit);
            if (by === "suit") {
                return suitIndex * 100 + value;
            }
            return (suit === trumpSuit ? 1000 : 0) + value * 10 + suitIndex;
        };
        return [...cards].sort((a, b) => order(a) - order(b));
    }

    function groupOf(card, trumpSuit, by) {
        const { suit, value } = cardFromString(card);
        if (by === "suit" || suit === trumpSuit) {
            return suit;
        }
        return String(value);
    }

    function arrangeHand(cards, trumpSuit, by, arranged) {
        const sorted = sortHand(cards, trumpSuit, by);
        if (!arranged) {
            return sorted;
        }

        const held = new Set(sorted);
        const hand = arranged.filter((card) => held.has(card));
        const kept = new Set(hand);
        const together = (a, b) => groupOf(a, trumpSuit, by) === groupOf(b, trumpSuit, by);

        const placeOf = (card, index) => {
            const before = sorted[index - 1];
            if (before !== undefined && together(before, card)) {
                return hand.indexOf(before) + 1;
            }
            const after = sorted.slice(index + 1).find((other) => kept.has(other));
            if (after !== undefined && together(after, card)) {
                return hand.indexOf(after);
            }
            return hand.length;
        };

        for (let i = 0; i < sorted.length; i++) {
            const card = sorted[i];
            if (!kept.has(card)) {
                hand.splice(placeOf(card, i), 0, card);
            }
        }
        return hand;
    }

    /* ---------------- Rules ---------------- */

    function beats(cover, attack, trumpSuit) {
        const covering = cardFromString(cover);
        const attacking = cardFromString(attack);
        if (covering.suit === attacking.suit) {
            return covering.value > attacking.value;
        }
        return covering.suit === trumpSuit;
    }

    function uncoveredCount(table) {
        let count = 0;
        for (const [, cover] of table) {
            if (cover === null) count++;
        }
        return count;
    }

    function rankOnTable(table, card) {
        const { value } = cardFromString(card);
        return table.some(
            ([attack, cover]) =>
                cardFromString(attack).value === value ||
                (cover !== null && cardFromString(cover).value === value),
        );
    }

    function roomForAttack(table, defenderHandSize, maxTableSize = TableSize) {
        return table.length < maxTableSize && uncoveredCount(table) + 1 <= defenderHandSize;
    }

    function passesAttack(table, card) {
        const { value } = cardFromString(card);
        return (
            table.length > 0 &&
            table.every(([attack, cover]) => cover === null && cardFromString(attack).value === value)
        );
    }

    function isSameMove(a, b) {
        if (!a || !b || a.type !== b.type) return false;
        if (a.type === "forfeit") return true;
        if (a.type === "place") return a.card === b.card;
        if (a.type === "cover") return a.card === b.card && a.position === b.position;
        return false;
    }

    /* ---------------- History ---------------- */

    class History {
        constructor(nodes = []) {
            this.nodes = [...nodes];
        }
        addEntry(action) {
            this.nodes.push(action);
        }
        serialize() {
            return { nodes: [...this.nodes] };
        }
    }

    /* ---------------- Game ---------------- */

    function trumpOf(card) {
        const { suit } = cardFromString(card);
        return { card, suit };
    }

    class Game {
        constructor(players, settings = {}) {
            this.settings = { ...DEFAULT_SETTINGS, ...settings };
            this.tableTop = new Map();
            this.players = new Map();
            this.status = "waiting";
            this.hasDiscarded = false;

            if (!VALID_DECK_SIZES.includes(this.settings.deckSize)) {
                this.settings.deckSize = 36;
            }
            if (!Array.isArray(players) || players.length < 2) {
                throw new Error("Нужно минимум 2 игрока.");
            }
            if (players.length > 4) {
                throw new Error("Максимум игроков в партии: 4 (игрок и до 3 ботов).");
            }
            if (new Set(players).size !== players.length) {
                throw new Error("Имена игроков должны быть уникальными.");
            }

            const playerList = [...players];
            this.deck = this.resetDeckFor(playerList);

            // Pick trump first so we can optionally pick first attacker by lowest trump,
            // or random if nobody holds a trump.
            if (this.deck.length > 0) {
                this.trump = trumpOf(this.deck[0]);
                this.deck.push(this.deck.shift());
            } else {
                const lastPlayer = Array.from(this.players.values()).at(-1);
                this.trump = trumpOf(lastPlayer.deck.at(-1));
            }

            // Classic Durak rule: player with the lowest trump attacks first; fallback random.
            const lowestTrump = this.findLowestTrumpHolder();
            const chosenDefender = lowestTrump
                ? this.getPlayerNameByOffset(lowestTrump.player, 1)
                : getRandomKey(this.players);
            this.setDefendingPlayer(chosenDefender);

            this.opening = {
                starter: this.getAttackingPlayerName(),
                lowestTrumpCard: lowestTrump ? lowestTrump.card : null,
            };

            this.history = new History([]);
            this.history.addEntry({
                type: "start",
                actors: {
                    defender: this.getDefendingPlayerName(),
                    attacker: this.getAttackingPlayerName(),
                },
            });
        }

        findLowestTrumpHolder() {
            let bestPlayer = null;
            let bestCard = null;
            let bestVal = Infinity;
            for (const [name, player] of this.players.entries()) {
                for (const card of player.deck) {
                    const parsed = cardFromString(card);
                    if (parsed.suit === this.trump.suit && parsed.value < bestVal) {
                        bestVal = parsed.value;
                        bestPlayer = name;
                        bestCard = card;
                    }
                }
            }
            return bestPlayer ? { player: bestPlayer, card: bestCard } : null;
        }

        resetDeckFor(players) {
            const deck = generateCardDeck(this.settings.deckSize);
            shuffleArray(deck);
            this.players.clear();

            if (this.settings.randomisePlayerOrder) {
                shuffleArray(players);
            }

            for (const name of players) {
                this.players.set(name, {
                    out: null,
                    name,
                    deck: [],
                    turned: false,
                    beganRound: false,
                    action: "none",
                });
            }

            for (let i = 0; i < TableSize; i++) {
                this.players.forEach((player) => {
                    player.deck.push(deck.shift());
                });
            }

            return deck;
        }

        getMaxTableSize() {
            return this.hasDiscarded ? TableSize : FirstDiscardTableSize;
        }

        finaliseRound() {
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }
            if (this.tableTop.size === 0) {
                throw new Error("Нельзя завершить раунд без карт на столе.");
            }

            const roundStarter = this.getRoundStarter();
            const defender = this.getDefendingPlayerName();
            const forfeitRound = Array.from(this.tableTop.values()).some((card) => card === null);

            if (forfeitRound) {
                this.transferTableTop(defender);
            } else {
                this.voidTableTop();
                this.hasDiscarded = true;
            }

            this.replenishHands(roundStarter, defender);
            if (this.declareOutAndFinish()) {
                return;
            }

            const nextPlayers = this.getPlayerOrderFrom(defender).filter(
                (name) => !this.getPlayer(name).out,
            );
            const nextDefender = forfeitRound ? (nextPlayers[1] ?? defender) : nextPlayers[0];
            this.startRound(nextDefender);
        }

        replenishHands(roundStarter, defender) {
            if (this.deck.length === 0) return;

            const activeCount = this.getActivePlayers().length;
            const starterOut = Boolean(this.getPlayer(roundStarter).out);
            const rawOrder = starterOut
                ? this.getPlayerOrderFrom(roundStarter).filter((n) => !this.getPlayer(n).out)
                : Array.from({ length: activeCount }, (_, offset) =>
                      this.getPlayerNameByOffset(roundStarter, offset),
                  );

            // Classic Durak rule: attacker draws first, other attackers next, defender draws last
            const order = [
                ...rawOrder.filter((n) => n !== defender),
                ...rawOrder.filter((n) => n === defender),
            ];

            for (const name of order) {
                if (this.deck.length === 0) break;
                const player = this.getPlayer(name);
                if (player.deck.length < 6) {
                    player.deck = [...player.deck, ...this.deck.splice(0, 6 - player.deck.length)];
                }
            }
        }

        declareOutAndFinish() {
            if (this.deck.length === 0) {
                const now = Date.now();
                this.getActivePlayers().forEach(([name, player]) => {
                    if (player.deck.length === 0) {
                        player.out = now;
                        this.history.addEntry({ type: "exit", player: name });
                    }
                });
            }

            if (this.getActivePlayers().length > 1) {
                return false;
            }

            this.history.addEntry({ type: "victory" });
            this.status = "finished";
            return true;
        }

        startRound(defender) {
            this.setDefendingPlayer(defender);
            this.history.addEntry({
                type: "new_round",
                actors: {
                    defender: this.getDefendingPlayerName(),
                    attacker: this.getAttackingPlayerName(),
                },
            });
        }

        addCardToTableTop(name, card) {
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }
            const maxTableSize = this.getMaxTableSize();
            if (this.tableTop.size >= maxTableSize) {
                throw new Error("На столе уже максимум карт.");
            }

            const player = this.getPlayer(name);
            if (!player.deck.includes(card)) {
                throw new Error("У игрока нет этой карты.");
            }

            const table = this.getTable();
            if (table.length > 0 && !rankOnTable(table, card)) {
                throw new Error("Ранг карты отсутствует на столе.");
            }

            const passing = player.action === "defend";
            if (passing) {
                if (!this.settings.allowPassing) {
                    throw new Error("Переводной режим отключён.");
                }
                if (player.turned) {
                    throw new Error("Защищающийся уже берёт карты.");
                }
                if (!passesAttack(table, card)) {
                    throw new Error("Нельзя перевести этой картой.");
                }

                const nextPlayer = this.getPlayer(this.getPlayerNameByOffset(name, 1));
                if (!roomForAttack(table, nextPlayer.deck.length, maxTableSize)) {
                    throw new Error("У следующего игрока недостаточно карт.");
                }

                const first = this.getPlayerOrderFrom(name).find((p) => !this.getPlayer(p).out);
                if (!first) {
                    throw new Error("Нет доступного игрока для перевода.");
                }
                this.setDefendingPlayer(first);
            } else {
                const defender = this.getPlayer(this.getDefendingPlayerName());
                if (!roomForAttack(table, defender.deck.length, maxTableSize)) {
                    throw new Error("У защищающегося недостаточно карт.");
                }
            }

            this.transferCardOntoTable(name, card);

            if (!passing) {
                this.askAttackersAgain();
            }

            // If this player just played their last card, they cannot add any more cards in this round.
            // Do NOT end the game immediately here — let the defender finish defending (allowing a draw!).
            if (player.deck.length === 0) {
                this.finalisePlayerTurn(name);
            }

            if (!this.isFinished() && this.shouldAutoSkipWhenDefenderForfeits()) {
                this.finaliseRound();
            }
        }

        coverCardOnTableTop(card, pos) {
            const defendingName = this.getDefendingPlayerName();
            const defendingPlayer = this.getPlayer(defendingName);

            if (defendingPlayer.turned) {
                throw new Error("Защищающийся берёт карты и не может отбиваться.");
            }
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }
            if (!defendingPlayer.deck.includes(card)) {
                throw new Error("Карта отсутствует на руке защищающегося.");
            }

            const attack = this.getCardOnTableTopAt(pos);
            if (!attack) {
                throw new Error("На этой позиции нет карты.");
            }
            if (this.tableTop.get(attack) !== null) {
                throw new Error("Эта карта уже побита.");
            }
            if (!beats(card, attack, this.trump.suit)) {
                throw new Error("Эта карта не бьёт карту на столе.");
            }

            const oldTableNumerics = this.getTableTopNumerics();
            this.tableTop.set(attack, card);
            defendingPlayer.deck = defendingPlayer.deck.filter((c) => c !== card);
            const newTableNumerics = this.getTableTopNumerics();

            this.history.addEntry({
                type: "cover",
                card,
                player: defendingName,
                on: pos,
            });

            const allCovered = this.tableTop.size === this.getCoveredCount();
            const noAttackersWithCards = this.getAttackingPlayers().every(
                ([, p]) => p.deck.length === 0,
            );

            if (
                this.getCoveredCount() >= this.getMaxTableSize() ||
                defendingPlayer.deck.length === 0 ||
                (allCovered && noAttackersWithCards) ||
                (allCovered &&
                    this.getAttackingPlayers().every(([, p]) => p.turned) &&
                    oldTableNumerics.size === newTableNumerics.size) ||
                (this.tableTop.size === 4 &&
                    this.getCoveredCount() === 4 &&
                    newTableNumerics.size === 2)
            ) {
                this.finaliseRound();
            } else {
                this.askAttackersAgain();
            }
        }

        askAttackersAgain() {
            if (this.tableTop.size >= this.getMaxTableSize()) return;
            this.getAttackingPlayers().forEach(([, player]) => {
                if (player.deck.length > 0) {
                    player.turned = false;
                }
            });
        }

        setDefendingPlayer(name) {
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }

            this.status = "playing";
            this.players.forEach((player) => {
                player.action = "none";
                player.beganRound = false;
                player.turned = player.out === null && player.deck.length === 0;
            });

            const attackingPlayer = this.getPlayer(this.getPlayerNameByOffset(name, -1));
            attackingPlayer.action = "attack";
            attackingPlayer.beganRound = true;

            const defendingPlayer = this.getPlayer(name);
            defendingPlayer.action = "defend";
            defendingPlayer.turned = false;
        }

        finalisePlayerTurn(name) {
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }
            if (this.tableTop.size === 0) {
                throw new Error("Нельзя завершить ход при пустом столе.");
            }

            const player = this.getPlayer(name);
            const hasTurned = player.turned;
            player.turned = true;

            if (!hasTurned && player.action !== "none") {
                this.history.addEntry({ type: "forfeit", player: name });
            }

            const defendingPlayerName = this.getDefendingPlayerName();
            const attackingPlayer = this.getPlayerNameByOffset(defendingPlayerName, -1);

            if (attackingPlayer === name || defendingPlayerName === name) {
                this.getActivePlayers().forEach(([activeName, active]) => {
                    if (activeName !== defendingPlayerName) {
                        active.action = "attack";
                        if (active.deck.length === 0) {
                            active.turned = true;
                        }
                    }
                });
            }

            if (defendingPlayerName === name && !hasTurned) {
                this.askAttackersAgain();
            }

            if (
                this.getActivePlayers().every(
                    ([activeName, active]) =>
                        active.turned ||
                        (activeName !== defendingPlayerName && active.deck.length === 0),
                )
            ) {
                return this.finaliseRound();
            }

            let canFinalise = true;
            this.getActivePlayers().forEach(([activeName, active]) => {
                if (!active.turned && active.deck.length > 0 && activeName !== defendingPlayerName) {
                    canFinalise = false;
                }
            });

            if (
                this.shouldAutoSkipWhenDefenderForfeits() ||
                (canFinalise && this.getCoveredCount() === this.tableTop.size)
            ) {
                this.finaliseRound();
            }
        }

        shouldAutoSkipWhenDefenderForfeits() {
            const defender = this.getPlayer(this.getDefendingPlayerName());
            const uncovered = this.tableTop.size - this.getCoveredCount();
            const tableTopNumerics = this.getTableTopNumerics();

            if (defender.turned) {
                const noAttackersWithCards = this.getAttackingPlayers().every(
                    ([, p]) => p.deck.length === 0,
                );
                if (
                    noAttackersWithCards ||
                    this.tableTop.size >= this.getMaxTableSize() ||
                    uncovered === defender.deck.length ||
                    (this.tableTop.size === 4 && uncovered === 4 && tableTopNumerics.size === 1)
                ) {
                    return true;
                }
            }
            return false;
        }

        makeMove(name, move) {
            if (this.isFinished()) {
                throw new Error("Игра уже завершена.");
            }
            const player = this.getPlayer(name);
            if (player.action === "none") {
                throw new Error("Сейчас не ваш ход.");
            }

            const beforeLen = this.history.nodes.length;

            switch (move.type) {
                case "place":
                    this.addCardToTableTop(name, move.card);
                    break;
                case "cover":
                    if (player.action === "attack") {
                        throw new Error("Нельзя крыть карту во время атаки.");
                    }
                    this.coverCardOnTableTop(move.card, move.position);
                    break;
                case "forfeit":
                    this.finalisePlayerTurn(name);
                    break;
                default:
                    throw new Error("Неизвестный тип хода.");
            }

            return this.history.nodes.slice(beforeLen);
        }

        getResults() {
            return Array.from(this.players.values())
                .filter(({ removed }) => !removed)
                .map(({ name, out }) => ({ name, out }))
                .sort(
                    (a, b) =>
                        (a.out ?? Number.MAX_SAFE_INTEGER) - (b.out ?? Number.MAX_SAFE_INTEGER),
                );
        }

        getDefendingPlayerName() {
            for (const [name, p] of this.players.entries()) {
                if (p.action === "defend") return name;
            }
            throw new Error("Invalid game state: no defender.");
        }

        getAttackingPlayerName() {
            for (const [name, p] of this.players.entries()) {
                if (p.beganRound) return name;
            }
            throw new Error("Invalid game state: no attacker.");
        }

        getPlayerNameByOffset(name, offset) {
            const playerNames = this.getActivePlayers().map(([n]) => n);
            const playerIndex = playerNames.indexOf(name);
            if (playerIndex < 0) {
                throw new Error(`Player not active: ${name}`);
            }
            let index = (offset + playerIndex) % playerNames.length;
            if (index < 0) index += playerNames.length;
            return playerNames[index];
        }

        getActivePlayers() {
            return Array.from(this.players.entries()).filter(([, p]) => !p.out);
        }

        getAttackingPlayers() {
            return this.getActivePlayers().filter(([, p]) => p.action !== "defend");
        }

        getRoundStarter() {
            return this.getAttackingPlayerName();
        }

        getTableTopDeck() {
            const out = [];
            for (const [a, c] of this.tableTop.entries()) {
                out.push(a);
                if (c !== null) out.push(c);
            }
            return out;
        }

        getTable() {
            return Array.from(this.tableTop.entries());
        }

        getTableTopNumerics() {
            return new Set(this.getTableTopDeck().map((c) => cardFromString(c).value));
        }

        getCoveredCount() {
            let count = 0;
            for (const v of this.tableTop.values()) {
                if (v !== null) count++;
            }
            return count;
        }

        getCardOnTableTopAt(pos) {
            if (pos < 0 || pos > 5) {
                throw new Error(`Invalid table position: ${pos}`);
            }
            return Array.from(this.tableTop.keys())[pos];
        }

        transferCardOntoTable(name, card) {
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }
            const defender = this.getPlayer(this.getDefendingPlayerName());
            if (
                this.tableTop.size >= this.getMaxTableSize() ||
                this.tableTop.size - this.getCoveredCount() + 1 > defender.deck.length
            ) {
                throw new Error("У защищающегося недостаточно карт.");
            }

            const player = this.getPlayer(name);
            const idx = player.deck.indexOf(card);
            if (idx === -1) {
                throw new Error("Карта отсутствует у игрока.");
            }

            this.tableTop.set(card, null);
            player.deck.splice(idx, 1);
            this.history.addEntry({ type: "place", card, player: name });
        }

        transferTableTop(to) {
            if (this.status === "finished") {
                throw new Error("Игра уже завершена.");
            }
            const player = this.getPlayer(to);
            const cards = this.getTableTopDeck();
            player.deck.push(...cards);
            this.history.addEntry({ type: "pickup", cards, player: to });
            this.voidTableTop();
        }

        voidTableTop() {
            this.tableTop.clear();
        }

        getPlayerOrderFrom(name) {
            const players = Array.from(this.players.keys());
            const idx = players.indexOf(name);
            return [...players.slice(idx + 1), ...players.slice(0, idx)];
        }

        getDeckSizeForPlayers() {
            return this.deck.length;
        }

        getDiscardSizeForPlayers() {
            let hands = 0;
            this.players.forEach((p) => {
                hands += p.deck.length;
            });
            const inPlay = this.deck.length + hands + this.getTableTopDeck().length;
            const total = generateCardDeck(this.settings.deckSize).length;
            return total - inPlay;
        }

        getStateForPlayer(playerName) {
            const player = this.getPlayer(playerName);
            const playerOrder = this.getPlayerOrderFrom(playerName);

            return {
                player: { ...player, deck: [...player.deck] },
                trump: { ...this.trump },
                opening: { ...this.opening },
                deckSize: this.getDeckSizeForPlayers(),
                totalDeckSize: this.settings.deckSize,
                discardSize: this.getDiscardSizeForPlayers(),
                maxTableSize: this.getMaxTableSize(),
                tableTop: Object.fromEntries(this.tableTop),
                allowPassing: this.settings.allowPassing,
                players: playerOrder.map((name) => {
                    const other = this.players.get(name);
                    return {
                        ...other,
                        name,
                        deck: player.out
                            ? { type: "visible", cards: [...other.deck] }
                            : {
                                  type: "hidden",
                                  size: other.deck.length,
                              },
                    };
                }),
            };
        }

        isFinished() {
            return this.status === "finished";
        }

        getPlayer(name) {
            const player = this.players.get(name);
            if (!player) {
                throw new Error(`Player not found: ${name}`);
            }
            return player;
        }
    }

    /* ---------------- Player View Helpers ---------------- */

    function tableCards(state) {
        return Object.entries(state.tableTop).map(([card, coveredBy]) => ({ card, coveredBy }));
    }

    function tableOf(state) {
        return Object.entries(state.tableTop);
    }

    function handSize(player) {
        return player.deck.type === "visible" ? player.deck.cards.length : player.deck.size;
    }

    function visibleHands(state, first) {
        const hands = [];
        for (const { name, out, deck } of state.players) {
            if (out === null && deck.type === "visible") {
                hands.push({ name, cards: sortHand(deck.cards, state.trump.suit) });
            }
        }
        return hands.sort((a, b) => Number(b.name === first) - Number(a.name === first));
    }

    function defenderHandSize(state) {
        if (state.player.action === "defend") {
            return state.player.deck.length;
        }
        const defender = state.players.find(({ action }) => action === "defend");
        return defender ? handSize(defender) : 0;
    }

    function attackFits(table, defenderCards, maxTableSize = TableSize) {
        return defenderCards === null
            ? table.length < maxTableSize
            : roomForAttack(table, defenderCards, maxTableSize);
    }

    function canPlace(state, card) {
        const { player } = state;
        if (player.out !== null || !player.deck.includes(card)) {
            return false;
        }
        const table = tableOf(state);
        const maxTableSize = state.maxTableSize ?? TableSize;
        switch (player.action) {
            case "attack":
                return (
                    (table.length === 0 || rankOnTable(table, card)) &&
                    attackFits(table, defenderHandSize(state), maxTableSize)
                );
            case "defend": {
                if (state.allowPassing === false || player.turned) {
                    return false;
                }
                const next = state.players.find(({ out }) => out === null);
                return (
                    passesAttack(table, card) &&
                    next !== undefined &&
                    attackFits(table, handSize(next), maxTableSize)
                );
            }
            default:
                return false;
        }
    }

    function canCover(state, card, position) {
        const { player } = state;
        if (player.action !== "defend" || player.turned || !player.deck.includes(card)) {
            return false;
        }
        const target = tableCards(state)[position];
        return (
            target !== undefined &&
            target.coveredBy === null &&
            beats(card, target.card, state.trump.suit)
        );
    }

    function movesFor(state, card) {
        const cards = tableCards(state);
        const covers = [];
        for (let pos = 0; pos < cards.length; pos++) {
            if (canCover(state, card, pos)) {
                covers.push({ type: "cover", card, position: pos });
            }
        }
        return canPlace(state, card) ? [{ type: "place", card }, ...covers] : covers;
    }

    function canForfeit(state) {
        const { player } = state;
        const table = tableOf(state);
        if (player.out !== null || player.turned || table.length === 0) {
            return false;
        }
        return (
            player.action === "attack" ||
            (player.action === "defend" && uncoveredCount(table) > 0)
        );
    }

    function movesOf(state) {
        const moves = [];
        for (const card of state.player.deck) {
            moves.push(...movesFor(state, card));
        }
        if (canForfeit(state)) {
            moves.push({ type: "forfeit" });
        }
        return moves;
    }

    function turnOf(state) {
        const { player } = state;
        const table = tableOf(state);
        if (player.out !== null) {
            return { kind: "out" };
        }
        switch (player.action) {
            case "attack":
                if (player.turned) return { kind: "attackDone" };
                return table.length === 0 ? { kind: "lead" } : { kind: "attack" };
            case "defend":
                if (player.turned) return { kind: "taking" };
                return uncoveredCount(table) > 0 ? { kind: "defend" } : { kind: "defended" };
            default: {
                const everyone = [player, ...state.players];
                return {
                    kind: "wait",
                    attacker: everyone.find(({ beganRound }) => beganRound)?.name ?? null,
                    defender: everyone.find(({ action }) => action === "defend")?.name ?? null,
                };
            }
        }
    }

    function placesOf(players) {
        const finished = players
            .filter(({ out, removed }) => out !== null && !removed)
            .sort((a, b) => (a.out ?? 0) - (b.out ?? 0));
        return new Map(finished.map(({ name }, index) => [name, index + 1]));
    }

    function gameResult(players) {
        const all = Array.from(players).filter(({ removed }) => !removed);
        const outs = all.filter(({ out }) => out !== null).map(({ out }) => out);
        const first = outs.length ? Math.min(...outs) : null;
        return {
            winners: all.filter(({ out }) => out === first).map(({ name }) => name),
            durak: all.find(({ out }) => out === null)?.name ?? null,
        };
    }

    function roundsOf(history) {
        return Array.from(history).filter(
            ({ type }) => type === "start" || type === "new_round",
        ).length;
    }

    global.DurachokEngine = {
        CardNumerics,
        CardSuits,
        TableSize,
        DEFAULT_SETTINGS,
        cardFromString,
        generateCardDeck,
        suitOf,
        rankOf,
        cardName,
        cardShortName,
        suitName,
        suitSymbol,
        isRedSuit,
        sortHand,
        arrangeHand,
        beats,
        uncoveredCount,
        rankOnTable,
        roomForAttack,
        passesAttack,
        isSameMove,
        History,
        Game,
        tableCards,
        handSize,
        visibleHands,
        canPlace,
        canCover,
        movesFor,
        canForfeit,
        movesOf,
        turnOf,
        placesOf,
        gameResult,
        roundsOf,
    };
})(window);
