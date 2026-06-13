"use strict";

var assert = require("assert");
var Logic = require("../js/logic");
var Game = require("../game.js");

var fillCalls = [];
var textCalls = [];
var strokeCalls = 0;

function noop() {}

function makeContext() {
  return {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    textAlign: "left",
    textBaseline: "middle",
    font: "",
    createLinearGradient: function () {
      return { addColorStop: noop };
    },
    measureText: function (value) {
      return { width: String(value).length * 8 };
    },
    fillRect: function (x, y, w, h) {
      fillCalls.push({ type: "rect", color: this.fillStyle, x: x, y: y, w: w, h: h });
    },
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    closePath: noop,
    rect: noop,
    fill: function () {
      fillCalls.push({ type: "path", color: this.fillStyle });
    },
    stroke: function () {
      strokeCalls += 1;
    },
    fillText: function (value, x, y) {
      textCalls.push({ value: String(value), color: this.fillStyle, x: x, y: y });
    },
    setTransform: noop,
    scale: noop
  };
}

function hasText(value) {
  return textCalls.some(function (call) {
    return call.value === value;
  });
}

function hasTextPrefix(prefix) {
  return textCalls.some(function (call) {
    return call.value.indexOf(prefix) === 0;
  });
}

function hasColor(color) {
  return fillCalls.some(function (call) {
    return call.color === color;
  });
}

var layout = Game.computeLayout(390, 720);
assert.strictEqual(Game.buttonFromPoint(layout, layout.buttons[1].x + 3, layout.buttons[1].y + 3), "end");
assert.strictEqual(Game.cardFromPoint(layout, layout.pad + 4, layout.handY + 4), 0);
assert.strictEqual(Game.cardFromPoint(layout, 2, 2), -1);

var state = Logic.startLevel(0);
Game.render(makeContext(), state, layout);
assert.ok(fillCalls.length > 15, "render should draw filled shapes");
assert.ok(strokeCalls > 6, "render should draw framed game surfaces");
assert.ok(textCalls.length >= 20, "render should draw HUD, enemy, player, cards and controls");
assert.ok(hasText("Card Tactics"));
assert.ok(hasText("Iron Page"));
assert.ok(hasText("Strike"));
assert.ok(hasText("Guard"));
assert.ok(hasText("Hand"));
assert.ok(hasText("Reset"));
assert.ok(hasText("End"));
assert.ok(hasText("Next"));
assert.ok(hasTextPrefix("Turn "));
assert.ok(hasColor("#F8FAFC"), "playable cards should use a clear light surface");

fillCalls = [];
textCalls = [];
strokeCalls = 0;
state = Logic.applySolution(state);
Game.render(makeContext(), state, layout);
assert.ok(hasText("Victory"));
assert.ok(hasColor("#FACC15"), "won state should highlight the next button");

console.log("render contract tests passed");
