const assert = require("assert");
const Engine = require("../js/engine.js");

let room = null;
Engine.setBroadcaster((r) => {
  room = r;
});

function view(pid) {
  return Engine.publicView(room, pid);
}

function freshRoom(names) {
  const host = Engine.createRoom(names[0]);
  const code = host.room.code;
  const pids = [host.playerId];
  for (let i = 1; i < names.length; i++) {
    const j = Engine.joinRoom(code, names[i]);
    assert.ok(j.playerId, "join " + names[i]);
    pids.push(j.playerId);
  }
  return { code, pids };
}

/* ================= مين الجاسوس؟ ================= */
(function testSpy() {
  const { code, pids } = freshRoom(["أحمد", "سارة", "كريم"]);
  Engine.selectGame(code, pids[0], "spy");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "spy_show");

  const spyId = pids.find((p) => view(p).game.isSpy);
  assert.ok(spyId, "Spy identified");

  pids.forEach((p) => Engine.spyReady(code, p));
  assert.strictEqual(room.phase, "spy_clues");

  pids.forEach((p, i) => Engine.spyClue(code, p, "تلميح" + i));
  assert.strictEqual(room.phase, "spy_vote");

  const wrongTarget = pids.find((p) => p !== spyId);
  pids.forEach((p) => Engine.spyVote(code, p, p === spyId ? wrongTarget : spyId));
  assert.strictEqual(room.phase, "spy_result");

  const result = view(pids[0]).game.result;
  assert.strictEqual(result.spyId, spyId, "Spy revealed");
  assert.strictEqual(result.caught, true, "Spy caught");
  assert.ok(view(spyId).game.word.length > 0, "Word revealed");

  Engine.discard(code);
  console.log("PASS: spy (3 players, ready→clues→vote→caught)");
})();

/* ================= كمل القصة ================= */
(function testStory() {
  const { code, pids } = freshRoom(["منى", "علي", "هدى"]);
  Engine.selectGame(code, pids[0], "story");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "story_write");

  for (let i = 0; i < pids.length; i++) {
    const writer = view(pids[0]).game.currentWriterId;
    assert.ok(writer, "Current writer exists");
    const prev = view(writer).game.prevText;
    assert.ok(prev.length > 0, "Previous line visible");
    Engine.storyLine(code, writer, "سطر رقم " + (i + 1));
  }

  assert.strictEqual(room.phase, "story_vote", "Moved to story vote");
  const chain = view(pids[0]).game.chain;
  assert.strictEqual(chain.length, 3, "Three lines in chain");

  // كل واحد يصوّت لأول سطر مش بتاعه
  pids.forEach((p) => {
    const idx = chain.findIndex((l) => l.playerId !== p);
    Engine.storyVote(code, p, idx);
  });

  assert.strictEqual(room.phase, "story_result");
  const winner = view(pids[0]).game.result.winnerIndex;
  assert.ok(winner >= 0, "Winner line selected");

  Engine.discard(code);
  console.log("PASS: story (3 players, chain, vote, winner)");
})();

/* ================= تلميح واحد ================= */
(function testOneClue() {
  const { code, pids } = freshRoom(["ليلى", "يوسف", "نور"]);
  Engine.selectGame(code, pids[0], "one_clue");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "clue_write");

  const guesser = view(pids[0]).game.guesserId;
  const writers = pids.filter((p) => p !== guesser);
  const word = view(writers[0]).game.word;
  assert.ok(word.length > 0, "Writers see the secret word");

  Engine.clueSubmit(code, writers[0], "تلميح أول");
  Engine.clueSubmit(code, writers[1], "تلميح تاني");
  assert.strictEqual(room.phase, "clue_guess");

  const clues = view(guesser).game.clues;
  assert.strictEqual(clues.length, 2);
  assert.ok(view(guesser).game.word === "" || view(guesser).game.word === word);

  Engine.clueGuess(code, guesser, word);
  assert.strictEqual(room.phase, "clue_result");

  const res = view(guesser).game.result;
  assert.strictEqual(res.correct, true, "Guesser correct");
  assert.strictEqual(view(guesser).game.word, word, "Word revealed at result");

  Engine.discard(code);
  console.log("PASS: one_clue (guesser/writers, clue reveal, correct guess)");
})();

/* ================= أسرع إجابة ================= */
(function testCategories() {
  const { code, pids } = freshRoom(["ريم", "خالد", "سامي"]);
  Engine.selectGame(code, pids[0], "categories");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "cat_fill");

  const letter = view(pids[0]).game.letter;
  const cats = view(pids[0]).game.categories;

  // إجابتين متطابقتين (تلميح مكرر) + واحدة مختلفة
  const mk = (first, second) => {
    const o = {};
    o[cats[0]] = first;
    o[cats[1]] = second;
    return o;
  };

  const r1 = Engine.catSubmit(code, pids[0], mk(letter + "حمد", letter + "غرب"));
  assert.strictEqual(r1.ok, true, "First submit accepted");
  Engine.catSubmit(code, pids[1], mk(letter + "حمد", letter + "شرق"));
  Engine.catSubmit(code, pids[2], mk(letter + "مير", letter + "غرب"));

  assert.strictEqual(room.phase, "cat_score", "Scoring started");

  const scored = view(pids[0]).game.scored;
  assert.ok(scored[pids[0]], "Scores exist");
  assert.strictEqual(scored[pids[0]][cats[0]].duplicate, true, "Duplicate marked");
  assert.strictEqual(scored[pids[0]][cats[0]].points, 1, "Duplicate = 1 point");
  assert.strictEqual(scored[pids[2]][cats[0]].points, 2, "Unique = 2 points");

  // إجابة لا تبدأ بالحرف يتم رفضها
  const bad = {};
  bad[cats[0]] = "ززز";
  const r2 = Engine.catSubmit(code, pids[0], bad);
  assert.ok(r2.error, "Wrong letter rejected");

  Engine.discard(code);
  console.log("PASS: categories (letter validation, duplicates, unique scoring)");
})();

console.log("\nALL PHASE 2 GAMES TESTS PASSED");
process.exit(0);
