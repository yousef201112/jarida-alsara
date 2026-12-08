/* engine.js — محرك الغرف والألعاب الجماعية (5 ألعاب) */

(function (global) {
  "use strict";

  const GAMES_CATALOG = [
    { id: "draw_guess", title: "ارسم وخمّن", desc: "كلمة سرية ترسمها والباقي يتوقعها (+1 للخمان و+1 للرسام)", ready: true },
    { id: "spy", title: "مين الجاسوس؟", desc: "الكل معاه كلمة إلا واحد معاه كلمة تانية — كشفوه بالتصويت", ready: true },
    { id: "story", title: "كمل القصة", desc: "كل واحد يكتب سطر ويشوف آخر سطر بس!", ready: true },
    { id: "one_clue", title: "تلميح واحد", desc: "تلميح من كلمة واحدة (المتشابه بيتلغي)", ready: true },
    { id: "categories", title: "أسرع إجابة", desc: "حرف عشوائي و4 خانات — أتوبيس كومبليت", ready: true },
    { id: "two_truths", title: "حقيقة وكذبة", desc: "جملتين صح وواحدة كذبة — فين الكذبة؟", ready: true },
    { id: "headline", title: "الصحفي الساخر", desc: "كمّل مانشيت الخبر وصوّتوا لأضحك عنوان", ready: true },
    { id: "emoji_story", title: "احكي بالإيموجي", desc: "اشرح فيلم أو مثل بـ 5 إيموجي بس", ready: true },
    { id: "chain_draw", title: "الرسم التتابعي", desc: "واحد يرسم النص الأول والتاني يكمل عليها", ready: true },
    { id: "auction", title: "مين يعرف أكتر؟", desc: "زايد على عدد الإجابات ونفذ في 20 ثانية", ready: true },
  ];

  const WORDS_BANK = [
    "قطة", "شمسية", "قطار", "بطيخة", "صاروخ", "ساعة", "طيارة", "جمل",
    "منارة", "كاميرا", "دراجة", "شجرة", "مفتاح", "نظارة", "سمكة", "بركان",
    "تلفزيون", "كرسي", "فانوس", "سفينة", "بطريق", "صاروخ ورقي", "قلم رصاص", "مظلة",
    "تاج", "كعكة", "غواصة", "بالون", "مقص", "أخطبوط", "إشارة مرور", "خيمة",
    "نحلة", "تمساح", "حذاء", "كتاب", "بصلة", "مروحة", "دب", "هرم",
  ];

  const SPY_PAIRS = [
    { civ: "شاي", spy: "قهوة" },
    { civ: "قطار", spy: "أتوبيس" },
    { civ: "قمر", spy: "شمس" },
    { civ: "بحر", spy: "نهر" },
    { civ: "مدرسة", spy: "جامعة" },
    { civ: "تليفون", spy: "راديو" },
    { civ: "ملعب", spy: "صالة رياضية" },
    { civ: "دجاجة", spy: "بطة" },
    { civ: "مفتاح", spy: "قفل" },
    { civ: "شتاء", spy: "خريف" },
  ];

  const CATS = ["اسم", "بلد", "حيوان", "أكل"];
  const CAT_LETTERS = ["ا", "ب", "ت", "ج", "ح", "خ", "د", "ر", "س", "ش", "ص", "ط", "ع", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي"];

  const HEADLINE_PROMPTS = [
    "عاجل: سكان الحارة استيقظوا على فيل نايم في المصعد",
    "غريب: طالب يكتشف أن جدته كانت بطلة مصارعة",
    "عاجل: القطط تعلن إضراباً عن النوم على السطوح",
    "مفاجأة: بائع الكشري خد جايزة نوبل في الكيمياء",
    "عاجل: المدرسة تعلن أن الواجب المنزلي اختياري للأبد",
    "غريب: الراجل اللي كان بيقول «أنا مش زعلان» طلع زعلان",
  ];

  const EMOJI_WORDS = [
    "تايتانيك", "سبايدرمان", "الأسد الملك", "البحث عن نيمو", "علاء الدين",
    "حرب النجوم", "شريك", "ماتريكس", "أفنجرز", "قطة وكلب", "فروزن", "باتمان",
  ];

  const CHAIN_PROMPTS = [
    "قطة بتلعب كرة قدم", "راجل بيطير بالبالون", "سمكة بتشرب شاي",
    "مدينة فوق السحاب", "روبوت بيطبخ مكرونة", "عصفور بيلعب بلايستيشن",
  ];

  const AUCTION_QUESTIONS = [
    "اذكر أكبر عدد من الدول العربية",
    "اذكر أكبر عدد من الأكلات الشعبية",
    "اذكر أكبر عدد من الحيوانات البحرية",
    "اذكر أكبر عدد من ماركات العربيات",
    "اذكر أكبر عدد من أفلام الكرتون",
    "اذكر أكبر عدد من أسماء الأولاد",
  ];

  const STORY_SEED = "كان يا ما كان، في حارة صغيرة، حصلت حكاية غريبة ما يعرفش سرها غير أهلها...";

  function normalizeArabic(s) {
    return String(s || "")
      .trim()
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/\s+/g, " ");
  }

  function stripAl(s) {
    const n = normalizeArabic(s);
    return n.replace(/^ال/, "");
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function pickThreeWords(used) {
    const pool = WORDS_BANK.filter((w) => !used.has(w));
    const src = pool.length >= 3 ? pool : WORDS_BANK;
    return shuffle(src).slice(0, 3);
  }

  const rooms = new Map();
  let onBroadcast = null;

  function setBroadcaster(fn) {
    onBroadcast = fn;
  }

  function genCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let c = "";
    do {
      c = "";
      for (let i = 0; i < 4; i++) c += chars[Math.floor(Math.random() * chars.length)];
    } while (rooms.has(c));
    return c;
  }

  function broadcast(room) {
    if (typeof onBroadcast === "function") onBroadcast(room);
  }

  function connected(room) {
    return room.players.filter((p) => p.connected);
  }

  function clearTimers(room) {
    if (room._timer) {
      clearTimeout(room._timer);
      room._timer = null;
    }
  }

  function startTimer(room, ms, fn) {
    clearTimers(room);
    room.phaseEndsAt = Date.now() + ms;
    room._timer = setTimeout(() => {
      room._timer = null;
      fn();
    }, ms);
  }

  function createRoom(hostName) {
    const clean = String(hostName || "").trim().slice(0, 20);
    if (!clean) return { error: "اكتب اسمك الأول" };
    const code = genCode();
    const hostId = "p_" + Math.random().toString(36).slice(2, 9);
    const room = {
      code,
      hostId,
      gameId: "draw_guess",
      phase: "lobby",
      players: [{ id: hostId, name: clean, score: 0, connected: true }],
      usedWords: new Set(),
      drawOrder: [],
      turnIndex: 0,
      currentDrawerId: null,
      wordOptions: [],
      secretWord: "",
      ops: [],
      guesses: [],
      correctIds: [],
      gs: {},
      round: 1,
      phaseEndsAt: 0,
      _timer: null,
    };
    rooms.set(code, room);
    return { room, playerId: hostId };
  }

  function joinRoom(code, name) {
    const c = String(code || "").trim().toUpperCase();
    const clean = String(name || "").trim().slice(0, 20);
    const room = rooms.get(c);
    if (!room) return { error: "الغرفة مش موجودة — تأكد من الكود" };
    if (!clean) return { error: "اكتب اسمك الأول" };
    if (room.players.length >= 8) return { error: "الغرفة اكتملت (الحد الأقصى 8 لاعبين)" };
    if (room.players.some((p) => p.name === clean)) {
      return { error: "الاسم ده موجود في الغرفة — اختار اسم تاني" };
    }
    const pid = "p_" + Math.random().toString(36).slice(2, 9);
    room.players.push({ id: pid, name: clean, score: 0, connected: true });
    return { room, playerId: pid };
  }

  function setConnected(code, pid, val) {
    const room = rooms.get(code);
    if (!room) return null;
    const p = room.players.find((x) => x.id === pid);
    if (p) p.connected = !!val;
    return room;
  }

  function selectGame(code, pid, gameId) {
    const room = rooms.get(code);
    if (!room) return { error: "الغرفة غير موجودة" };
    if (room.hostId !== pid) return { error: "صانع الغرفة فقط يقدر يختار اللعبة" };
    if (room.phase !== "lobby") return { error: "مش وقت تغيير اللعبة دلوقتي" };
    const g = GAMES_CATALOG.find((x) => x.id === gameId);
    if (!g) return { error: "لعبة غير معروفة" };
    if (!g.ready) return { error: "اللعبة دي هتتفتح في المرحلة الجاية" };
    room.gameId = g.id;
    broadcast(room);
    return { ok: true };
  }

  /* ======================= ارسم وخمّن ======================= */

  function beginTurn(room) {
    clearTimers(room);
    if (room.turnIndex >= room.drawOrder.length) {
      room.phase = "results";
      room.phaseEndsAt = 0;
      broadcast(room);
      return;
    }
    room.currentDrawerId = room.drawOrder[room.turnIndex];
    room.wordOptions = pickThreeWords(room.usedWords);
    room.secretWord = "";
    room.ops = [];
    room.guesses = [];
    room.correctIds = [];
    room.phase = "pick";
    startTimer(room, 12000, () => {
      if (room.phase === "pick") applyPickWord(room, room.wordOptions[0]);
    });
    broadcast(room);
  }

  function applyPickWord(room, word) {
    room.secretWord = word;
    room.usedWords.add(word);
    room.phase = "draw";
    startTimer(room, 60000, () => {
      if (room.phase === "draw") enterGuessPhase(room);
    });
    broadcast(room);
  }

  function enterGuessPhase(room) {
    clearTimers(room);
    room.phase = "guess";
    startTimer(room, 35000, () => {
      if (room.phase === "guess") enterRevealPhase(room);
    });
    broadcast(room);
  }

  function enterRevealPhase(room) {
    clearTimers(room);
    room.phase = "reveal";
    startTimer(room, 4500, () => {
      if (room.phase === "reveal") {
        room.turnIndex += 1;
        beginTurn(room);
      }
    });
    broadcast(room);
  }

  function pickWord(code, pid, word) {
    const room = rooms.get(code);
    if (!room || room.phase !== "pick") return { error: "مش وقت اختيار الكلمة" };
    if (room.currentDrawerId !== pid) return { error: "مش دورك تختار" };
    if (!room.wordOptions.includes(word)) return { error: "اختار من الكلمات المعروضة" };
    applyPickWord(room, word);
    return { ok: true };
  }

  function syncDrawing(code, pid, ops) {
    const room = rooms.get(code);
    if (!room || room.phase !== "draw") return { error: "انتهى وقت الرسم" };
    if (room.currentDrawerId !== pid) return { error: "مش دورك ترسم" };
    room.ops = Array.isArray(ops) ? ops.slice(0, 600) : [];
    return { ok: true };
  }

  function finishDrawing(code, pid, ops) {
    const room = rooms.get(code);
    if (!room || room.phase !== "draw") return { error: "مش وقت الرسم" };
    if (room.currentDrawerId !== pid) return { error: "مش دورك" };
    if (Array.isArray(ops)) room.ops = ops.slice(0, 600);
    enterGuessPhase(room);
    return { ok: true };
  }

  function submitGuess(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "guess") return { error: "التخمين مش متاح دلوقتي" };
    if (room.currentDrawerId === pid) return { error: "الرسام مش بيخمن" };
    if (room.correctIds.includes(pid)) return { error: "إنت جاوبت صح خلاص!" };
    const player = room.players.find((p) => p.id === pid);
    if (!player) return { error: "لاعب غير معروف" };

    const raw = String(text || "").trim().slice(0, 60);
    if (!raw) return { error: "اكتب توقعك الأول" };

    if (normalizeArabic(raw) === normalizeArabic(room.secretWord)) {
      room.correctIds.push(pid);
      player.score += 1;
      const drawer = room.players.find((p) => p.id === room.currentDrawerId);
      if (drawer) drawer.score += 1;
      room.guesses.push({ playerId: pid, name: player.name, text: "✅ خمن الكلمة صح!", correct: true });

      const guessers = connected(room).filter((p) => p.id !== room.currentDrawerId).length;
      if (room.correctIds.length >= guessers) enterRevealPhase(room);
      else broadcast(room);
      return { ok: true, correct: true };
    }

    room.guesses.push({ playerId: pid, name: player.name, text: raw, correct: false });
    if (room.guesses.length > 30) room.guesses.shift();
    broadcast(room);
    return { ok: true, correct: false };
  }

  /* ======================= مين الجاسوس؟ ======================= */

  function setupSpy(room) {
    const pair = SPY_PAIRS[Math.floor(Math.random() * SPY_PAIRS.length)];
    const active = connected(room);
    const spyId = active[Math.floor(Math.random() * active.length)].id;
    room.gs = {
      spyId,
      word: pair.civ,
      spyWord: pair.spy,
      ready: {},
      clues: [],
      votes: {},
    };
    room.phase = "spy_show";
    room.phaseEndsAt = 0;
    broadcast(room);
  }

  function spyReady(code, pid) {
    const room = rooms.get(code);
    if (!room || room.gameId !== "spy" || room.phase !== "spy_show") return { error: "مش وقتها" };
    room.gs.ready[pid] = true;
    const active = connected(room);
    if (active.every((p) => room.gs.ready[p.id])) {
      room.phase = "spy_clues";
      startTimer(room, 70000, () => {
        if (room.phase === "spy_clues") toSpyVote(room);
      });
    }
    broadcast(room);
    return { ok: true };
  }

  function spyClue(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "spy_clues") return { error: "مش وقت التلميح" };
    if (room.gs.clues.some((c) => c.playerId === pid)) return { error: "كتبت تلميحك خلاص" };
    const raw = String(text || "").trim().slice(0, 30);
    if (!raw) return { error: "اكتب تلميح من كلمة واحدة" };
    const p = room.players.find((x) => x.id === pid);
    if (!p) return { error: "لاعب غير معروف" };
    room.gs.clues.push({ playerId: pid, name: p.name, text: raw });

    const active = connected(room);
    if (active.every((x) => room.gs.clues.some((c) => c.playerId === x.id))) toSpyVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function toSpyVote(room) {
    clearTimers(room);
    room.phase = "spy_vote";
    room.gs.votes = {};
    room.phaseEndsAt = 0;
    startTimer(room, 40000, () => {
      if (room.phase === "spy_vote") finishSpyVote(room);
    });
    broadcast(room);
  }

  function spyVote(code, pid, targetId) {
    const room = rooms.get(code);
    if (!room || room.phase !== "spy_vote") return { error: "مش وقت التصويت" };
    if (pid === targetId) return { error: "متقدرش تصوّت لنفسك" };
    room.gs.votes[pid] = targetId;
    const active = connected(room);
    if (active.every((p) => room.gs.votes[p.id])) finishSpyVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function finishSpyVote(room) {
    clearTimers(room);
    const tally = {};
    Object.values(room.gs.votes).forEach((t) => {
      tally[t] = (tally[t] || 0) + 1;
    });
    let max = 0;
    let accused = null;
    let tie = false;
    Object.keys(tally).forEach((k) => {
      if (tally[k] > max) {
        max = tally[k];
        accused = k;
        tie = false;
      } else if (tally[k] === max) {
        tie = true;
      }
    });

    const caught = !tie && accused === room.gs.spyId;
    Object.keys(room.gs.votes).forEach((voterId) => {
      if (caught && room.gs.votes[voterId] === room.gs.spyId) {
        const p = room.players.find((x) => x.id === voterId);
        if (p) p.score += 1;
      }
    });
    if (!caught) {
      const spy = room.players.find((x) => x.id === room.gs.spyId);
      if (spy) spy.score += 2;
    }

    room.gs.result = {
      caught,
      accusedId: accused,
      spyId: room.gs.spyId,
      word: room.gs.word,
      spyWord: room.gs.spyWord,
      votes: room.gs.votes,
    };
    room.phase = "spy_result";
    startTimer(room, 9000, () => {
      if (room.phase === "spy_result") {
        room.phase = "results";
        room.phaseEndsAt = 0;
        broadcast(room);
      }
    });
    broadcast(room);
  }

  /* ======================= كمل القصة ======================= */

  function setupStory(room) {
    room.gs = {
      order: shuffle(connected(room).map((p) => p.id)),
      idx: 0,
      chain: [],
      votes: {},
      seed: STORY_SEED,
    };
    room.phase = "story_write";
    room.phaseEndsAt = 0;
    startTimer(room, 90000, () => {
      if (room.phase === "story_write") storyTimeout(room);
    });
    broadcast(room);
  }

  function storyCurrentWriter(room) {
    return room.gs.order[room.gs.idx];
  }

  function storyLine(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "story_write") return { error: "مش وقت الكتابة" };
    if (storyCurrentWriter(room) !== pid) return { error: "مش دورك في الكتابة" };
    const raw = String(text || "").trim().slice(0, 180);
    if (!raw) return { error: "اكتب سطر واحد الأول" };
    const p = room.players.find((x) => x.id === pid);
    if (!p) return { error: "لاعب غير معروف" };
    room.gs.chain.push({ playerId: pid, name: p.name, text: raw });
    room.gs.idx += 1;
    advanceStory(room);
    return { ok: true };
  }

  function storyTimeout(room) {
    const p = room.players.find((x) => x.id === storyCurrentWriter(room));
    room.gs.chain.push({
      playerId: p ? p.id : room.gs.order[room.gs.idx],
      name: p ? p.name : "؟",
      text: "… (سكت وما كتبش حاجة)",
    });
    room.gs.idx += 1;
    advanceStory(room, true);
  }

  function advanceStory(room, fromTimeout) {
    clearTimers(room);
    if (room.gs.idx >= room.gs.order.length) {
      startStoryVote(room);
      return;
    }
    room.phase = "story_write";
    startTimer(room, missingWriterLeft(room), () => {
      if (room.phase === "story_write") storyTimeout(room);
    });
    if (!fromTimeout) broadcast(room);
    else broadcast(room);
  }

  function missingWriterLeft() {
    return 90000;
  }

  function startStoryVote(room) {
    clearTimers(room);
    room.phase = "story_vote";
    room.gs.votes = {};
    startTimer(room, 45000, () => {
      if (room.phase === "story_vote") finishStoryVote(room);
    });
    broadcast(room);
  }

  function storyVote(code, pid, index) {
    const room = rooms.get(code);
    if (!room || room.phase !== "story_vote") return { error: "مش وقت التصويت" };
    const line = room.gs.chain[Number(index)];
    if (!line) return { error: "اختار سطر صحيح" };
    if (line.playerId === pid) return { error: "متقدرش تصوّت لسطرك" };
    room.gs.votes[pid] = Number(index);
    const active = connected(room);
    const voters = active.filter((p) => room.gs.chain.filter((l, i) => l.playerId !== p.id).length > 0);
    if (voters.every((p) => room.gs.votes[p.id] !== undefined)) finishStoryVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function finishStoryVote(room) {
    clearTimers(room);
    const tally = {};
    Object.values(room.gs.votes).forEach((i) => {
      tally[i] = (tally[i] || 0) + 1;
    });
    let best = null;
    let max = 0;
    Object.keys(tally).forEach((k) => {
      if (tally[k] > max) {
        max = tally[k];
        best = Number(k);
      }
    });
    if (best !== null) {
      const line = room.gs.chain[best];
      const p = room.players.find((x) => x.id === line.playerId);
      if (p) p.score += 2;
    }
    room.gs.result = { winnerIndex: best, votes: room.gs.votes };
    room.phase = "story_result";
    startTimer(room, 12000, () => {
      if (room.phase === "story_result") {
        room.phase = "results";
        room.phaseEndsAt = 0;
        broadcast(room);
      }
    });
    broadcast(room);
  }

  /* ======================= تلميح واحد ======================= */

  function setupClue(room) {
    room.gs = {
      order: shuffle(connected(room).map((p) => p.id)),
      idx: 0,
      word: "",
      clues: [],
      guesserGuess: "",
      result: null,
    };
    beginClueTurn(room);
  }

  function beginClueTurn(room) {
    clearTimers(room);
    if (room.gs.idx >= room.gs.order.length) {
      room.phase = "results";
      room.phaseEndsAt = 0;
      broadcast(room);
      return;
    }
    room.gs.word = WORDS_BANK[Math.floor(Math.random() * WORDS_BANK.length)];
    room.gs.clues = [];
    room.gs.guesserGuess = "";
    room.gs.result = null;
    room.phase = "clue_write";
    startTimer(room, 60000, () => {
      if (room.phase === "clue_write") toClueGuess(room);
    });
    broadcast(room);
  }

  function clueSubmit(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "clue_write") return { error: "مش وقت كتابة التلميح" };
    if (room.gs.order[room.gs.idx] === pid) return { error: "إنت المخمّن — مش بتكتب تلميح" };
    if (room.gs.clues.some((c) => c.playerId === pid)) return { error: "كتبت تلميحك خلاص" };
    const raw = String(text || "").trim().slice(0, 24);
    if (!raw) return { error: "اكتب تلميح من كلمة واحدة" };
    const p = room.players.find((x) => x.id === pid);
    room.gs.clues.push({ playerId: pid, name: p ? p.name : "؟", text: raw, cancelled: false });

    const writers = connected(room).filter((x) => x.id !== room.gs.order[room.gs.idx]);
    if (writers.every((x) => room.gs.clues.some((c) => c.playerId === x.id))) toClueGuess(room);
    else broadcast(room);
    return { ok: true };
  }

  function toClueGuess(room) {
    clearTimers(room);
    // إلغاء التلميحات المتشابهة
    const seen = {};
    room.gs.clues.forEach((c) => {
      const key = normalizeArabic(c.text);
      seen[key] = (seen[key] || 0) + 1;
    });
    room.gs.clues.forEach((c) => {
      c.cancelled = seen[normalizeArabic(c.text)] > 1;
    });
    room.phase = "clue_guess";
    startTimer(room, 45000, () => {
      if (room.phase === "clue_guess") finishClueGuess(room, "");
    });
    broadcast(room);
  }

  function clueGuess(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "clue_guess") return { error: "مش وقت التخمين" };
    if (room.gs.order[room.gs.idx] !== pid) return { error: "إنت مش المخمّن" };
    const raw = String(text || "").trim();
    if (!raw) return { error: "اكتب توقعك" };
    finishClueGuess(room, raw);
    return { ok: true };
  }

  function finishClueGuess(room, guess) {
    clearTimers(room);
    const correct = guess && normalizeArabic(guess) === normalizeArabic(room.gs.word);
    const valid = room.gs.clues.filter((c) => !c.cancelled);
    if (correct) {
      const g = room.players.find((x) => x.id === room.gs.order[room.gs.idx]);
      if (g) g.score += 2;
    }
    valid.forEach((c) => {
      const p = room.players.find((x) => x.id === c.playerId);
      if (p) p.score += 1;
    });
    room.gs.result = { correct, guess: guess || "", word: room.gs.word };
    room.phase = "clue_result";
    startTimer(room, 7000, () => {
      if (room.phase === "clue_result") {
        room.gs.idx += 1;
        beginClueTurn(room);
      }
    });
    broadcast(room);
  }

  /* ======================= أسرع إجابة ======================= */

  const CAT_ROUNDS = 2;

  function setupCategories(room) {
    room.gs = {
      round: 1,
      letter: CAT_LETTERS[Math.floor(Math.random() * CAT_LETTERS.length)],
      answers: {},
      windowStarted: false,
      scored: null,
    };
    room.round = 1;
    beginCatRound(room);
  }

  function beginCatRound(room) {
    clearTimers(room);
    room.gs.answers = {};
    room.gs.windowStarted = false;
    room.gs.scored = null;
    if (room.gs.round > 1) {
      room.gs.letter = CAT_LETTERS[Math.floor(Math.random() * CAT_LETTERS.length)];
    }
    room.phase = "cat_fill";
    startTimer(room, 50000, () => {
      if (room.phase === "cat_fill") finishCats(room);
    });
    broadcast(room);
  }

  function catSubmit(code, pid, answers) {
    const room = rooms.get(code);
    if (!room || room.phase !== "cat_fill") return { error: "انتهى الوقت" };
    if (room.gs.answers[pid]) return { error: "سلّمت إجاباتك خلاص" };
    const letter = normalizeArabic(room.gs.letter);
    const clean = {};
    CATS.forEach((c) => {
      let v = String((answers && answers[c]) || "").trim().slice(0, 24);
      if (v) {
        const n = stripAl(v);
        if (n[0] !== letter) v = "";
      }
      clean[c] = v;
    });
    if (CATS.every((c) => !clean[c])) return { error: "اكتب إجابة واحدة على الأقل تبدأ بالحرف" };
    room.gs.answers[pid] = clean;

    if (!room.gs.windowStarted) {
      room.gs.windowStarted = true;
      startTimer(room, 12000, () => {
        if (room.phase === "cat_fill") finishCats(room);
      });
    }
    const active = connected(room);
    if (active.every((p) => room.gs.answers[p.id])) finishCats(room);
    else broadcast(room);
    return { ok: true };
  }

  function finishCats(room) {
    clearTimers(room);
    const active = connected(room);
    const scored = {};
    active.forEach((p) => {
      scored[p.id] = {};
      CATS.forEach((c) => {
        scored[p.id][c] = { text: "", points: 0, duplicate: false };
      });
    });

    CATS.forEach((cat) => {
      const groups = {};
      active.forEach((p) => {
        const a = room.gs.answers[p.id];
        const v = a ? a[cat] : "";
        if (!v) return;
        const key = normalizeArabic(v);
        groups[key] = (groups[key] || 0) + 1;
      });
      active.forEach((p) => {
        const a = room.gs.answers[p.id];
        const v = a ? a[cat] : "";
        if (!v) return;
        const dup = groups[normalizeArabic(v)] > 1;
        const pts = dup ? 1 : 2;
        scored[p.id][cat] = { text: v, points: pts, duplicate: dup };
        p.score += pts;
      });
    });

    room.gs.scored = scored;
    room.gs.round += 1;
    room.phase = "cat_score";
    startTimer(room, 14000, () => {
      if (room.phase !== "cat_score") return;
      if (room.gs.round <= CAT_ROUNDS) {
        beginCatRound(room);
      } else {
        room.phase = "results";
        room.phaseEndsAt = 0;
        broadcast(room);
      }
    });
    broadcast(room);
  }

  /* ======================= حقيقة وكذبة ======================= */

  function setupTwoTruths(room) {
    room.gs = { entries: [], votes: {}, result: null };
    room.phase = "tt_write";
    startTimer(room, 100000, () => {
      if (room.phase === "tt_write") toTTVote(room);
    });
    broadcast(room);
  }

  function ttSubmit(code, pid, data) {
    const room = rooms.get(code);
    if (!room || room.phase !== "tt_write") return { error: "مش وقت الكتابة" };
    if (room.gs.entries.some((e) => e.playerId === pid)) return { error: "سلّمت جملّك خلاص" };
    const list = (data && data.statements) || [];
    const stmts = list.map((s) => String(s || "").trim().slice(0, 90));
    if (stmts.length !== 3 || stmts.some((s) => !s)) return { error: "اكتب 3 جمل كاملة" };
    const lie = Math.max(0, Math.min(2, Number(data && data.lieIndex) || 0));
    const p = room.players.find((x) => x.id === pid);
    room.gs.entries.push({
      playerId: pid,
      name: p ? p.name : "؟",
      statements: stmts,
      lieIndex: lie,
    });

    const active = connected(room);
    if (active.every((x) => room.gs.entries.some((e) => e.playerId === x.id))) toTTVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function toTTVote(room) {
    clearTimers(room);
    room.phase = "tt_vote";
    room.gs.votes = {};
    startTimer(room, 100000, () => {
      if (room.phase === "tt_vote") finishTTVote(room);
    });
    broadcast(room);
  }

  function ttVote(code, pid, authorId, index) {
    const room = rooms.get(code);
    if (!room || room.phase !== "tt_vote") return { error: "مش وقت التصويت" };
    if (pid === authorId) return { error: "متقدرش تصوّت لنفسك" };
    if (!room.gs.entries.some((e) => e.playerId === authorId)) return { error: "لاعب غير معروف" };
    const i = Number(index);
    if (i < 0 || i > 2) return { error: "اختار جملة صحيحة" };
    room.gs.votes[pid] = room.gs.votes[pid] || {};
    room.gs.votes[pid][authorId] = i;

    const active = connected(room);
    const done = active.every((v) =>
      active
        .filter((a) => a.id !== v.id)
        .every((a) => room.gs.votes[v.id] && room.gs.votes[v.id][a.id] !== undefined)
    );
    if (done) finishTTVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function finishTTVote(room) {
    clearTimers(room);
    const active = connected(room);
    room.gs.entries.forEach((e) => {
      const correct = active.filter(
        (v) => v.id !== e.playerId && room.gs.votes[v.id] && room.gs.votes[v.id][e.playerId] === e.lieIndex
      );
      correct.forEach((v) => {
        const p = room.players.find((x) => x.id === v.id);
        if (p) p.score += 1;
      });
      if (correct.length === 0) {
        const author = room.players.find((x) => x.id === e.playerId);
        if (author) author.score += 2;
      }
    });
    room.gs.result = { entries: room.gs.entries, votes: room.gs.votes };
    room.phase = "tt_result";
    startTimer(room, 13000, () => {
      if (room.phase === "tt_result") {
        room.phase = "results";
        room.phaseEndsAt = 0;
        broadcast(room);
      }
    });
    broadcast(room);
  }

  /* ======================= الصحفي الساخر ======================= */

  function setupHeadline(room) {
    room.gs = {
      prompt: HEADLINE_PROMPTS[Math.floor(Math.random() * HEADLINE_PROMPTS.length)],
      entries: [],
      votes: {},
      result: null,
    };
    room.phase = "hl_write";
    startTimer(room, 80000, () => {
      if (room.phase === "hl_write") toHLVote(room);
    });
    broadcast(room);
  }

  function hlSubmit(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "hl_write") return { error: "مش وقت الكتابة" };
    if (room.gs.entries.some((e) => e.playerId === pid)) return { error: "كتبت عنوانك خلاص" };
    const raw = String(text || "").trim().slice(0, 110);
    if (!raw) return { error: "اكتب عنوان صحفي مضحك" };
    const p = room.players.find((x) => x.id === pid);
    room.gs.entries.push({ playerId: pid, name: p ? p.name : "؟", text: raw });

    const active = connected(room);
    if (active.every((x) => room.gs.entries.some((e) => e.playerId === x.id))) toHLVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function toHLVote(room) {
    clearTimers(room);
    room.phase = "hl_vote";
    room.gs.votes = {};
    startTimer(room, 50000, () => {
      if (room.phase === "hl_vote") finishHLVote(room);
    });
    broadcast(room);
  }

  function hlVote(code, pid, index) {
    const room = rooms.get(code);
    if (!room || room.phase !== "hl_vote") return { error: "مش وقت التصويت" };
    const entry = room.gs.entries[Number(index)];
    if (!entry) return { error: "اختار عنوان صحيح" };
    if (entry.playerId === pid) return { error: "متقدرش تصوّت لعنوانك" };
    room.gs.votes[pid] = Number(index);
    const voters = connected(room).filter((p) =>
      room.gs.entries.some((e) => e.playerId !== p.id)
    );
    if (voters.every((p) => room.gs.votes[p.id] !== undefined)) finishHLVote(room);
    else broadcast(room);
    return { ok: true };
  }

  function finishHLVote(room) {
    clearTimers(room);
    const tally = {};
    Object.values(room.gs.votes).forEach((i) => {
      tally[i] = (tally[i] || 0) + 1;
    });
    let best = null;
    let max = 0;
    Object.keys(tally).forEach((k) => {
      if (tally[k] > max) {
        max = tally[k];
        best = Number(k);
      }
    });
    if (best !== null) {
      const entry = room.gs.entries[best];
      const p = room.players.find((x) => x.id === entry.playerId);
      if (p) p.score += 2;
    }
    room.gs.result = { winnerIndex: best, votes: room.gs.votes };
    room.phase = "hl_result";
    startTimer(room, 12000, () => {
      if (room.phase === "hl_result") {
        room.phase = "results";
        room.phaseEndsAt = 0;
        broadcast(room);
      }
    });
    broadcast(room);
  }

  /* ======================= احكي بالإيموجي ======================= */

  function setupEmoji(room) {
    const active = connected(room);
    const words = shuffle(EMOJI_WORDS).slice(0, Math.max(1, active.length));
    room.gs = {
      items: active.map((p, i) => ({
        playerId: p.id,
        name: p.name,
        word: words[i % words.length],
        emojis: "",
      })),
      idx: 0,
      guesses: {},
      log: [],
      result: null,
    };
    room.phase = "emoji_write";
    startTimer(room, 80000, () => {
      if (room.phase === "emoji_write") toEmojiGuess(room);
    });
    broadcast(room);
  }

  function emojiSubmit(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "emoji_write") return { error: "مش وقت الكتابة" };
    const item = room.gs.items.find((x) => x.playerId === pid);
    if (!item) return { error: "لاعب غير معروف" };
    if (item.emojis) return { error: "بعتت إيموجيك خلاص" };
    const raw = String(text || "").trim().slice(0, 30);
    if (!raw) return { error: "اكتب شوية إيموجي" };
    item.emojis = raw;

    const done = room.gs.items.every((x) => x.emojis);
    if (done) toEmojiGuess(room);
    else broadcast(room);
    return { ok: true };
  }

  function toEmojiGuess(room) {
    clearTimers(room);
    room.gs.idx = 0;
    room.gs.guesses = {};
    room.phase = "emoji_guess";
    startTimer(room, 30000, () => {
      if (room.phase === "emoji_guess") nextEmojiItem(room);
    });
    broadcast(room);
  }

  function emojiGuess(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "emoji_guess") return { error: "مش وقت التخمين" };
    const item = room.gs.items[room.gs.idx];
    if (!item) return { error: "انتهت الجولات" };
    if (item.playerId === pid) return { error: "صاحب الرسمة مش بيخمن" };
    const raw = String(text || "").trim().slice(0, 40);
    if (!raw) return { error: "اكتب توقعك" };
    room.gs.guesses[pid] = raw;

    const others = connected(room).filter((p) => p.id !== item.playerId);
    if (others.every((p) => room.gs.guesses[p.id] !== undefined)) nextEmojiItem(room);
    else broadcast(room);
    return { ok: true };
  }

  function nextEmojiItem(room) {
    clearTimers(room);
    const item = room.gs.items[room.gs.idx];
    if (item) {
      const correct = [];
      Object.keys(room.gs.guesses).forEach((pid) => {
        if (normalizeArabic(room.gs.guesses[pid]) === normalizeArabic(item.word)) {
          correct.push(pid);
          const p = room.players.find((x) => x.id === pid);
          if (p) p.score += 2;
        }
      });
      const author = room.players.find((x) => x.id === item.playerId);
      if (author) author.score += correct.length;
      room.gs.log.push({
        name: item.name,
        word: item.word,
        emojis: item.emojis,
        correctCount: correct.length,
        guesses: Object.assign({}, room.gs.guesses),
      });
    }

    room.gs.idx += 1;
    room.gs.guesses = {};
    if (room.gs.idx >= room.gs.items.length) {
      room.phase = "emoji_result";
      startTimer(room, 12000, () => {
        if (room.phase === "emoji_result") {
          room.phase = "results";
          room.phaseEndsAt = 0;
          broadcast(room);
        }
      });
      broadcast(room);
      return;
    }
    room.phase = "emoji_guess";
    startTimer(room, 30000, () => {
      if (room.phase === "emoji_guess") nextEmojiItem(room);
    });
    broadcast(room);
  }

  /* ======================= الرسم التتابعي ======================= */

  function setupChain(room) {
    const active = connected(room);
    room.gs = {
      prompt: CHAIN_PROMPTS[Math.floor(Math.random() * CHAIN_PROMPTS.length)],
      order: shuffle(active.map((p) => p.id)),
      idx: 0,
      snapshots: [],
    };
    room.ops = [];
    room.phase = "chain_draw";
    room.currentDrawerId = room.gs.order[0];
    startTimer(room, 50000, () => {
      if (room.phase === "chain_draw") finishChain(room, room.currentDrawerId, null);
    });
    broadcast(room);
  }

  function chainSync(code, pid, ops) {
    const room = rooms.get(code);
    if (!room || room.phase !== "chain_draw") return { error: "انتهى وقت الرسم" };
    if (room.currentDrawerId !== pid) return { error: "مش دورك" };
    room.ops = Array.isArray(ops) ? ops.slice(0, 700) : [];
    return { ok: true };
  }

  function chainFinish(code, pid, ops) {
    const room = rooms.get(code);
    if (!room || room.phase !== "chain_draw") return { error: "مش وقت الرسم" };
    if (room.currentDrawerId !== pid) return { error: "مش دورك" };
    finishChain(room, pid, ops);
    return { ok: true };
  }

  function finishChain(room, pid, ops) {
    clearTimers(room);
    if (Array.isArray(ops)) room.ops = ops.slice(0, 700);
    const p = room.players.find((x) => x.id === pid);
    if (p) p.score += 1;
    room.gs.snapshots.push({ playerId: pid, ops: room.ops.slice(0, 700) });
    room.gs.idx += 1;

    if (room.gs.idx >= room.gs.order.length) {
      room.phase = "chain_result";
      startTimer(room, 12000, () => {
        if (room.phase === "chain_result") {
          room.phase = "results";
          room.phaseEndsAt = 0;
          broadcast(room);
        }
      });
      broadcast(room);
      return;
    }

    room.currentDrawerId = room.gs.order[room.gs.idx];
    room.phase = "chain_draw";
    startTimer(room, 50000, () => {
      if (room.phase === "chain_draw") finishChain(room, room.currentDrawerId, null);
    });
    broadcast(room);
  }

  /* ======================= مين يعرف أكتر؟ (مزاد) ======================= */

  function setupAuction(room) {
    room.gs = {
      question: AUCTION_QUESTIONS[Math.floor(Math.random() * AUCTION_QUESTIONS.length)],
      bids: {},
      winnerId: null,
      answer: "",
      result: null,
    };
    room.phase = "auction_bid";
    startTimer(room, 45000, () => {
      if (room.phase === "auction_bid") resolveBids(room);
    });
    broadcast(room);
  }

  function auctionBid(code, pid, n) {
    const room = rooms.get(code);
    if (!room || room.phase !== "auction_bid") return { error: "انتهى المزاد" };
    const val = Math.max(1, Math.min(20, Math.floor(Number(n) || 0)));
    if (!val) return { error: "اكتب رقم صحيح" };
    room.gs.bids[pid] = val;
    const active = connected(room);
    if (active.every((p) => room.gs.bids[p.id] !== undefined)) resolveBids(room);
    else broadcast(room);
    return { ok: true };
  }

  function resolveBids(room) {
    clearTimers(room);
    const bids = room.gs.bids;
    let best = 0;
    let winners = [];
    Object.keys(bids).forEach((pid) => {
      if (bids[pid] > best) {
        best = bids[pid];
        winners = [pid];
      } else if (bids[pid] === best) {
        winners.push(pid);
      }
    });
    if (!winners.length) {
      room.phase = "results";
      room.phaseEndsAt = 0;
      broadcast(room);
      return;
    }
    room.gs.winnerId = winners[Math.floor(Math.random() * winners.length)];
    room.gs.bid = best;
    room.phase = "auction_answer";
    startTimer(room, 30000, () => {
      if (room.phase === "auction_answer") scoreAuction(room, "");
    });
    broadcast(room);
  }

  function auctionAnswer(code, pid, text) {
    const room = rooms.get(code);
    if (!room || room.phase !== "auction_answer") return { error: "مش وقت الإجابة" };
    if (room.gs.winnerId !== pid) return { error: "إنت مش الفايز في المزاد" };
    scoreAuction(room, String(text || ""));
    return { ok: true };
  }

  function scoreAuction(room, text) {
    clearTimers(room);
    const tokens = String(text || "")
      .split(/[,،;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    const unique = [];
    const seen = new Set();
    tokens.forEach((t) => {
      const k = normalizeArabic(t);
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(t);
      }
    });
    const bid = room.gs.bid || 1;
    const points = Math.min(unique.length, bid);
    const winner = room.players.find((x) => x.id === room.gs.winnerId);
    if (winner) winner.score += points;
    room.gs.answer = text;
    room.gs.result = { items: unique, count: unique.length, bid, points };
    room.phase = "auction_result";
    startTimer(room, 12000, () => {
      if (room.phase === "auction_result") {
        room.phase = "results";
        room.phaseEndsAt = 0;
        broadcast(room);
      }
    });
    broadcast(room);
  }

  /* ======================= الأوامر العامة ======================= */

  function startGame(code, pid) {
    const room = rooms.get(code);
    if (!room) return { error: "الغرفة غير موجودة" };
    if (room.hostId !== pid) return { error: "صانع الغرفة فقط يقدر يبدأ" };
    const active = connected(room);
    if (active.length < 2) return { error: "محتاجين لاعبين على الأقل للبدء" };

    for (const p of room.players) p.score = 0;
    room.turnIndex = 0;
    room.drawOrder = shuffle(active.map((p) => p.id));
    room.currentDrawerId = null;
    room.secretWord = "";
    room.ops = [];
    room.guesses = [];
    room.correctIds = [];
    room.wordOptions = [];
    room.round = 1;

    switch (room.gameId) {
      case "draw_guess":
        beginTurn(room);
        break;
      case "spy":
        setupSpy(room);
        break;
      case "story":
        setupStory(room);
        break;
      case "one_clue":
        setupClue(room);
        break;
      case "categories":
        setupCategories(room);
        break;
      case "two_truths":
        setupTwoTruths(room);
        break;
      case "headline":
        setupHeadline(room);
        break;
      case "emoji_story":
        setupEmoji(room);
        break;
      case "chain_draw":
        setupChain(room);
        break;
      case "auction":
        setupAuction(room);
        break;
      default:
        return { error: "اللعبة دي غير مفعّلة" };
    }
    return { ok: true };
  }

  function newGame(code, pid) {
    const room = rooms.get(code);
    if (!room) return { error: "الغرفة غير موجودة" };
    if (room.hostId !== pid) return { error: "صانع الغرفة فقط يقدر يبدأ من جديد" };
    clearTimers(room);
    room.phase = "lobby";
    room.phaseEndsAt = 0;
    room.gs = {};
    room.round = 1;
    for (const p of room.players) p.score = 0;
    broadcast(room);
    return { ok: true };
  }

  /* ======================= عرض الحالة ======================= */

  function spyView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    const revealed = room.phase === "spy_result" || room.phase === "results";
    return {
      myWord: revealed ? gs.word : viewerId === gs.spyId ? gs.spyWord : gs.word,
      isSpy: revealed ? viewerId === gs.spyId : viewerId === gs.spyId,
      ready: !!gs.ready[viewerId],
      readyCount: Object.keys(gs.ready).length,
      readyTotal: active.length,
      clues: room.phase === "spy_vote" || revealed ? gs.clues : [],
      clueCount: gs.clues.length,
      hasClue: gs.clues.some((c) => c.playerId === viewerId),
      voted: !!gs.votes[viewerId],
      voteCount: Object.keys(gs.votes).length,
      totalPlayers: active.length,
      result: gs.result || null,
      word: revealed ? gs.word : "",
      spyWord: revealed ? gs.spyWord : "",
    };
  }

  function storyView(room, viewerId) {
    const gs = room.gs;
    const writer = gs.order[gs.idx];
    const prev = gs.chain.length ? gs.chain[gs.chain.length - 1].text : gs.seed;
    return {
      prevText: prev,
      currentWriterId: writer,
      isMyTurn: writer === viewerId,
      written: gs.chain.length,
      total: gs.order.length,
      chain: room.phase === "story_vote" || room.phase === "story_result" || room.phase === "results" ? gs.chain : [],
      myVote: gs.votes[viewerId] !== undefined ? gs.votes[viewerId] : -1,
      voteCount: Object.keys(gs.votes).length,
      result: gs.result || null,
    };
  }

  function clueView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    const guesserId = gs.order[gs.idx];
    const isGuesser = guesserId === viewerId;
    const show = room.phase !== "clue_write";
    const writers = active.filter((p) => p.id !== guesserId);
    return {
      guesserId,
      isGuesser,
      word: isGuesser ? (room.phase === "clue_result" ? gs.word : "") : gs.word,
      clues: show ? gs.clues : [],
      clueCount: gs.clues.length,
      writersTotal: writers.length,
      hasClue: gs.clues.some((c) => c.playerId === viewerId),
      result: gs.result || null,
      turnIndex: gs.idx,
      totalTurns: gs.order.length,
    };
  }

  function catView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    return {
      round: gs.round,
      rounds: CAT_ROUNDS,
      letter: gs.letter,
      categories: CATS,
      submitted: !!gs.answers[viewerId],
      submitCount: Object.keys(gs.answers).length,
      totalPlayers: active.length,
      scored: gs.scored,
      wordOrder: CATS,
    };
  }

  function ttView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    const show = room.phase === "tt_vote" || room.phase === "tt_result" || room.phase === "results";
    const myVotes = gs.votes[viewerId] || {};
    return {
      submitted: gs.entries.some((e) => e.playerId === viewerId),
      submitCount: gs.entries.length,
      totalPlayers: active.length,
      entries: show
        ? gs.entries.map((e) => ({
            playerId: e.playerId,
            name: e.name,
            statements: e.statements,
            isMine: e.playerId === viewerId,
            myPick: myVotes[e.playerId] !== undefined ? myVotes[e.playerId] : -1,
          }))
        : [],
      votedCount: Object.keys(gs.votes).length,
      result:
        room.phase === "tt_result" || room.phase === "results"
          ? gs.entries.map((e) => ({
              playerId: e.playerId,
              name: e.name,
              statements: e.statements,
              lieIndex: e.lieIndex,
            }))
          : [],
    };
  }

  function hlView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    const show = room.phase === "hl_vote" || room.phase === "hl_result" || room.phase === "results";
    return {
      prompt: gs.prompt,
      submitted: gs.entries.some((e) => e.playerId === viewerId),
      submitCount: gs.entries.length,
      totalPlayers: active.length,
      entries: show
        ? gs.entries.map((e, i) => ({
            index: i,
            name: e.name,
            text: e.text,
            isMine: e.playerId === viewerId,
          }))
        : [],
      myVote: gs.votes[viewerId] !== undefined ? gs.votes[viewerId] : -1,
      votedCount: Object.keys(gs.votes).length,
      result: room.phase === "hl_result" || room.phase === "results" ? gs.result : null,
    };
  }

  function emojiView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    const item = gs.items[gs.idx] || null;
    const myItem = gs.items.find((x) => x.playerId === viewerId) || null;
    const showItem = room.phase === "emoji_guess" || room.phase === "emoji_result" || room.phase === "results";
    return {
      submitted: myItem ? !!myItem.emojis : false,
      submitCount: gs.items.filter((x) => x.emojis).length,
      totalPlayers: active.length,
      currentName: item ? item.name : "",
      currentEmojis: showItem && item ? item.emojis : "",
      isAuthor: item ? item.playerId === viewerId : false,
      hasGuessed: item ? gs.guesses[viewerId] !== undefined : false,
      guessCount: Object.keys(gs.guesses).length,
      myWord: myItem ? myItem.word : "",
      idx: gs.idx,
      index: gs.idx + 1,
      total: gs.items.length,
      log: gs.log,
    };
  }

  function chainView(room, viewerId) {
    const gs = room.gs;
    return {
      prompt: gs.prompt,
      isMyTurn: room.currentDrawerId === viewerId,
      currentDrawerId: room.currentDrawerId,
      step: gs.idx + 1,
      idx: gs.idx,
      total: gs.order.length,
      ops: room.phase === "chain_draw" ? room.ops : [],
      snapshots: room.phase === "chain_result" || room.phase === "results" ? gs.snapshots : [],
    };
  }

  function auctionView(room, viewerId) {
    const gs = room.gs;
    const active = connected(room);
    const showBids = room.phase === "auction_answer" || room.phase === "auction_result" || room.phase === "results";
    return {
      question: gs.question,
      myBid: gs.bids[viewerId] !== undefined ? gs.bids[viewerId] : 0,
      bidCount: Object.keys(gs.bids).length,
      totalPlayers: active.length,
      isWinner: gs.winnerId === viewerId,
      winnerId: gs.winnerId,
      winningBid: gs.bid || 0,
      bids: showBids ? Object.assign({}, gs.bids) : {},
      submittedAnswer: gs.answer !== "",
      result: gs.result || null,
    };
  }

  function publicView(room, viewerId) {
    const isDrawer = room.currentDrawerId === viewerId;
    const showWord =
      room.phase === "reveal" ||
      room.phase === "results" ||
      (isDrawer && (room.phase === "draw" || room.phase === "guess")) ||
      room.correctIds.includes(viewerId);

    const base = {
      code: room.code,
      hostId: room.hostId,
      gameId: room.gameId,
      phase: room.phase,
      youId: viewerId,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        connected: p.connected,
      })),
      phaseEndsAt: room.phaseEndsAt,
      currentDrawerId: room.currentDrawerId,
      turnIndex: room.turnIndex,
      totalTurns: room.drawOrder.length,
      wordOptions: isDrawer && room.phase === "pick" ? room.wordOptions : [],
      secretWord: showWord ? room.secretWord : "",
      ops: room.phase === "guess" || room.phase === "reveal" ? room.ops : [],
      guesses: room.guesses,
      correctIds: room.correctIds,
      game: null,
    };

    if (room.phase !== "lobby") {
      if (room.gameId === "spy") base.game = spyView(room, viewerId);
      else if (room.gameId === "story") base.game = storyView(room, viewerId);
      else if (room.gameId === "one_clue") base.game = clueView(room, viewerId);
      else if (room.gameId === "categories") base.game = catView(room, viewerId);
      else if (room.gameId === "two_truths") base.game = ttView(room, viewerId);
      else if (room.gameId === "headline") base.game = hlView(room, viewerId);
      else if (room.gameId === "emoji_story") base.game = emojiView(room, viewerId);
      else if (room.gameId === "chain_draw") base.game = chainView(room, viewerId);
      else if (room.gameId === "auction") base.game = auctionView(room, viewerId);
    }
    return base;
  }

  function discard(code) {
    const room = rooms.get(code);
    if (!room) return;
    clearTimers(room);
    rooms.delete(code);
  }

  global.RoomEngine = {
    GAMES_CATALOG,
    CATS,
    normalizeArabic,
    setBroadcaster,
    createRoom,
    joinRoom,
    setConnected,
    selectGame,
    startGame,
    pickWord,
    syncDrawing,
    finishDrawing,
    submitGuess,
    spyReady,
    spyClue,
    spyVote,
    storyLine,
    storyVote,
    clueSubmit,
    clueGuess,
    catSubmit,
    ttSubmit,
    ttVote,
    hlSubmit,
    hlVote,
    emojiSubmit,
    emojiGuess,
    chainSync,
    chainFinish,
    auctionBid,
    auctionAnswer,
    newGame,
    publicView,
    discard,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.RoomEngine;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
