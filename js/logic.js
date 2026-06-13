"use strict";

var HAND_LIMIT = 5;
var MAX_PLAYER_HP = 48;

var CARDS = {
  strike: { id: "strike", name: "Strike", cost: 1, damage: 7, block: 0, draw: 0, energy: 0 },
  guard: { id: "guard", name: "Guard", cost: 1, damage: 0, block: 7, draw: 0, energy: 0 },
  spark: { id: "spark", name: "Spark", cost: 1, damage: 4, block: 0, draw: 1, energy: 0 },
  focus: { id: "focus", name: "Focus", cost: 0, damage: 0, block: 0, draw: 0, energy: 1 },
  surge: { id: "surge", name: "Surge", cost: 2, damage: 13, block: 3, draw: 0, energy: 0 }
};

var STARTER_DECK = ["strike", "strike", "guard", "spark", "focus", "surge", "guard"];

var LEVELS = [
  {
    id: "foundry",
    title: "Foundry Duel",
    enemy: "Iron Page",
    hp: 34,
    intents: [
      { label: "Slash 7", damage: 7, shield: 0 },
      { label: "Brace +5", damage: 4, shield: 5 },
      { label: "Cleave 9", damage: 9, shield: 0 }
    ]
  },
  {
    id: "archive",
    title: "Archive Ambush",
    enemy: "Index Warden",
    hp: 46,
    intents: [
      { label: "Mark 8", damage: 8, shield: 0 },
      { label: "Guard +7", damage: 5, shield: 7 },
      { label: "Sweep 11", damage: 11, shield: 0 }
    ]
  },
  {
    id: "citadel",
    title: "Citadel Gambit",
    enemy: "Prime Curator",
    hp: 58,
    intents: [
      { label: "Probe 9", damage: 9, shield: 0 },
      { label: "Ward +9", damage: 6, shield: 9 },
      { label: "Crush 13", damage: 13, shield: 0 }
    ]
  }
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function number(value, fallback) {
  value = Number(value);
  if (isFinite(value)) return value;
  fallback = Number(fallback);
  return isFinite(fallback) ? fallback : 0;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function card(id) {
  return CARDS[id] || CARDS.strike;
}

function cleanDeck(input, fallback) {
  var deck = Array.isArray(input) ? input : fallback || STARTER_DECK;
  var result = [];
  deck.forEach(function (id) {
    if (CARDS[id]) result.push(id);
  });
  return result.length ? result.slice(0, 40) : STARTER_DECK.slice();
}

function bestTemplate() {
  var best = {};
  LEVELS.forEach(function (level) {
    best[level.id] = 0;
  });
  return best;
}

function sanitizeBest(input) {
  var best = bestTemplate();
  input = input || {};
  LEVELS.forEach(function (level) {
    best[level.id] = Math.max(0, Math.floor(number(input[level.id], 0)));
  });
  return best;
}

function unlockedFromBest(best) {
  var unlocked = {};
  LEVELS.forEach(function (level, index) {
    unlocked[level.id] = index === 0 || best[LEVELS[index - 1].id] > 0;
  });
  return unlocked;
}

function rotateDeck(deck, offset) {
  deck = deck.slice();
  offset = ((Math.floor(number(offset, 0)) % deck.length) + deck.length) % deck.length;
  return deck.slice(offset).concat(deck.slice(0, offset));
}

function currentLevel(state) {
  return LEVELS[clamp(Math.floor(number(state && state.levelIndex, 0)), 0, LEVELS.length - 1)];
}

function currentIntent(state) {
  var level = currentLevel(state);
  return level.intents[state.intentIndex % level.intents.length];
}

function drawCards(state, count) {
  state = clone(state);
  count = Math.max(0, Math.floor(number(count, 0)));
  while (count > 0 && state.hand.length < HAND_LIMIT) {
    if (!state.drawPile.length) {
      state.drawPile = state.discard.slice().reverse();
      state.discard = [];
      if (!state.drawPile.length) break;
    }
    state.hand.push(state.drawPile.shift());
    count -= 1;
  }
  return state;
}

function startLevel(levelIndex, best, carryHp) {
  best = sanitizeBest(best);
  var unlocked = unlockedFromBest(best);
  levelIndex = clamp(Math.floor(number(levelIndex, 0)), 0, LEVELS.length - 1);
  if (!unlocked[LEVELS[levelIndex].id]) levelIndex = 0;
  var level = LEVELS[levelIndex];
  var state = {
    levelIndex: levelIndex,
    phase: "playing",
    turn: 1,
    playerHp: clamp(Math.floor(number(carryHp, MAX_PLAYER_HP)), 1, MAX_PLAYER_HP),
    maxHp: MAX_PLAYER_HP,
    energy: 3,
    block: 0,
    enemyHp: level.hp,
    enemyBlock: 0,
    intentIndex: 0,
    deck: STARTER_DECK.slice(),
    drawPile: rotateDeck(STARTER_DECK, levelIndex),
    discard: [],
    hand: [],
    score: 0,
    best: best,
    unlocked: unlocked,
    message: "Draft a clean turn"
  };
  return drawCards(state, HAND_LIMIT);
}

function finishBattle(state) {
  state.phase = "won";
  state.enemyHp = 0;
  state.enemyBlock = 0;
  state.hand = [];
  var levelId = LEVELS[state.levelIndex].id;
  var clearScore = state.score + state.playerHp * 12 + state.turn * 3;
  if (clearScore > state.best[levelId]) state.best[levelId] = clearScore;
  state.score = clearScore;
  state.unlocked = unlockedFromBest(state.best);
  state.message = "Battle secured";
  return state;
}

function loseBattle(state) {
  state.phase = "lost";
  state.playerHp = 0;
  state.hand = [];
  state.message = "Line broken";
  return state;
}

function sanitizeState(input) {
  if (!input || typeof input !== "object") return startLevel(0);
  var best = sanitizeBest(input.best);
  var levelIndex = clamp(Math.floor(number(input.levelIndex, 0)), 0, LEVELS.length - 1);
  var level = LEVELS[levelIndex];
  var state = {
    levelIndex: levelIndex,
    phase: input.phase === "won" || input.phase === "lost" || input.phase === "playing" ? input.phase : "playing",
    turn: clamp(Math.floor(number(input.turn, 1)), 1, 99),
    playerHp: clamp(Math.floor(number(input.playerHp, MAX_PLAYER_HP)), 0, MAX_PLAYER_HP),
    maxHp: MAX_PLAYER_HP,
    energy: clamp(Math.floor(number(input.energy, 3)), 0, 9),
    block: clamp(Math.floor(number(input.block, 0)), 0, 99),
    enemyHp: clamp(Math.floor(number(input.enemyHp, level.hp)), 0, level.hp),
    enemyBlock: clamp(Math.floor(number(input.enemyBlock, 0)), 0, 99),
    intentIndex: clamp(Math.floor(number(input.intentIndex, 0)), 0, 99),
    deck: cleanDeck(input.deck, STARTER_DECK),
    drawPile: cleanDeck(input.drawPile, []),
    discard: cleanDeck(input.discard, []),
    hand: cleanDeck(input.hand, []).slice(0, HAND_LIMIT),
    score: Math.max(0, Math.floor(number(input.score, 0))),
    best: best,
    unlocked: unlockedFromBest(best),
    message: typeof input.message === "string" ? input.message.slice(0, 48) : "Draft a clean turn"
  };
  if (state.phase === "playing" && state.enemyHp <= 0) return finishBattle(state);
  if (state.phase === "playing" && state.playerHp <= 0) return loseBattle(state);
  return state;
}

function dealDamage(state, amount) {
  amount = Math.max(0, Math.floor(number(amount, 0)));
  var absorbed = Math.min(state.enemyBlock, amount);
  state.enemyBlock -= absorbed;
  amount -= absorbed;
  state.enemyHp = Math.max(0, state.enemyHp - amount);
  return amount;
}

function takeDamage(state, amount) {
  amount = Math.max(0, Math.floor(number(amount, 0)));
  var absorbed = Math.min(state.block, amount);
  state.block -= absorbed;
  amount -= absorbed;
  state.playerHp = Math.max(0, state.playerHp - amount);
  return amount;
}

function playCard(state, handIndex) {
  state = sanitizeState(state);
  if (state.phase !== "playing") return state;
  handIndex = Math.floor(number(handIndex, -1));
  if (handIndex < 0 || handIndex >= state.hand.length) return state;
  var id = state.hand[handIndex];
  var played = card(id);
  if (state.energy < played.cost) {
    state.message = "Not enough energy";
    return state;
  }
  state.hand.splice(handIndex, 1);
  state.energy -= played.cost;
  state.energy = clamp(state.energy + played.energy, 0, 9);
  state.block += played.block;
  var damageDone = dealDamage(state, played.damage);
  state.score += damageDone * 10 + played.block * 4 + played.energy * 8;
  state.discard.push(id);
  if (played.draw) state = drawCards(state, played.draw);
  state.message = played.name + " resolved";
  if (state.enemyHp <= 0) return finishBattle(state);
  return state;
}

function endTurn(state) {
  state = sanitizeState(state);
  if (state.phase !== "playing") return state;
  var intent = currentIntent(state);
  state.enemyBlock += intent.shield || 0;
  var damageTaken = takeDamage(state, intent.damage || 0);
  state.score += Math.max(0, state.block) * 2;
  if (state.playerHp <= 0) return loseBattle(state);
  state.discard = state.discard.concat(state.hand);
  state.hand = [];
  state.block = 0;
  state.energy = 3;
  state.turn += 1;
  state.intentIndex += 1;
  state = drawCards(state, HAND_LIMIT);
  state.message = damageTaken ? "Took " + damageTaken + " damage" : "Blocked the intent";
  return state;
}

function resetLevel(state) {
  state = sanitizeState(state);
  return startLevel(state.levelIndex, state.best, MAX_PLAYER_HP);
}

function nextLevel(state) {
  state = sanitizeState(state);
  if (state.phase !== "won") return state;
  var next = (state.levelIndex + 1) % LEVELS.length;
  return startLevel(next, state.best, Math.min(MAX_PLAYER_HP, state.playerHp + 8));
}

function applySolution(state) {
  state = sanitizeState(state);
  var guard = 0;
  while (state.phase === "playing" && guard < 30) {
    var played = false;
    for (var i = state.hand.length - 1; i >= 0; i -= 1) {
      var info = card(state.hand[i]);
      if (state.energy >= info.cost && (info.damage || info.energy || state.block < currentIntent(state).damage)) {
        state = playCard(state, i);
        played = true;
        if (state.phase !== "playing") break;
      }
    }
    if (state.phase === "playing") {
      if (!played && state.energy > 0) {
        for (var j = state.hand.length - 1; j >= 0; j -= 1) {
          if (state.energy >= card(state.hand[j]).cost) {
            state = playCard(state, j);
            break;
          }
        }
      }
      state = endTurn(state);
    }
    guard += 1;
  }
  return state;
}

module.exports = {
  HAND_LIMIT: HAND_LIMIT,
  MAX_PLAYER_HP: MAX_PLAYER_HP,
  CARDS: CARDS,
  LEVELS: LEVELS,
  STARTER_DECK: STARTER_DECK,
  card: card,
  currentLevel: currentLevel,
  currentIntent: currentIntent,
  drawCards: drawCards,
  startLevel: startLevel,
  sanitizeState: sanitizeState,
  sanitizeBest: sanitizeBest,
  playCard: playCard,
  endTurn: endTurn,
  resetLevel: resetLevel,
  nextLevel: nextLevel,
  applySolution: applySolution,
  clone: clone
};
