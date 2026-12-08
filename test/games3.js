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

function scoreOf(pid) {
  const p = room.players.find((x) => x.id === pid);
  return p ? p.score : 0;
}

/* ================= حقيقة وكذبة ================= */
(function testTwoTruths() {
  const { code, pids } = freshRoom(["أحمد", "سارة", "كريم"]);
  Engine.selectGame(code, pids[0], "two_truths");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "tt_write");

  pids.forEach((p, i) => {
    const r = Engine.ttSubmit(code, p, {
      statements: ["جملة " + i + "-1", "جملة " + i + "-2", "جملة " + i + "-3"],
      lieIndex: 1,
    });
    assert.strictEqual(r.ok, true, "tt submit " + i);
  });
  assert.strictEqual(room.phase, "tt_vote", "moved to vote");

  const entries = view(pids[0]).game.entries;
  assert.strictEqual(entries.length, 3);
  entries.forEach((e) => {
    assert.strictEqual(e.statements.length, 3);
    assert.ok(!e.isMine || e.playerId === pids[0]);
  });

  // الكل يصوّت للكذبة الصح عند الباقي
  pids.forEach((voter) => {
    entries
      .filter((e) => e.playerId !== voter)
      .forEach((e) => {
        Engine.ttVote(code, voter, e.playerId, 1);
      });
  });

  assert.strictEqual(room.phase, "tt_result", "moved to result");
  const result = view(pids[0]).game.result;
  assert.strictEqual(result.length, 3);
  result.forEach((e) => assert.strictEqual(e.lieIndex, 1));

  // كل لاعب خمّن كذبتين صح → +2
  pids.forEach((p) => assert.strictEqual(scoreOf(p), 2, "two truths score"));

  // رفض التصويت لنفسك
  const bad = Engine.ttVote(code, pids[0], pids[0], 0);
  assert.ok(bad.error);

  Engine.discard(code);
  console.log("PASS: two_truths (submit → vote → result, +1 per correct, self vote blocked)");
})();

/* ================= الصحفي الساخر ================= */
(function testHeadline() {
  const { code, pids } = freshRoom(["منى", "علي", "هدى"]);
  Engine.selectGame(code, pids[0], "headline");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "hl_write");

  const prompt = view(pids[0]).game.prompt;
  assert.ok(prompt && prompt.length > 10, "prompt exists");

  pids.forEach((p, i) => {
    assert.strictEqual(Engine.hlSubmit(code, p, "مانشيت رقم " + i).ok, true);
  });
  assert.strictEqual(room.phase, "hl_vote");

  const entries = view(pids[0]).game.entries;
  assert.strictEqual(entries.length, 3);

  const self = Engine.hlVote(code, pids[0], 0);
  assert.ok(self.error, "self vote blocked");

  // كل واحد يصوّت للي بعده → الأصوات 1،1،1 → أول واحد بياخد أعلى = فوز واحد بس
  pids.forEach((p, i) => {
    const target = (i + 1) % pids.length;
    Engine.hlVote(code, p, target);
  });

  assert.strictEqual(room.phase, "hl_result");
  const res = view(pids[0]).game.result;
  assert.ok(res && res.winnerIndex !== null, "winner selected");
  const winnerId = room.gs.entries[res.winnerIndex].playerId;
  assert.strictEqual(scoreOf(winnerId), 2, "+2 for funniest headline");

  Engine.discard(code);
  console.log("PASS: headline (prompt, submit, self-vote blocked, winner +2)");
})();

/* ================= احكي بالإيموجي ================= */
(function testEmoji() {
  const { code, pids } = freshRoom(["ليلى", "يوسف", "نور"]);
  Engine.selectGame(code, pids[0], "emoji_story");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "emoji_write");

  pids.forEach((p, i) => {
    const myWord = view(p).game.myWord;
    assert.ok(myWord, "player sees own word");
    assert.strictEqual(Engine.emojiSubmit(code, p, "😀😀😀").ok, true, "emoji submit " + i);
  });
  assert.strictEqual(room.phase, "emoji_guess");

  const total = view(pids[0]).game.total;
  assert.strictEqual(total, 3);

  for (let step = 0; step < total; step++) {
    assert.strictEqual(room.phase, "emoji_guess");
    const authorPid = pids.find((p) => view(p).game.isAuthor);
    assert.ok(authorPid, "author identified at step " + step);
    const word = view(authorPid).game.myWord;
    assert.ok(word, "author word at step " + step);

    const guessers = pids.filter((p) => p !== authorPid);
    const wrong = Engine.emojiGuess(code, authorPid, word);
    assert.ok(wrong.error, "author can't guess");

    guessers.forEach((g) => {
      assert.strictEqual(Engine.emojiGuess(code, g, word).ok, true, "guess " + step);
    });
  }

  assert.ok(view(pids[0]).game.log.length === 0 || room.phase === "emoji_result", "log filled");
  assert.strictEqual(room.phase, "emoji_result", "emoji result reached");

  const log = view(pids[0]).game.log;
  assert.strictEqual(log.length, 3);
  log.forEach((item) => {
    assert.strictEqual(item.correctCount, 2, "both others guessed");
  });

  // كل لاعب: +2 كخمّان مرتين + 2 كصاحب إيموجي (اتخمّن صح مرتين) = 6
  pids.forEach((p) => assert.strictEqual(scoreOf(p), 6, "emoji score"));

  Engine.discard(code);
  console.log("PASS: emoji_story (own word, guess cycle, author blocked, scoring)");
})();

