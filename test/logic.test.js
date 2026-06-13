"use strict";

var assert = require("assert");
var Logic = require("../js/logic");

assert.strictEqual(Logic.LEVELS.length, 3, "game should ship with three battles");
assert.strictEqual(Logic.HAND_LIMIT, 5);
assert.strictEqual(Logic.card("strike").damage, 7);
assert.strictEqual(Logic.card("focus").energy, 1);

var state = Logic.startLevel(0);
assert.strictEqual(state.phase, "playing");
assert.strictEqual(state.unlocked.foundry, true);
assert.strictEqual(state.unlocked.archive, false);
assert.strictEqual(state.hand.length, Logic.HAND_LIMIT);
assert.strictEqual(Logic.currentIntent(state).label, "Slash 7");

var focusIndex = state.hand.indexOf("focus");
state = Logic.playCard(state, focusIndex);
assert.ok(state.energy >= 3, "focus should refund energy");
assert.strictEqual(state.discard.indexOf("focus") !== -1, true);

var strikeIndex = state.hand.indexOf("strike");
var beforeEnemyHp = state.enemyHp;
state = Logic.playCard(state, strikeIndex);
assert.ok(state.enemyHp < beforeEnemyHp, "strike should damage the enemy");

state = Logic.endTurn(state);
assert.strictEqual(state.turn, 2);
assert.strictEqual(state.energy, 3);
assert.strictEqual(state.block, 0);
assert.ok(state.playerHp <= Logic.MAX_PLAYER_HP);

var won = Logic.applySolution(Logic.startLevel(0));
assert.strictEqual(won.phase, "won");
assert.ok(won.best.foundry > 0);
assert.strictEqual(won.unlocked.archive, true);

var next = Logic.nextLevel(won);
assert.strictEqual(next.levelIndex, 1);
assert.strictEqual(next.phase, "playing");

var sanitized = Logic.sanitizeState({
  levelIndex: 9,
  phase: "bad",
  playerHp: "44",
  energy: "8",
  block: "5",
  enemyHp: "12",
  hand: ["strike", "missing", "guard", "spark", "focus", "surge"],
  drawPile: ["guard"],
  discard: ["strike"],
  best: { foundry: 1200, archive: -10, citadel: "700" },
  message: "remote state"
});
assert.strictEqual(sanitized.levelIndex, 2);
assert.strictEqual(sanitized.phase, "playing");
assert.strictEqual(sanitized.playerHp, 44);
assert.strictEqual(sanitized.energy, 8);
assert.strictEqual(sanitized.enemyHp, 12);
assert.deepStrictEqual(sanitized.best, { foundry: 1200, archive: 0, citadel: 700 });
assert.strictEqual(sanitized.hand.length, 5);

console.log("logic tests passed");
