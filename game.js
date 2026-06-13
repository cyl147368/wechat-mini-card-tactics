"use strict";

var Logic = require("./js/logic");
var CloudState = require("./js/cloud-state");
var CloudConfig = require("./js/cloud-config");
var SessionUI = require("./js/session-ui");

var GAME_ID = "wechat-mini-card-tactics";
var STORAGE_KEY = "wechat-mini-card-tactics-state-v1";

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getWx() {
  return typeof wx !== "undefined" ? wx : null;
}

function safe(fn, fallback) {
  try {
    return fn();
  } catch (err) {
    return fallback;
  }
}

function getSystemInfo(wxApi) {
  var info = wxApi && wxApi.getSystemInfoSync ? safe(function () { return wxApi.getSystemInfoSync(); }, null) : null;
  info = info || {};
  return {
    width: clamp(Number(info.windowWidth) || 390, 300, 1200),
    height: clamp(Number(info.windowHeight) || 720, 480, 1600),
    dpr: clamp(Number(info.pixelRatio) || 1, 1, 4)
  };
}

function createCanvas(wxApi) {
  if (wxApi && wxApi.createCanvas) return wxApi.createCanvas();
  return { width: 390, height: 720, getContext: function () { return null; } };
}

function call(ctx, name, args) {
  if (ctx && typeof ctx[name] === "function") return ctx[name].apply(ctx, args || []);
  return undefined;
}

function setFont(ctx, size, weight) {
  ctx.font = (weight ? weight + " " : "") + Math.round(size) + "px sans-serif";
}

function measure(ctx, value) {
  if (ctx && typeof ctx.measureText === "function") return ctx.measureText(String(value)).width;
  return String(value).length * 8;
}

function text(ctx, value, x, y, options) {
  options = options || {};
  var size = options.size || 14;
  var min = options.minSize || 9;
  setFont(ctx, size, options.weight || "700");
  while (size > min && measure(ctx, value) > (options.maxWidth || 9999)) {
    size -= 1;
    setFont(ctx, size, options.weight || "700");
  }
  ctx.fillStyle = options.color || "#F8FAFC";
  ctx.textAlign = options.align || "left";
  ctx.textBaseline = options.baseline || "middle";
  call(ctx, "fillText", [String(value), x, y]);
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  call(ctx, "beginPath");
  if (ctx && typeof ctx.moveTo === "function" && typeof ctx.quadraticCurveTo === "function") {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  } else {
    call(ctx, "rect", [x, y, w, h]);
  }
  call(ctx, "closePath");
}

function fillRound(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, r);
  call(ctx, "fill");
}

function strokeRound(ctx, x, y, w, h, r, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width || 1;
  roundRect(ctx, x, y, w, h, r);
  call(ctx, "stroke");
}

function computeLayout(width, height) {
  var pad = clamp(width * 0.045, 14, 24);
  var gap = 8;
  var handY = height - 214;
  var cardW = (width - pad * 2 - gap * 4) / 5;
  var buttonY = height - 66;
  var buttonW = (width - pad * 2 - gap * 2) / 3;
  return {
    width: width,
    height: height,
    pad: pad,
    gap: gap,
    enemy: { x: pad, y: 108, w: width - pad * 2, h: 130 },
    player: { x: pad, y: 252, w: width - pad * 2, h: 86 },
    handY: handY,
    cardW: cardW,
    cardH: 128,
    buttons: [
      { id: "reset", label: "Reset", x: pad, y: buttonY, w: buttonW, h: 48 },
      { id: "end", label: "End", x: pad + buttonW + gap, y: buttonY, w: buttonW, h: 48 },
      { id: "next", label: "Next", x: pad + (buttonW + gap) * 2, y: buttonY, w: buttonW, h: 48 }
    ]
  };
}

function cardRect(layout, index) {
  return {
    x: layout.pad + index * (layout.cardW + layout.gap),
    y: layout.handY,
    w: layout.cardW,
    h: layout.cardH
  };
}

function cardFromPoint(layout, x, y) {
  for (var i = 0; i < Logic.HAND_LIMIT; i += 1) {
    var rect = cardRect(layout, i);
    if (x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h) return i;
  }
  return -1;
}

function buttonFromPoint(layout, x, y) {
  for (var i = 0; i < layout.buttons.length; i += 1) {
    var button = layout.buttons[i];
    if (x >= button.x && y >= button.y && x <= button.x + button.w && y <= button.y + button.h) return button.id;
  }
  return "";
}

