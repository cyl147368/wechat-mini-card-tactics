"use strict";

var assert = require("assert");
var Logic = require("../js/logic");

function solveBattle(levelIndex, best) {
  var state = Logic.startLevel(levelIndex, best);
  state = Logic.applySolution(state);
  assert.strictEqual(state.phase, "won", "battle " + levelIndex + " should be winnable");
  assert.ok(state.score > 0);
  assert.ok(state.playerHp > 0);
  return state;
}

var first = solveBattle(0);
assert.strictEqual(first.unlocked.archive, true);

var second = solveBattle(1, first.best);
assert.strictEqual(second.unlocked.citadel, true);

var third = solveBattle(2, second.best);
assert.strictEqual(third.phase, "won");
assert.ok(third.best.citadel > 0);

var reset = Logic.resetLevel(third);
assert.strictEqual(reset.levelIndex, 2);
assert.strictEqual(reset.phase, "playing");
assert.strictEqual(reset.best.citadel, third.best.citadel);

var locked = Logic.startLevel(2);
assert.strictEqual(locked.levelIndex, 0, "locked battles should fall back to the first encounter");

console.log("simulation tests passed");
