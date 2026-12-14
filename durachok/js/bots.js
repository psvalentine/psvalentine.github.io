/**
 * Durachok — Bot AI Strategies & Local Bot Controller (pure JavaScript)
 *
 * Three honest difficulty levels calibrated for 24, 36, and 52 card decks
 * (bots only use their own hand, table, trump, public counts, and move history):
 * - EasyStrategy   ("Новичок") : human-like beginner — usually defends if able,
 *                                makes suboptimal card choices, rarely piles on.
 * - NormalStrategy ("Обычный") : solid careful player with deck-aware thresholds
 *                                and endgame trump conservation.
 * - HardStrategy   ("Сильный") : tracks discarded cards and cards picked up by
 *                                opponents, avoids opening new ranks on defense,
 *                                detects boss trumps, pressures low-hand defenders,
 *                                and adapts to 2–4 player dynamics.
 */
(function (global) {
    "use strict";

    const E = global.DurachokEngine;

    const BOT_NAMES = ["Кузя", "Федя", "Сергей", "Валик", "Таня", "Надя", "Боня"];

    /* ---------------- Deck-Aware Calibration ---------------- */
    function getDeckProfile(totalDeckSize) {
        if (totalDeckSize === 24) {
            return {
                minRank: 9,
                earlyAttackMax: 10, // 9, 10
                midAttackMax: 12, // up to Q
                earlyTrumpMax: 11, // 9, 10, J
                lateTrumpMax: 13, // up to K
                passTrumpMax: 10, // 9, 10
                lateDeckCards: 2,
                highTrumpMin: 13, // K, A
            };
        }
        if (totalDeckSize === 52) {
            return {
                minRank: 2,
                earlyAttackMax: 8, // 2..8
                midAttackMax: 11, // up to J
                earlyTrumpMax: 9, // 2..9
                lateTrumpMax: 12, // up to Q
                passTrumpMax: 7, // 2..7
                lateDeckCards: 6,
                highTrumpMin: 12, // Q, K, A
            };
        }
        // Default: 36 cards (6..A)
        return {
            minRank: 6,
            earlyAttackMax: 10, // 6..10
            midAttackMax: 12, // up to Q
            earlyTrumpMax: 11, // 6..J
            lateTrumpMax: 13, // up to K
            passTrumpMax: 9, // 6..9
            lateDeckCards: 4,
            highTrumpMin: 12, // Q, K, A
        };
    }

    /* ---------------- Observation & Helpers ---------------- */
    function observe(view, history) {
        const deck = {
            size: view.deckSize,
            discarded: view.discardSize,
            total: view.totalDeckSize || 36,
        };
        const moves = E.turnOf(view).kind === "attackDone" ? [] : E.movesOf(view);

        return {
            view,
            table: E.tableCards(view),
            deck,
            moves,
            history,
        };
    }

    function isTrump(card, trumpSuit) {
        return E.cardFromString(card).suit === trumpSuit;
    }

    function cardVal(card) {
        return E.cardFromString(card).value;
    }

    function cost(card, trumpSuit) {
        const val = cardVal(card);
        return isTrump(card, trumpSuit) ? 100 + val : val;
    }

    function cheapest(places, trumpSuit) {
        return [...places].sort((a, b) => cost(a.card, trumpSuit) - cost(b.card, trumpSuit))[0];
    }

    function findCoverMove(moves, step) {
        return moves.find((m) =>
            E.isSameMove(m, { type: "cover", card: step.card, position: step.position }),
        );
    }

    function tableRanksSet(table) {
        const ranks = new Set();
        for (const { card, coveredBy } of table) {
            ranks.add(cardVal(card));
            if (coveredBy) ranks.add(cardVal(coveredBy));
        }
        return ranks;
    }

    /**
     * Standard greedy optimal cover plan: beats hardest attacks first with cheapest valid cards.
     */
    function buildCoverPlan(hand, table, trumpSuit) {
        const attacks = table
            .map(({ card, coveredBy }, position) => ({ card, coveredBy, position }))
            .filter(({ coveredBy }) => coveredBy === null)
            .sort((a, b) => cost(b.card, trumpSuit) - cost(a.card, trumpSuit));

        const held = [...hand].sort((a, b) => cost(a, trumpSuit) - cost(b, trumpSuit));
        const plan = [];

        for (const attack of attacks) {
            const card = held.find((candidate) => E.beats(candidate, attack.card, trumpSuit));
            if (!card) return null;
            held.splice(held.indexOf(card), 1);
            plan.push({ type: "cover", card, position: attack.position });
        }
        return plan;
    }

    /**
     * Honest history analyzer: reconstructs discarded cards and known picked-up cards per player.
     */
    function analyzeHistory(history, trumpSuit, totalDeckSize, myHand) {
        const discarded = new Set();
        const knownHands = new Map(); // playerName -> Set<card>
        let currentRoundCards = [];

        for (const entry of history) {
            switch (entry.type) {
                case "place":
                case "cover": {
                    currentRoundCards.push(entry.card);
                    const known = knownHands.get(entry.player);
                    if (known) known.delete(entry.card);
                    break;
                }
                case "pickup": {
                    let known = knownHands.get(entry.player);
                    if (!known) {
                        known = new Set();
                        knownHands.set(entry.player, known);
                    }
                    for (const c of entry.cards) {
                        known.add(c);
                    }
                    currentRoundCards = [];
                    break;
                }
                case "new_round": {
                    for (const c of currentRoundCards) {
                        discarded.add(c);
                    }
                    currentRoundCards = [];
                    break;
                }
            }
        }

        const mySet = new Set(myHand);
        const allCards = E.generateCardDeck(totalDeckSize);
        const remainingTrumps = allCards.filter(
            (c) => isTrump(c, trumpSuit) && !discarded.has(c) && !mySet.has(c),
        );
        const highestOpponentTrumpVal = remainingTrumps.reduce(
            (max, c) => Math.max(max, cardVal(c)),
            0,
        );

        return {
            discarded,
            knownHands,
            highestOpponentTrumpVal,
            allCards,
        };
    }

    /**
     * In a 1v1 endgame (deck empty, 1 active opponent), every card not in discard,
     * not on the table, and not in our hand is honestly known to be in the opponent's hand.
     */
    function deduceSoleOpponentHand(memory, myHand, table) {
        const seen = new Set(memory.discarded);
        for (const c of myHand) seen.add(c);
        for (const { card, coveredBy } of table) {
            seen.add(card);
            if (coveredBy) seen.add(coveredBy);
        }
        return memory.allCards.filter((c) => !seen.has(c));
    }

    function isBossTrump(card, trumpSuit, highestOpponentTrumpVal) {
        return isTrump(card, trumpSuit) && cardVal(card) > highestOpponentTrumpVal;
    }

    /**
     * Avoid throwing a high trump in endgame if the bot still has other cards left to defend with,
     * unless it is the bot's final card to go out.
     */
    function shouldHoldHighTrump(card, hand, trumpSuit, profile, highestOpponentTrumpVal = 0) {
        if (!isTrump(card, trumpSuit)) return false;
        if (hand.length <= 1) return false; // Final card -> go out!
        const nonTrumps = hand.filter((c) => !isTrump(c, trumpSuit));
        if (nonTrumps.length === 0) return false; // Only trumps left -> must play them
        return (
            cardVal(card) >= profile.highTrumpMin ||
            isBossTrump(card, trumpSuit, highestOpponentTrumpVal)
        );
    }

    /* ---------------- 1. EasyStrategy ("Новичок") ---------------- */
    class EasyStrategy {
        decide({ view, table, deck, moves }) {
            const trump = view.trump.suit;
            const profile = getDeckProfile(deck.total);
            const deckEmpty = deck.size === 0;
            const places = moves.filter((m) => m.type === "place");
            const forfeit = moves.find((m) => m.type === "forfeit");

            switch (E.turnOf(view).kind) {
                case "lead":
                    return this.chooseLead(places, trump) || moves[0];
                case "attack":
                    return this.chooseAttack(places, forfeit, trump, profile, deckEmpty) || moves[0];
                case "defend":
                    return this.chooseDefend(view.player.deck, table, moves, trump, deckEmpty);
                default:
                    return moves[0];
            }
        }

        chooseLead(places, trump) {
            if (places.length === 0) return null;
            const nonTrumps = places.filter((m) => !isTrump(m.card, trump));
            const pool = nonTrumps.length > 0 && Math.random() < 0.85 ? nonTrumps : places;
            // Pick from the lower half of pool so beginner doesn't always open with Aces
            const sorted = [...pool].sort((a, b) => cost(a.card, trump) - cost(b.card, trump));
            const sliceLen = Math.max(1, Math.ceil(sorted.length * 0.65));
            return sorted[Math.floor(Math.random() * sliceLen)];
        }

        chooseAttack(places, forfeit, trump, profile, deckEmpty) {
            const usable = places.filter((m) =>
                deckEmpty
                    ? !isTrump(m.card, trump) || Math.random() < 0.5
                    : !isTrump(m.card, trump) && cardVal(m.card) <= profile.midAttackMax,
            );
            // Beginner adds a card ~55% of the time (or ~80% when deck is empty)
            if (usable.length > 0 && Math.random() < (deckEmpty ? 0.8 : 0.55)) {
                return usable[Math.floor(Math.random() * usable.length)];
            }
            return forfeit || usable[0];
        }

        chooseDefend(hand, table, moves, trump, deckEmpty) {
            const forfeit = moves.find((m) => m.type === "forfeit");

            // Occasionally passes with a non-trump (~45%)
            const passes = moves.filter((m) => m.type === "place" && !isTrump(m.card, trump));
            if (passes.length > 0 && Math.random() < 0.45) {
                return passes[Math.floor(Math.random() * passes.length)];
            }

            // Always checks if it can beat the table — never absurdly takes when easily beatable
            const plan = buildCoverPlan(hand, table, trump);
            if (!plan) {
                return forfeit || moves[0];
            }

            // Only gives up occasionally (~20%) if covering early requires 2+ trumps
            const trumpsUsed = plan.filter((s) => isTrump(s.card, trump)).length;
            if (!deckEmpty && trumpsUsed >= 2 && Math.random() < 0.25) {
                return forfeit || moves[0];
            }

            // 50% plays optimal cheapest cover, 50% picks a random valid cover for first target
            const targetPos = plan[0].position;
            const validForTarget = moves.filter(
                (m) => m.type === "cover" && m.position === targetPos,
            );
            if (validForTarget.length > 1 && Math.random() < 0.5) {
                return validForTarget[Math.floor(Math.random() * validForTarget.length)];
            }
            return findCoverMove(moves, plan[0]) || forfeit || moves[0];
        }
    }

    /* ---------------- 2. NormalStrategy ("Обычный") ---------------- */
    class NormalStrategy {
        decide({ view, table, deck, moves }) {
            const trump = view.trump.suit;
            const profile = getDeckProfile(deck.total);
            const deckEmpty = deck.size === 0;
            const hand = view.player.deck;
            const places = moves.filter((m) => m.type === "place");
            const forfeit = moves.find((m) => m.type === "forfeit");

            switch (E.turnOf(view).kind) {
                case "lead":
                    return cheapest(places, trump) || moves[0];
                case "attack": {
                    const candidates = places.filter((m) => {
                        if (deckEmpty) {
                            return !shouldHoldHighTrump(m.card, hand, trump, profile);
                        }
                        return !isTrump(m.card, trump) && cardVal(m.card) <= profile.earlyAttackMax;
                    });
                    return cheapest(candidates, trump) || forfeit || moves[0];
                }
                case "defend":
                    return this.defend(hand, table, moves, trump, profile, deckEmpty);
                default:
                    return moves[0];
            }
        }

        defend(hand, table, moves, trump, profile, deckEmpty) {
            const forfeit = moves.find((m) => m.type === "forfeit");

            const pass = cheapest(
                moves.filter((m) => m.type === "place" && !isTrump(m.card, trump)),
                trump,
            );
            if (pass) return pass;

            const plan = buildCoverPlan(hand, table, trump);
            if (!plan) return forfeit || moves[0];

            if (!deckEmpty) {
                const trumps = plan.filter((s) => isTrump(s.card, trump));
                if (
                    trumps.length > 1 ||
                    trumps.some((s) => cardVal(s.card) > profile.earlyTrumpMax)
                ) {
                    return forfeit || moves[0];
                }
            }

            return findCoverMove(moves, plan[0]) || forfeit || moves[0];
        }
    }

    /* ---------------- 3. HardStrategy ("Сильный") ---------------- */
    class HardStrategy {
        decide({ view, table, deck, moves, history }) {
            const trump = view.trump.suit;
            const profile = getDeckProfile(deck.total);
            const deckEmpty = deck.size === 0;
            const lateGame = deck.size <= profile.lateDeckCards;
            const hand = view.player.deck;
            const places = moves.filter((m) => m.type === "place");
            const forfeit = moves.find((m) => m.type === "forfeit");

            const memory = analyzeHistory(history, trump, deck.total, hand);
            const defender = view.players.find((p) => p.action === "defend") || null;
            const defenderTaking = Boolean(defender && defender.turned);
            const defenderSize = defender ? E.handSize(defender) : 6;
            const activeOthers = view.players.filter((p) => p.out === null).length;
            const soleOpponentCards =
                deckEmpty && activeOthers === 1
                    ? deduceSoleOpponentHand(memory, hand, table)
                    : null;

            const ctx = {
                view,
                table,
                deck,
                trump,
                profile,
                deckEmpty,
                lateGame,
                hand,
                memory,
                defender,
                defenderTaking,
                defenderSize,
                activeOthers,
                soleOpponentCards,
            };

            switch (E.turnOf(view).kind) {
                case "lead":
                    return this.chooseLead(places, ctx) || moves[0];
                case "attack":
                    return this.chooseAttack(places, forfeit, ctx) || moves[0];
                case "defend":
                    return this.chooseDefend(moves, forfeit, ctx);
                default:
                    return moves[0];
            }
        }

        chooseLead(places, ctx) {
            if (places.length === 0) return null;
            const {
                hand,
                trump,
                profile,
                deckEmpty,
                lateGame,
                memory,
                defender,
                soleOpponentCards,
                view,
            } = ctx;

            // Count non-trump ranks in hand
            const rankCounts = new Map();
            for (const c of hand) {
                if (!isTrump(c, trump)) {
                    const v = cardVal(c);
                    rankCounts.set(v, (rankCounts.get(v) || 0) + 1);
                }
            }

            const defKnown = soleOpponentCards
                ? new Set(soleOpponentCards)
                : defender
                  ? memory.knownHands.get(defender.name) || new Set()
                  : new Set();

            // Score each possible lead (LOWER score = BETTER lead!)
            let bestMove = places[0];
            let bestScore = Infinity;

            for (const move of places) {
                const c = move.card;
                const val = cardVal(c);
                const suit = E.suitOf(c);
                const trumpCard = isTrump(c, trump);
                let score = cost(c, trump);

                // Prefer leading low non-trump pairs to shed junk & pressure defender
                const count = rankCounts.get(val) || 0;
                if (!trumpCard && count >= 2 && val <= profile.earlyAttackMax) {
                    score -= 3.5;
                }

                // 1v1 exact endgame card counting (deck empty, 1 opponent left)
                if (soleOpponentCards) {
                    const oppBeatsSameSuit = soleOpponentCards.some(
                        (o) => E.suitOf(o) === suit && cardVal(o) > val,
                    );
                    const oppBeatsAny = soleOpponentCards.some((o) => E.beats(o, c, trump));
                    const oppCanPass =
                        view.allowPassing && soleOpponentCards.some((o) => cardVal(o) === val);

                    if (!oppBeatsAny && !trumpCard && val <= profile.midAttackMax) {
                        // Opponent cannot beat this low/mid non-trump -> forces them to take junk & keeps our turn!
                        score -= 18;
                    } else if (!trumpCard && !oppBeatsSameSuit && oppBeatsAny) {
                        // Forces opponent to burn a trump on our non-trump!
                        score -= 12;
                    }
                    if (oppCanPass) {
                        score += 25;
                    }
                } else {
                    // Mid-game pickup memory check
                    let defenderCanCheaplyBeat = false;
                    let defenderCanPass = false;
                    for (const knownCard of defKnown) {
                        if (
                            E.suitOf(knownCard) === suit &&
                            !trumpCard &&
                            cardVal(knownCard) > val
                        ) {
                            defenderCanCheaplyBeat = true;
                        }
                        if (view.allowPassing && cardVal(knownCard) === val) {
                            defenderCanPass = true;
                        }
                    }
                    if (defenderCanCheaplyBeat) score += 5;
                    if (defenderCanPass) score += 10;
                }

                // In endgame, strongly protect boss trumps as our final card
                if (
                    deckEmpty &&
                    hand.length >= 2 &&
                    isBossTrump(c, trump, memory.highestOpponentTrumpVal)
                ) {
                    score += 45;
                }

                // If deck is empty and we have 2 cards (1 non-trump + 1 trump), always lead non-trump first
                if (
                    (deckEmpty || lateGame) &&
                    hand.length === 2 &&
                    trumpCard &&
                    hand.some((x) => !isTrump(x, trump))
                ) {
                    score += 30;
                }

                if (score < bestScore) {
                    bestScore = score;
                    bestMove = move;
                }
            }

            return bestMove;
        }

        chooseAttack(places, forfeit, ctx) {
            const {
                hand,
                trump,
                profile,
                deckEmpty,
                memory,
                defenderTaking,
                defenderSize,
                activeOthers,
                view,
            } = ctx;

            if (places.length === 0) return forfeit;

            const isSecondaryAttacker = activeOthers >= 2 && !view.player.beganRound;

            // Never feed high cards (Q/K/A) to a taking defender — only dump low junk!
            let maxNonTrumpRank = profile.earlyAttackMax;
            if (defenderTaking) {
                maxNonTrumpRank = profile.earlyAttackMax;
            } else if (!deckEmpty && defenderSize <= 2) {
                maxNonTrumpRank = Math.min(profile.earlyAttackMax + 1, profile.midAttackMax);
            } else if (isSecondaryAttacker) {
                maxNonTrumpRank = Math.max(profile.minRank + 1, profile.earlyAttackMax - 1);
            }

            const candidates = places.filter((m) => {
                const c = m.card;
                const trumpCard = isTrump(c, trump);

                // Final card to win/draw -> always play!
                if (deckEmpty && hand.length === 1) return true;

                if (deckEmpty) {
                    // Protect high/boss trumps while we still have non-trumps left
                    if (
                        shouldHoldHighTrump(
                            c,
                            hand,
                            trump,
                            profile,
                            memory.highestOpponentTrumpVal,
                        )
                    ) {
                        return false;
                    }
                    // Don't feed any trump to a taking defender if we still have non-trumps
                    if (defenderTaking && trumpCard && hand.some((x) => !isTrump(x, trump))) {
                        return false;
                    }
                    return true;
                }

                // While deck has cards, never throw trumps
                if (trumpCard) return false;
                return cardVal(c) <= maxNonTrumpRank;
            });

            if (candidates.length === 0) return forfeit;
            return cheapest(candidates, trump);
        }

        chooseDefend(moves, forfeit, ctx) {
            const { hand, table, trump, profile, deckEmpty, memory, view } = ctx;

            // 1. Smart Passing: pass cheaply with non-trump (never waste trumps passing early!)
            const passCandidates = moves.filter((m) => {
                if (m.type !== "place") return false;
                if (!isTrump(m.card, trump)) return true;
                // Only pass with a trump if it's our final card in endgame
                return deckEmpty && hand.length === 1;
            });
            const bestPass = cheapest(passCandidates, trump);
            if (bestPass) return bestPass;

            // 2. Smart Cover Plan (prefers covering with ranks ALREADY on the table & avoids known attacker ranks!)
            const plan = this.buildSmartCoverPlan(hand, table, trump, memory, view, ctx.soleOpponentCards);
            if (!plan) return forfeit || moves[0];

            // 3. Disciplined trump conservation while deck has cards
            if (!deckEmpty) {
                const trumps = plan.filter((s) => isTrump(s.card, trump));
                const spendsBoss = trumps.some((s) =>
                    isBossTrump(s.card, trump, memory.highestOpponentTrumpVal),
                );
                const tooExpensive =
                    trumps.length > 1 ||
                    trumps.some((s) => cardVal(s.card) > profile.earlyTrumpMax);

                if (tooExpensive) {
                    // Only stretch to defend if picking up a massive table (>= 5 cards) without burning a boss trump
                    const worthDefendingAnyway =
                        !spendsBoss && table.length >= 5 && trumps.length <= 2;

                    if (!worthDefendingAnyway) {
                        return forfeit || moves[0];
                    }
                }
            }

            return findCoverMove(moves, plan[0]) || forfeit || moves[0];
        }

        /**
         * Improved cover planner:
         * - Solves hardest uncovered attacks first so cheap cards aren't wasted.
         * - Among valid covers for an attack, prefers cards whose rank is ALREADY on the table
         *   (so attackers don't get new ranks to throw in!), and avoids introducing ranks we know
         *   an attacker holds from pickup memory.
         */
        buildSmartCoverPlan(hand, table, trump, memory, view, soleOpponentCards = null) {
            const attacks = table
                .map(({ card, coveredBy }, position) => ({ card, coveredBy, position }))
                .filter(({ coveredBy }) => coveredBy === null)
                .sort((a, b) => cost(b.card, trump) - cost(a.card, trump));

            const existingRanks = tableRanksSet(table);
            const attackerKnownRanks = new Set();
            if (soleOpponentCards) {
                for (const kc of soleOpponentCards) attackerKnownRanks.add(cardVal(kc));
            } else {
                for (const other of view.players) {
                    if (other.out === null) {
                        const known = memory.knownHands.get(other.name);
                        if (known) {
                            for (const kc of known) attackerKnownRanks.add(cardVal(kc));
                        }
                    }
                }
            }

            const held = [...hand];
            const plan = [];

            for (const attack of attacks) {
                const valid = held.filter((c) => E.beats(c, attack.card, trump));
                if (valid.length === 0) return null;

                valid.sort((a, b) => {
                    const scoreOf = (c) => {
                        let s = cost(c, trump);
                        const v = cardVal(c);
                        // Bonus for not introducing a new throw-in rank onto the table
                        if (existingRanks.has(v)) s -= 3;
                        // Penalty for introducing a rank we know an attacker holds
                        else if (attackerKnownRanks.has(v)) s += 5;
                        return s;
                    };
                    return scoreOf(a) - scoreOf(b);
                });

                const chosen = valid[0];
                held.splice(held.indexOf(chosen), 1);
                existingRanks.add(cardVal(chosen));
                plan.push({ type: "cover", card: chosen, position: attack.position });
            }

            return plan;
        }
    }

    function createStrategy(difficulty) {
        switch (difficulty) {
            case "easy":
                return new EasyStrategy();
            case "hard":
                return new HardStrategy();
            case "normal":
            default:
                return new NormalStrategy();
        }
    }

    /* ---------------- Local Bot Controller ---------------- */
    class BotController {
        constructor(game, humanName, botConfigs, onBotAction) {
            this.game = game;
            this.humanName = humanName;
            this.onBotAction = onBotAction;
            this.strategies = new Map();
            this.timer = null;
            this.stopped = false;
            this.paused = false;

            for (const cfg of botConfigs) {
                this.strategies.set(cfg.name, createStrategy(cfg.difficulty));
            }
        }

        pause() {
            this.paused = true;
            if (this.timer !== null) {
                clearTimeout(this.timer);
                this.timer = null;
            }
        }

        resume(extraDelayMs = 250) {
            if (this.stopped) return;
            this.paused = false;
            this.schedule(extraDelayMs);
        }

        stop() {
            this.stopped = true;
            this.paused = false;
            if (this.timer !== null) {
                clearTimeout(this.timer);
                this.timer = null;
            }
        }

        schedule(extraDelayMs = 0) {
            if (this.stopped || this.paused || this.game.isFinished()) return;

            if (this.timer !== null) {
                clearTimeout(this.timer);
                this.timer = null;
            }

            const nextBot = this.pickNextBot();
            if (!nextBot) return;

            const humanOut = this.game.getPlayer(this.humanName).out !== null;
            const baseDelay = humanOut
                ? 240 + Math.random() * 180
                : 520 + Math.random() * 480;
            const delay = baseDelay + extraDelayMs;

            this.timer = setTimeout(() => {
                this.timer = null;
                this.step(nextBot);
            }, delay);
        }

        pickNextBot() {
            const history = this.game.history.nodes;
            const table = this.game.getTable();
            const hasUncovered = E.uncoveredCount(table) > 0;
            const candidates = [];

            for (const [name] of this.strategies.entries()) {
                const player = this.game.getPlayer(name);
                if (player.out !== null) continue;
                const view = this.game.getStateForPlayer(name);
                const obs = observe(view, history);
                if (obs.moves.length > 0) {
                    candidates.push({ name, player, obs });
                }
            }

            if (candidates.length === 0) return null;

            // Priority 1: Opening attacker when table is empty
            if (table.length === 0) {
                const opener = candidates.find((c) => c.player.beganRound);
                if (opener) return opener;
            }

            // Priority 2: Bot defender responding to uncovered cards (before attackers pile on)
            if (hasUncovered) {
                const defender = candidates.find(
                    (c) => c.player.action === "defend" && !c.player.turned,
                );
                if (defender) return defender;
            }

            // Priority 3: Opening attacker if they haven't turned yet
            const opener = candidates.find((c) => c.player.beganRound && !c.player.turned);
            if (opener) return opener;

            // Otherwise pick one of the ready attackers
            return candidates[0];
        }

        step(candidate) {
            if (this.stopped || this.paused || this.game.isFinished()) return;

            const { name } = candidate;
            const strategy = this.strategies.get(name);
            const view = this.game.getStateForPlayer(name);
            const obs = observe(view, this.game.history.nodes);

            if (obs.moves.length === 0) {
                this.schedule();
                return;
            }

            const move = strategy.decide(obs);
            try {
                const actions = this.game.makeMove(name, move);
                this.onBotAction(name, move, actions);
            } catch (_err) {
                // Fallback to first legal move if anything unexpected happens
                const fallback = obs.moves[0];
                if (fallback) {
                    const actions = this.game.makeMove(name, fallback);
                    this.onBotAction(name, fallback, actions);
                }
            }
        }
    }

    global.DurachokBots = {
        BOT_NAMES,
        observe,
        EasyStrategy,
        NormalStrategy,
        HardStrategy,
        createStrategy,
        BotController,
    };
})(window);