function drawBackground(ctx, layout) {
  var gradient = ctx && typeof ctx.createLinearGradient === "function" ? ctx.createLinearGradient(0, 0, 0, layout.height) : null;
  if (gradient && gradient.addColorStop) {
    gradient.addColorStop(0, "#101827");
    gradient.addColorStop(0.54, "#1F3A3D");
    gradient.addColorStop(1, "#211827");
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = "#101827";
  }
  call(ctx, "fillRect", [0, 0, layout.width, layout.height]);
}

function drawHud(ctx, state, layout) {
  var level = Logic.LEVELS[state.levelIndex];
  text(ctx, "Card Tactics", layout.pad, 30, { size: 24, weight: "900", maxWidth: layout.width * 0.58 });
  text(ctx, level.title, layout.width - layout.pad, 30, { size: 14, align: "right", color: "#A7F3D0", maxWidth: layout.width * 0.38 });
  text(ctx, "Turn " + state.turn + "  Score " + state.score, layout.pad, 62, { size: 14, color: "#FDE68A", maxWidth: layout.width - layout.pad * 2 });
  text(ctx, state.message, layout.pad, 86, { size: 13, color: "#E0F2FE", maxWidth: layout.width - layout.pad * 2 });
}

function drawEnemy(ctx, state, layout) {
  var level = Logic.LEVELS[state.levelIndex];
  var intent = Logic.currentIntent(state);
  fillRound(ctx, layout.enemy.x, layout.enemy.y, layout.enemy.w, layout.enemy.h, 8, "rgba(15,23,42,0.78)");
  strokeRound(ctx, layout.enemy.x, layout.enemy.y, layout.enemy.w, layout.enemy.h, 8, "rgba(167,243,208,0.45)", 1);
  text(ctx, level.enemy, layout.enemy.x + 16, layout.enemy.y + 26, { size: 18, weight: "900", maxWidth: layout.enemy.w * 0.52 });
  text(ctx, "Intent " + intent.label, layout.enemy.x + layout.enemy.w - 16, layout.enemy.y + 26, { size: 13, align: "right", color: "#FCA5A5", maxWidth: layout.enemy.w * 0.42 });
  var hpW = layout.enemy.w - 32;
  fillRound(ctx, layout.enemy.x + 16, layout.enemy.y + 54, hpW, 14, 7, "rgba(255,255,255,0.16)");
  fillRound(ctx, layout.enemy.x + 16, layout.enemy.y + 54, hpW * (state.enemyHp / level.hp), 14, 7, "#FB7185");
  text(ctx, "HP " + state.enemyHp + "/" + level.hp + "  Block " + state.enemyBlock, layout.enemy.x + 16, layout.enemy.y + 92, { size: 14, color: "#F8FAFC", maxWidth: hpW });
  if (state.phase === "won") text(ctx, "Victory", layout.enemy.x + layout.enemy.w - 16, layout.enemy.y + 92, { size: 16, align: "right", color: "#FACC15", maxWidth: hpW / 2 });
}

function drawPlayer(ctx, state, layout) {
  fillRound(ctx, layout.player.x, layout.player.y, layout.player.w, layout.player.h, 8, "rgba(255,255,255,0.9)");
  text(ctx, "Captain", layout.player.x + 16, layout.player.y + 25, { size: 17, weight: "900", color: "#0F172A", maxWidth: layout.player.w * 0.35 });
  text(ctx, "HP " + state.playerHp + "/" + state.maxHp, layout.player.x + layout.player.w * 0.36, layout.player.y + 25, { size: 14, color: "#7F1D1D", maxWidth: layout.player.w * 0.28 });
  text(ctx, "Block " + state.block, layout.player.x + layout.player.w * 0.66, layout.player.y + 25, { size: 14, color: "#0F766E", maxWidth: layout.player.w * 0.25 });
  text(ctx, "Energy " + state.energy + "   Draw " + state.drawPile.length + "   Discard " + state.discard.length, layout.player.x + 16, layout.player.y + 58, { size: 14, color: "#334155", maxWidth: layout.player.w - 32 });
}