/* ================= الرسم التتابعي ================= */
(function testChain() {
  const { code, pids } = freshRoom(["ريم", "خالد", "سامي"]);
  Engine.selectGame(code, pids[0], "chain_draw");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "chain_draw");

  const ops1 = [{ type: "stroke", color: "#000000", size: 6, points: [[20, 20], [60, 60]] }];
  const ops2 = ops1.concat([{ type: "stroke", color: "#8c2d19", size: 6, points: [[100, 40], [140, 90]] }]);

  for (let step = 0; step < 3; step++) {
    assert.strictEqual(room.phase, "chain_draw");
    const drawer = pids.find((p) => view(p).game.isMyTurn);
    assert.ok(drawer, "drawer at step " + step);
    assert.strictEqual(view(drawer).game.step, step + 1);

    const notDrawer = pids.find((p) => p !== drawer);
    const deny = Engine.chainFinish(code, notDrawer, ops1);
    assert.ok(deny.error, "non-drawer rejected");

    const ops = step === 0 ? ops1 : ops2;
    assert.strictEqual(Engine.chainSync(code, drawer, ops).ok, true);
    assert.deepStrictEqual(room.ops, ops, "ops persisted between turns");
    assert.strictEqual(Engine.chainFinish(code, drawer, ops).ok, true);
  }

  assert.strictEqual(room.phase, "chain_result", "chain result reached");
  const g = view(pids[0]).game;
  assert.strictEqual(g.snapshots.length, 3, "three snapshots");
  assert.strictEqual(g.snapshots[2].ops.length, 2, "cumulative strokes");
  pids.forEach((p) => assert.strictEqual(scoreOf(p), 1, "+1 per drawer"));

  Engine.discard(code);
  console.log("PASS: chain_draw (turn order, persisted strokes, snapshots, +1 each)");
})();

/* ================= مين يعرف أكتر؟ ================= */
(function testAuction() {
  const { code, pids } = freshRoom(["نور", "مازن", "سلمى"]);
  Engine.selectGame(code, pids[0], "auction");
  assert.strictEqual(Engine.startGame(code, pids[0]).ok, true);
  assert.strictEqual(room.phase, "auction_bid");

  assert.ok(view(pids[0]).game.question.length > 5, "question exists");

  Engine.auctionBid(code, pids[0], 2);
  Engine.auctionBid(code, pids[1], 5);
  assert.strictEqual(room.phase, "auction_bid", "waits for last bid");
  Engine.auctionBid(code, pids[2], 3);

  assert.strictEqual(room.phase, "auction_answer", "resolved");
  assert.strictEqual(view(pids[0]).game.winnerId, pids[1]);
  assert.strictEqual(view(pids[1]).game.winningBid, 5);

  const deny = Engine.auctionAnswer(code, pids[0], "مصر، السعودية");
  assert.ok(deny.error, "non-winner rejected");

  const answer = "مصر، السعودية، المغرب، تونس، ليبيا، مصر";
  assert.strictEqual(Engine.auctionAnswer(code, pids[1], answer).ok, true);
  assert.strictEqual(room.phase, "auction_result");

  const r = view(pids[0]).game.result;
  assert.strictEqual(r.count, 5, "duplicates removed");
  assert.strictEqual(r.points, 5, "points capped by bid");
  assert.strictEqual(scoreOf(pids[1]), 5, "winner score");

  Engine.discard(code);
  console.log("PASS: auction (bids, winner, duplicate removal, bid cap)");
})();

console.log("\nALL PHASE 3 GAMES TESTS PASSED");
process.exit(0);
