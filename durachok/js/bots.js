/**
 * Durachok — Bot AI Strategies & Local Bot Controller (pure JavaScript)
 * Ported from packages/bots (RandomStrategy, RulesStrategy) + Tactical (Hard) strategy.
 */
(function (global) {
    "use strict";

    const E = global.DurachokEngine;

    const HIGHEST_EARLY_ATTACK = 10;
    const HIGHEST_EARLY_TRUMP = 11;

    const BOT_NAMES = ["Кузя", "Федя", "Сергей", "Валик", "Таня", "Надя", "Боня"];

    function observe(view, history, refused = []) {
        const deck =
            view.deckSize !== null && view.discardSize !== null
                ? { size: view.deckSize, discarded: view.discardSize }
                : null;

        const moves =
            E.turnOf(view).kind === "attackDone"
                ? []
                : E.movesOf(view).filter(
                      (move) => !refused.some((other) => E.isSameMove(move, other)),
                  );

        return {
            view,
            table: E.tableCards(view),
            deck,
            moves,
            history,
        };
    }

    function isTrump(card, weights) {
        return E.cardFromString(card).suit === weights.trump;
    }

    function cost(card, weights) {
        const { value } = E.cardFromString(card);
        return isTrump(card, weights) ? 100 + value : value;
    }

    function cheapest(places, weights) {
        return [...places].sort((a, b) => cost(a.card, weights) - cost(b.card, weights))[0];
    }

    function coverPlan(hand, table, weights) {
        const attacks = table
            .map(({ card, coveredBy }, position) => ({ card, coveredBy, position }))
            .filter(({ coveredBy }) => coveredBy === null)
            .sort((a, b) => cost(b.card, weights) - cost(a.card, weights));

        const held = [...hand].sort((a, b) => cost(a, weights) - cost(b, weights));
        const plan = [];

        for (const attack of attacks) {
            const card = held.find((candidate) => E.beats(candidate, attack.card, weights.trump));
            if (!card) return null;
            held.splice(held.indexOf(card), 1);
            plan.push({ type: "cover", card, position: attack.position });
        }

        return plan;
    }

    function tooCostly(plan, weights, maxEarlyTrump = HIGHEST_EARLY_TRUMP) {
        if (weights.deckEmpty) return false;
        const trumps = plan.filter(({ card }) => isTrump(card, weights));
        return (
            trumps.length > 1 ||
            trumps.some(({ card }) => E.cardFromString(card).value > maxEarlyTrump)
        );
    }

    function worthAdding(card, weights, maxEarlyAttack = HIGHEST_EARLY_ATTACK) {
        if (weights.deckEmpty) return true;
        return !isTrump(card, weights) && E.cardFromString(card).value <= maxEarlyAttack;
    }

    /* ---------------- Strategies ---------------- */

    class RandomStrategy {
        decide({ moves }) {
            return moves[Math.floor(Math.random() * moves.length)];
        }
    }

    class RulesStrategy {
        decide({ view, table, deck, moves }) {
            const weights = { trump: view.trump.suit, deckEmpty: deck?.size === 0 };
            const places = moves.filter((m) => m.type === "place");
            const forfeit = moves.find((m) => m.type === "forfeit");

            switch (E.turnOf(view).kind) {
                case "lead":
                    return cheapest(places, weights) || moves[0];
                case "attack":
                    return (
                        cheapest(
                            places.filter((m) => worthAdding(m.card, weights)),
                            weights,
                        ) ||
                        forfeit ||
                        moves[0]
                    );
                case "defend":
                    return this.defend(view.player.deck, table, moves, weights);
                default:
                    return moves[0];
            }
        }

        defend(hand, table, moves, weights) {
            const forfeit = moves.find((m) => m.type === "forfeit");

            const pass = cheapest(
                moves.filter((m) => m.type === "place" && !isTrump(m.card, weights)),
                weights,
            );
            if (pass) return pass;

            const plan = coverPlan(hand, table, weights);
            if (!plan || tooCostly(plan, weights)) {
                return forfeit || moves[0];
            }

            const first = plan[0];
            const cover = moves.find((m) =>
                E.isSameMove(m, { type: "cover", card: first.card, position: first.position }),
            );
            return cover || forfeit || moves[0];
        }
    }

    /**
     * HardStrategy: smarter tactical Durak AI.
     * - Prefers leading with low pairs (non-trump) to put pressure on defender.
     * - When defender is taking cards, aggressively throws in non-trumps (even J/Q) to saddle them.
     * - In late game (deck <= 4), plays more aggressively to avoid getting stuck with bad cards.
     * - Still only uses its own legal Observation (never peeks at opponent cards).
     */
    class HardStrategy {
        decide({ view, table, deck, moves }) {
            const deckSize = deck ? deck.size : 10;
            const weights = { trump: view.trump.suit, deckEmpty: deckSize === 0 };
            const places = moves.filter((m) => m.type === "place");
            const forfeit = moves.find((m) => m.type === "forfeit");
            const defender = view.players.find((p) => p.action === "defend");
            const defenderTaking = Boolean(defender && defender.turned);
            const lateGame = deckSize <= 4;

            switch (E.turnOf(view).kind) {
                case "lead":
                    return this.chooseLead(view.player.deck, places, weights, lateGame) || moves[0];
                case "attack": {
                    const maxRank = defenderTaking ? 12 : lateGame ? 13 : HIGHEST_EARLY_ATTACK;
                    const candidates = places.filter((m) => {
                        if (weights.deckEmpty) return true;
                        if (defenderTaking && !isTrump(m.card, weights)) {
                            return E.cardFromString(m.card).value <= maxRank;
                        }
                        return worthAdding(m.card, weights, maxRank);
                    });
                    return cheapest(candidates, weights) || forfeit || moves[0];
                }
                case "defend":
                    return this.defend(view.player.deck, table, moves, weights, lateGame);
                default:
                    return moves[0];
            }
        }

        chooseLead(hand, places, weights, lateGame) {
            if (places.length === 0) return null;
            // Count non-trump ranks to spot cheap pairs
            const rankCounts = new Map();
            for (const c of hand) {
                if (!isTrump(c, weights)) {
                    const val = E.cardFromString(c).value;
                    rankCounts.set(val, (rankCounts.get(val) || 0) + 1);
                }
            }

            // If we have a low non-trump pair (value <= 10), lead it!
            const pairMoves = places.filter((m) => {
                if (isTrump(m.card, weights)) return false;
                const val = E.cardFromString(m.card).value;
                return (rankCounts.get(val) || 0) >= 2 && (lateGame || val <= 10);
            });
            if (pairMoves.length > 0) {
                return cheapest(pairMoves, weights);
            }
            return cheapest(places, weights);
        }

        defend(hand, table, moves, weights, lateGame) {
            const forfeit = moves.find((m) => m.type === "forfeit");

            // Pass with non-trump, or even low trump (<= 9) if multiple cards already on table
            const pass = cheapest(
                moves.filter((m) => {
                    if (m.type !== "place") return false;
                    if (!isTrump(m.card, weights)) return true;
                    return (
                        table.length >= 2 && E.cardFromString(m.card).value <= 9
                    );
                }),
                weights,
            );
            if (pass) return pass;

            const plan = coverPlan(hand, table, weights);
            const maxTrump = lateGame ? 13 : HIGHEST_EARLY_TRUMP;
            if (!plan || tooCostly(plan, weights, maxTrump)) {
                // If hand is already huge (>= 9 cards) and we can cover without spending Ace of trumps, cover!
                if (
                    plan &&
                    hand.length >= 9 &&
                    !plan.some(
                        ({ card }) =>
                            isTrump(card, weights) && E.cardFromString(card).value >= 14,
                    )
                ) {
                    const first = plan[0];
                    const cover = moves.find((m) =>
                        E.isSameMove(m, {
                            type: "cover",
                            card: first.card,
                            position: first.position,
                        }),
                    );
                    if (cover) return cover;
                }
                return forfeit || moves[0];
            }

            const first = plan[0];
            const cover = moves.find((m) =>
                E.isSameMove(m, { type: "cover", card: first.card, position: first.position }),
            );
            return cover || forfeit || moves[0];
        }
    }

    function createStrategy(difficulty) {
        switch (difficulty) {
            case "easy":
                return new RandomStrategy();
            case "hard":
                return new HardStrategy();
            case "normal":
            default:
                return new RulesStrategy();
        }
    }

    /**
     * BotController runs all bot seats locally in the browser with natural pacing.
     */
    class BotController {
        constructor(game, humanName, botConfigs, onBotAction) {
            this.game = game;
            this.humanName = humanName;
            this.onBotAction = onBotAction;
            this.strategies = new Map();
            this.refused = new Map();
            this.timer = null;
            this.stopped = false;
            this.paused = false;

            for (const cfg of botConfigs) {
                this.strategies.set(cfg.name, createStrategy(cfg.difficulty));
                this.refused.set(cfg.name, []);
            }
        }

        clearRefused() {
            for (const key of this.refused.keys()) {
                this.refused.set(key, []);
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
                const obs = observe(view, history, this.refused.get(name));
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
            const obs = observe(view, this.game.history.nodes, this.refused.get(name));

            if (obs.moves.length === 0) {
                this.schedule();
                return;
            }

            const move = strategy.decide(obs);
            try {
                const actions = this.game.makeMove(name, move);
                this.clearRefused();
                this.onBotAction(name, move, actions);
            } catch (_err) {
                // If a move was refused, skip it and try the next valid move
                const list = this.refused.get(name) || [];
                list.push(move);
                this.refused.set(name, list);
                this.schedule(80);
            }
        }
    }

    global.DurachokBots = {
        BOT_NAMES,
        observe,
        RandomStrategy,
        RulesStrategy,
        HardStrategy,
        createStrategy,
        BotController,
    };
})(window);