function drawCard(ctx, state, layout, index) {
  var rect = cardRect(layout, index);
  var id = state.hand[index];
  if (!id) {
    fillRound(ctx, rect.x, rect.y, rect.w, rect.h, 8, "rgba(15,23,42,0.32)");
    strokeRound(ctx, rect.x, rect.y, rect.w, rect.h, 8, "rgba(148,163,184,0.22)", 1);
    return;
  }
  var card = Logic.card(id);
  var playable = state.phase === "playing" && state.energy >= card.cost;
  fillRound(ctx, rect.x, rect.y, rect.w, rect.h, 8, playable ? "#F8FAFC" : "#CBD5E1");
  strokeRound(ctx, rect.x, rect.y, rect.w, rect.h, 8, playable ? "#38BDF8" : "#64748B", playable ? 2 : 1);
  fillRound(ctx, rect.x + 8, rect.y + 8, 22, 22, 8, playable ? "#0EA5E9" : "#64748B");
  text(ctx, card.cost, rect.x + 19, rect.y + 20, { size: 13, align: "center", color: "#FFFFFF", maxWidth: 20 });
  text(ctx, card.name, rect.x + rect.w / 2, rect.y + 48, { size: 14, weight: "900", align: "center", color: "#111827", maxWidth: rect.w - 12 });
  var effect = [];
  if (card.damage) effect.push(card.damage + " dmg");
  if (card.block) effect.push(card.block + " block");
  if (card.draw) effect.push("draw " + card.draw);
  if (card.energy) effect.push("+" + card.energy + " energy");
  text(ctx, effect.join(" / "), rect.x + rect.w / 2, rect.y + 82, { size: 11, align: "center", color: "#334155", maxWidth: rect.w - 12 });
}

function drawHand(ctx, state, layout) {
  text(ctx, "Hand", layout.pad, layout.handY - 18, { size: 13, weight: "900", color: "#FDE68A", maxWidth: 120 });
  for (var i = 0; i < Logic.HAND_LIMIT; i += 1) drawCard(ctx, state, layout, i);
}

function drawControls(ctx, state, layout) {
  for (var i = 0; i < layout.buttons.length; i += 1) {
    var button = layout.buttons[i];
    var active = button.id === "next" && state.phase === "won" || button.id === "end" && state.phase === "playing";
    fillRound(ctx, button.x, button.y, button.w, button.h, 8, active ? "#FACC15" : "#E2E8F0");
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2, { size: 15, weight: "900", align: "center", color: "#0F172A", maxWidth: button.w - 12 });
  }
}

function render(ctx, state, layout, cloudStatus) {
  drawBackground(ctx, layout);
  drawHud(ctx, state, layout);
  drawEnemy(ctx, state, layout);
  drawPlayer(ctx, state, layout);
  drawHand(ctx, state, layout);
  drawControls(ctx, state, layout);
  SessionUI.draw(ctx, layout, cloudStatus || {});
}

function extractTouch(event) {
  var touch = event && event.changedTouches && event.changedTouches[0] || event && event.touches && event.touches[0] || event;
  if (!touch) return null;
  var x = Number(touch.clientX);
  var y = Number(touch.clientY);
  if (!isFinite(x) || !isFinite(y)) return null;
  return { x: x, y: y };
}

function saveState(wxApi, state, cloudSync) {
  if (state && typeof state === "object") state._clientUpdatedAt = Date.now();
  if (wxApi && wxApi.setStorageSync) safe(function () { wxApi.setStorageSync(STORAGE_KEY, state); }, null);
  if (cloudSync && typeof cloudSync.save === "function") cloudSync.save(state);
}

function loadState(wxApi) {
  if (!wxApi || !wxApi.getStorageSync) return Logic.startLevel(0);
  var stored = safe(function () { return wxApi.getStorageSync(STORAGE_KEY); }, null);
  return stored ? Logic.sanitizeState(stored) : Logic.startLevel(0);
}

function scheduleFrame(canvas, wxApi, cb) {
  if (canvas && typeof canvas.requestAnimationFrame === "function") return canvas.requestAnimationFrame(cb);
  if (wxApi && typeof wxApi.requestAnimationFrame === "function") return wxApi.requestAnimationFrame(cb);
  if (typeof requestAnimationFrame !== "undefined") return requestAnimationFrame(cb);
  return setTimeout(function () { cb(Date.now()); }, 16);
}

