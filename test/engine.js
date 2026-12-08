const assert = require("assert");
const Engine = require("../js/engine.js");

let lastBroadcast = null;
Engine.setBroadcaster((room) => {
  lastBroadcast = room;
});

// 1) إنشاء غرفة + انضمام لاعب ثانٍ (أقل عدد 2)
const c = Engine.createRoom("أحمد");
assert.ok(c.room && c.playerId, "Host room created");
const code = c.room.code;

const j = Engine.joinRoom(code, "سارة");
assert.ok(j.playerId, "Second player joined");

// 2) بدء اللعبة
const st = Engine.startGame(code, c.playerId);
assert.strictEqual(st.ok, true, "Game started with 2 players");
assert.strictEqual(lastBroadcast.phase, "pick", "Phase is pick");

const drawerId = lastBroadcast.currentDrawerId;
const guesserId = drawerId === c.playerId ? j.playerId : c.playerId;

// 3) اختيار كلمة
const word = lastBroadcast.wordOptions[1];
const pk = Engine.pickWord(code, drawerId, word);
assert.strictEqual(pk.ok, true);
assert.strictEqual(lastBroadcast.phase, "draw");

// 4) رسم وإنهاء الرسم
Engine.syncDrawing(code, drawerId, [{ type: "stroke", color: "#000", size: 6, points: [[10, 10], [50, 50]] }]);
const fn = Engine.finishDrawing(code, drawerId);
assert.strictEqual(fn.ok, true);
assert.strictEqual(lastBroadcast.phase, "guess");

// 5) تخمين خاطئ ثم تخمين صحيح (مع اختبار تطبيع الهمزات)
const gWrong = Engine.submitGuess(code, guesserId, "كلمة غلط");
assert.strictEqual(gWrong.correct, false);

const normalizedVariant = word.replace(/ة/g, "ه").replace(/[أإآ]/g, "ا");
const gRight = Engine.submitGuess(code, guesserId, normalizedVariant);
assert.strictEqual(gRight.correct, true);

// 6) التحقق من النقاط (+1 للرسام و+1 للخمّان)
const drawerObj = lastBroadcast.players.find((p) => p.id === drawerId);
const guesserObj = lastBroadcast.players.find((p) => p.id === guesserId);
assert.strictEqual(drawerObj.score, 1, "Drawer got +1 point");
assert.strictEqual(guesserObj.score, 1, "Guesser got +1 point");

Engine.discard(code);
console.log("ENGINE TEST PASSED (draw_guess 2 players, normalization, scoring)");
process.exit(0);