function createRuntime(options) {
  options = options || {};
  var wxApi = options.wx || getWx();
  var canvas = options.canvas || createCanvas(wxApi);
  var ctx = canvas.getContext && canvas.getContext("2d");
  var system = getSystemInfo(wxApi);
  var runtime = {
    wx: wxApi,
    canvas: canvas,
    ctx: ctx,
    state: options.state ? Logic.sanitizeState(options.state) : loadState(wxApi),
    layout: computeLayout(system.width, system.height),
    stopped: false,
    cloudSync: null
  };
  runtime.cloudSync = CloudState.create({
    wx: wxApi,
    gameId: GAME_ID,
    storageKey: STORAGE_KEY,
    env: CloudConfig.envId,
    sanitize: Logic.sanitizeState
  });

  function resize() {
    system = getSystemInfo(wxApi);
    canvas.width = Math.floor(system.width * system.dpr);
    canvas.height = Math.floor(system.height * system.dpr);
    if (canvas.style) {
      canvas.style.width = system.width + "px";
      canvas.style.height = system.height + "px";
    }
    ctx = canvas.getContext && canvas.getContext("2d");
    runtime.ctx = ctx;
    if (ctx && typeof ctx.setTransform === "function") ctx.setTransform(system.dpr, 0, 0, system.dpr, 0, 0);
    else if (ctx && typeof ctx.scale === "function") ctx.scale(system.dpr, system.dpr);
    runtime.layout = computeLayout(system.width, system.height);
  }

  function redraw() {
    if (runtime.ctx) render(runtime.ctx, runtime.state, runtime.layout, runtime.cloudSync && runtime.cloudSync.getStatus());
  }

  function applyRemoteState(remoteState) {
    if (!remoteState) return;
    var remoteStamp = Number(remoteState._clientUpdatedAt) || 0;
    var localStamp = Number(runtime.state && runtime.state._clientUpdatedAt) || 0;
    if (localStamp && remoteStamp && remoteStamp < localStamp) return;
    runtime.state = Logic.sanitizeState(remoteState);
    saveState(wxApi, runtime.state, null);
    redraw();
  }

  function commit(nextState) {
    runtime.state = Logic.sanitizeState(nextState);
    saveState(wxApi, runtime.state, runtime.cloudSync);
    redraw();
  }

  function handleButton(id) {
    if (id === "reset") commit(Logic.resetLevel(runtime.state));
    else if (id === "end") commit(Logic.endTurn(runtime.state));
    else if (id === "next" && runtime.state.phase === "won") commit(Logic.nextLevel(runtime.state));
  }

  function tap(point) {
    if (runtime.cloudSync && SessionUI.hit(runtime.layout, point.x, point.y)) {
      runtime.cloudSync.requestUserProfile(CloudConfig.profileDesc, redraw);
      return;
    }
    var button = buttonFromPoint(runtime.layout, point.x, point.y);
    if (button) {
      handleButton(button);
      return;
    }
    var index = cardFromPoint(runtime.layout, point.x, point.y);
    if (index >= 0) commit(Logic.playCard(runtime.state, index));
  }

  function onTouchEnd(event) {
    var point = extractTouch(event);
    if (point) tap(point);
  }

  function loop() {
    if (runtime.stopped) return;
    redraw();
    scheduleFrame(canvas, wxApi, loop);
  }

  function bind() {
    if (wxApi && wxApi.onTouchEnd) wxApi.onTouchEnd(onTouchEnd);
    else if (canvas && canvas.addEventListener) canvas.addEventListener("pointerup", onTouchEnd);
    if (wxApi && wxApi.onHide) wxApi.onHide(function () { saveState(wxApi, runtime.state, runtime.cloudSync); });
    if (wxApi && wxApi.onShow) wxApi.onShow(function () {
      if (runtime.cloudSync && runtime.cloudSync.load(function (remoteState) {
        if (remoteState) applyRemoteState(remoteState);
        else {
          runtime.state = loadState(wxApi);
          redraw();
        }
      })) return;
      runtime.state = loadState(wxApi);
      redraw();
    });
    if (wxApi && wxApi.onWindowResize) wxApi.onWindowResize(function () { resize(); redraw(); });
  }

  resize();
  bind();
  redraw();
  if (runtime.cloudSync) runtime.cloudSync.start(applyRemoteState);
  if (options.autoLoop !== false) scheduleFrame(canvas, wxApi, loop);
  runtime.tap = tap;
  runtime.redraw = redraw;
  runtime.stop = function () { runtime.stopped = true; };
  return runtime;
}

if (getWx() && getWx().createCanvas) createRuntime();

if (typeof module !== "undefined") {
  module.exports = {
    STORAGE_KEY: STORAGE_KEY,
    computeLayout: computeLayout,
    cardFromPoint: cardFromPoint,
    buttonFromPoint: buttonFromPoint,
    render: render,
    createRuntime: createRuntime
  };
}
