/* app.js — واجهة الجرنال اليومي وركن الألعاب (المرحلة 1 + 2) */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const socket = window.io();

  let currentState = null;
  let paperMode = "today";
  let paperCat = "الكل";
  let timerHandle = null;
  let drawPad = null;
  let isFullscreen = false;
  let wakeLock = null;
  let editorMedia = "";
  let miniSketchPad = null;
  let lastRenderedTurn = -1;
  let lastUiKey = "";
  let spyRevealed = false;
  let ttLie = 0;
  let chainPad = null;
  let chainSyncTimer = null;
  let prevScores = {};
  let lastBump = {};

  // ===== Toast =====
  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  // ===== ختم "نُشرت" =====
  function showSeal(text) {
    const seal = document.createElement("div");
    seal.className = "seal-pop";
    seal.textContent = text;
    document.body.appendChild(seal);
    setTimeout(() => seal.remove(), 1300);
  }

  // ===== Wake Lock =====
  async function requestWakeLock() {
    try {
      if ("wakeLock" in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
      }
    } catch (_) {}
  }

  // ===== التنقل =====
  function switchTab(tabId) {
    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll(".view-panel").forEach((p) => {
      p.classList.toggle("active", p.id === tabId);
    });
    if (tabId === "view-paper") renderNewspaper();
  }

  // ===== ترويسة الجرنال =====
  function initMasthead() {
    $("issue-date").textContent = window.NewsStore.formatArabicDate(new Date());
    $("issue-num").textContent = "العدد رقم " + window.NewsStore.issueNumber();
    updateTicker();
  }

  function updateTicker() {
    const list = window.NewsStore.getArticles("today", "الكل");
    if (list.length) {
      $("ticker-text").textContent = list.map((a) => "• " + a.title).join("   ");
    }
  }

  // ===== عرض الجرنال =====
  function renderArticleCard(a, isLead) {
    const card = document.createElement("article");
    card.className = "article-card" + (isLead ? " lead-story" : "");

    const cat = document.createElement("span");
    cat.className = "article-cat";
    cat.textContent = a.category;
    card.appendChild(cat);

    const h = document.createElement("h3");
    h.className = "article-title";
    h.textContent = a.title;
    card.appendChild(h);

    const by = document.createElement("div");
    by.className = "article-byline";
    const s1 = document.createElement("span");
    s1.textContent = "بقلم: " + a.author;
    const s2 = document.createElement("span");
    s2.textContent = (a.dayKey === window.NewsStore.todayKey() ? a.timeLabel : a.dayKey) || "";
    by.append(s1, s2);
    card.appendChild(by);

    if (a.media) {
      const img = document.createElement("img");
      img.className = "article-media";
      img.src = a.media;
      img.alt = a.title;
      card.appendChild(img);
    }

    const p = document.createElement("p");
    p.className = "article-body";
    p.textContent = a.body;
    card.appendChild(p);

    if (a.quote) {
      const q = document.createElement("blockquote");
      q.className = "article-quote";
      q.textContent = "«" + a.quote + "»";
      card.appendChild(q);
    }
    return card;
  }

  function renderNewspaper() {
    const grid = $("newspaper-grid");
    if (!grid) return;
    grid.innerHTML = "";
    const list = window.NewsStore.getArticles(paperMode, paperCat);
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "article-card lead-story";
      empty.innerHTML =
        "<h3 class='article-title'>لا توجد أخبار في هذا القسم بعد</h3><p class='article-body'>كن أول من يكتب خبراً أو حكاية من زر «اكتب خبراً» بالأعلى.</p>";
      grid.appendChild(empty);
      return;
    }
    list.forEach((a, idx) => {
      const card = renderArticleCard(a, idx === 0 && paperMode === "today" && paperCat === "الكل");
      card.style.setProperty("--i", String(Math.min(idx, 8)));
      grid.appendChild(card);
    });
    updateTicker();
  }

  // ===== محرر الأخبار =====
  function updateEditorPreview() {
    const box = $("editor-preview");
    if (!box) return;
    box.innerHTML = "";
    box.appendChild(
      renderArticleCard(
        {
          category: $("ed-cat").value,
          title: $("ed-title").value.trim() || "عنوان الخبر الرئيسي يظهر هنا...",
          author: $("ed-author").value.trim() || "مراسل الجريدة",
          body: $("ed-body").value.trim() || "نص الخبر سيظهر هنا منسقاً داخل عمود الجريدة...",
          quote: $("ed-quote").value.trim(),
          media: editorMedia,
          dayKey: window.NewsStore.todayKey(),
          timeLabel: "الآن",
        },
        false
      )
    );
  }

  function initEditor() {
    ["ed-title", "ed-cat", "ed-author", "ed-body", "ed-quote"].forEach((id) => {
      $(id).addEventListener("input", updateEditorPreview);
      $(id).addEventListener("change", updateEditorPreview);
    });

    $("ed-image").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        editorMedia = await window.NewsStore.compressImageFile(file, 520);
        updateEditorPreview();
        showToast("تم إرفاق الصورة وضغطها بنجاح");
      } catch (err) {
        showToast(err.message || "تعذر تحميل الصورة");
      }
    });

    const miniCanvas = $("ed-sketch");
    if (miniCanvas && window.DrawEngine) {
      miniSketchPad = window.DrawEngine.createPad(miniCanvas, null, () => {
        editorMedia = miniSketchPad.toDataUrl();
        updateEditorPreview();
      });
    }

    $("ed-sketch-clear").addEventListener("click", () => {
      if (miniSketchPad) miniSketchPad.clear();
      editorMedia = "";
      $("ed-image").value = "";
      updateEditorPreview();
    });

    $("ed-publish").addEventListener("click", () => {
      const title = $("ed-title").value.trim();
      const body = $("ed-body").value.trim();
      if (!title || !body) return showToast("اكتب عنوان الخبر ونص الخبر الأول");

      const saved = window.NewsStore.addArticle({
        title,
        category: $("ed-cat").value,
        author: $("ed-author").value.trim() || "مراسل الجريدة",
        body,
        quote: $("ed-quote").value.trim(),
        media: editorMedia,
      });
      if (!saved) return;

      if (socket.role) socket.emit("publishNews", saved);

      $("ed-title").value = "";
      $("ed-body").value = "";
      $("ed-quote").value = "";
      $("ed-image").value = "";
      editorMedia = "";
      if (miniSketchPad) miniSketchPad.clear();
      updateEditorPreview();

      paperMode = "today";
      paperCat = "الكل";
      switchTab("view-paper");
      showSeal("نُشرت الطبعة");
      showToast("تم نشر الخبر في طبعة اليوم!");
    });

    updateEditorPreview();
  }

  // ===== كتالوج الألعاب =====
  function renderGamesCatalog() {
    const grid = $("games-catalog");
    if (!grid) return;
    grid.innerHTML = "";
    const selectedId = (currentState && currentState.gameId) || "draw_guess";

    window.RoomEngine.GAMES_CATALOG.forEach((g, idx) => {
      const tile = document.createElement("div");
      tile.className =
        "game-tile" + (g.id === selectedId ? " selected" : "") + (!g.ready ? " coming-soon" : "");
      tile.style.setProperty("--i", String(idx));

      const head = document.createElement("div");
      head.className = "game-tile-head";
      const num = document.createElement("span");
      num.className = "hint";
      num.textContent = "لعبة " + (idx + 1);
      const badge = document.createElement("span");
      badge.className = "game-badge" + (g.ready ? " ready" : "");
      badge.textContent = g.ready ? "جاهزة" : idx < 5 ? "المرحلة 2" : "المرحلة 3";
      head.append(num, badge);

      const h4 = document.createElement("h4");
      h4.textContent = g.title;
      const p = document.createElement("p");
      p.textContent = g.desc;

      tile.append(head, h4, p);
      tile.addEventListener("click", () => {
        if (!g.ready) return showToast("اللعبة دي هتتفتح في المرحلة الجاية!");
        if (!currentState) return showToast("اعمل غرفة الأول واختار اللعبة بعدين");
        if (currentState.phase !== "lobby") return showToast("ارجع للوبي الأول عشان تغيّر اللعبة");
        if (socket.role !== "host") return showToast("صانع الغرفة بس هو اللي يختار اللعبة");
        socket.emit("selectGame", { gameId: g.id }, (r) => {
          if (r && r.error) showToast(r.error);
          else showToast("تم اختيار: " + g.title);
        });
      });
      grid.appendChild(tile);
    });
  }

  // ===== المؤقت =====
  function startCountdown(endsAt) {
    clearInterval(timerHandle);
    const update = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      document.querySelectorAll(".js-timer").forEach((el) => {
        el.textContent = left + " ث";
        el.classList.toggle("urgent", left > 0 && left <= 5);
      });
      if (left <= 0) clearInterval(timerHandle);
    };
    update();
    if (endsAt > Date.now()) timerHandle = setInterval(update, 300);
  }

  // ===== الشاشات =====
  const STAGES = [
    "stage-entry",
    "stage-lobby",
    "stage-pick",
    "stage-draw",
    "stage-guess",
    "stage-reveal",
    "stage-spy-show",
    "stage-spy-clues",
    "stage-spy-vote",
    "stage-spy-result",
    "stage-story-write",
    "stage-story-vote",
    "stage-story-result",
    "stage-clue-write",
    "stage-clue-guess",
    "stage-clue-result",
    "stage-cat-fill",
    "stage-cat-score",
    "stage-tt-write",
    "stage-tt-vote",
    "stage-tt-result",
    "stage-hl-write",
    "stage-hl-vote",
    "stage-hl-result",
    "stage-emoji-write",
    "stage-emoji-guess",
    "stage-emoji-result",
    "stage-chain-draw",
    "stage-chain-result",
    "stage-auction-bid",
    "stage-auction-answer",
    "stage-auction-result",
    "stage-results",
  ];

  function showStage(id) {
    let changed = false;
    STAGES.forEach((s) => {
      const el = $(s);
      if (!el) return;
      const on = s === id;
      const wasOn = el.style.display === "block";
      el.style.display = on ? "block" : "none";
      if (on && !wasOn) changed = true;
    });
    if (changed) {
      const el = $(id);
      if (el) {
        el.classList.remove("stage-in");
        void el.offsetWidth;
        el.classList.add("stage-in");
      }
    }
  }

  function renderPlayersList(containerId, state) {
    const el = $(containerId);
    if (!el || !state) return;
    el.innerHTML = "";
    state.players.forEach((p) => {
      const chip = document.createElement("span");
      chip.className =
        "player-chip" +
        (p.id === state.hostId ? " is-host" : "") +
        (state.correctIds && state.correctIds.includes(p.id) ? " done" : "");

      const prev = prevScores[p.id];
      if (prev !== undefined && prev !== p.score && Date.now() - (lastBump[p.id] || 0) > 900) {
        chip.classList.add("bump");
        lastBump[p.id] = Date.now();
      }

      let label = p.name;
      if (p.id === state.youId) label += " (أنت)";
      if (p.id === state.hostId) label += " ★";
      if (!p.connected) label += " (فصل)";
      chip.textContent = label + " — " + p.score + " ن";
      el.appendChild(chip);
    });
    state.players.forEach((p) => {
      prevScores[p.id] = p.score;
    });
  }

  function playerName(state, id) {
    const p = state.players.find((x) => x.id === id);
    return p ? p.name : "؟";
  }

  // ===== شاشات ارسم وخمّن =====
  function renderDrawGuess(state) {
    const drawerName = playerName(state, state.currentDrawerId);
    const isDrawer = state.youId === state.currentDrawerId;
    const isHost = state.youId === state.hostId;

    if (state.phase === "pick") {
      showStage("stage-pick");
      $("pick-status").textContent = isDrawer
        ? "دورك! اختار كلمة ترسمها:"
        : "الرسام (" + drawerName + ") بيختار كلمة دلوقتي...";
      const box = $("word-choices");
      box.innerHTML = "";
      if (isDrawer) {
        state.wordOptions.forEach((w) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn btn-primary";
          b.textContent = w;
          b.addEventListener("click", () => {
            socket.emit("pickWord", { word: w }, (r) => {
              if (r && r.error) showToast(r.error);
            });
          });
          box.appendChild(b);
        });
      }
      return;
    }

    if (state.phase === "draw") {
      showStage("stage-draw");
      if (lastRenderedTurn !== state.turnIndex) {
        lastRenderedTurn = state.turnIndex;
        if (drawPad) drawPad.clear();
      }
      $("draw-turn-label").textContent =
        "دور " + (state.turnIndex + 1) + " من " + state.totalTurns + " — الرسام: " + drawerName;
      $("draw-secret-word").textContent = isDrawer ? "الكلمة: " + state.secretWord : "استعد للتخمين...";
      $("draw-controls-area").style.display = isDrawer ? "block" : "none";
      $("draw-wait-area").style.display = isDrawer ? "none" : "block";
      $("btn-finish-draw").style.display = isDrawer ? "inline-flex" : "none";
      if (drawPad) drawPad.setLocked(!isDrawer);
      return;
    }

    if (isFullscreen) toggleFullscreen(false);

    if (state.phase === "guess") {
      showStage("stage-guess");
      $("guess-drawer-label").textContent = "رسمة: " + drawerName;
      window.DrawEngine.renderOpsToCanvas($("guess-canvas"), state.ops);
      renderPlayersList("guess-players", state);

      const feed = $("guess-feed");
      feed.innerHTML = "";
      state.guesses.forEach((g) => {
        const div = document.createElement("div");
        div.className = "guess-item" + (g.correct ? " correct" : "");
        div.textContent = g.name + ": " + g.text;
        feed.appendChild(div);
      });
      feed.scrollTop = feed.scrollHeight;

      const alreadyCorrect = state.correctIds.includes(state.youId);
      $("guess-form").style.display = isDrawer || alreadyCorrect ? "none" : "flex";
      $("guess-note").textContent = isDrawer
        ? "كلمتك: " + state.secretWord + " — انتظر توقعات اللاعبين!"
        : alreadyCorrect
        ? "عاش! خمنت الكلمة صح (+1 نقطة ليك وللرسام)"
        : "اكتب توقعك للكلمة:";
      return;
    }

    if (state.phase === "reveal") {
      showStage("stage-reveal");
      $("reveal-word").textContent = state.secretWord;
      window.DrawEngine.renderOpsToCanvas($("reveal-canvas"), state.ops);
      renderPlayersList("reveal-players", state);
    }
  }

  // ===== مين الجاسوس؟ =====
  function renderSpy(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "spy_show") {
      showStage("stage-spy-show");
      $("spy-show-note").textContent = g.isSpy
        ? "أنت الجاسوس! كلمتك مختلفة عن الباقي — حاول تندمج وما تبانش."
        : "الكل معاه نفس الكلمة... إلا واحد جاسوس. اكتب تلميح ذكي بعدين.";
      $("spy-secret-word").textContent = spyRevealed ? g.myWord : "•••••";
      $("spy-secret-word").classList.toggle("masked", !spyRevealed);
      $("btn-spy-reveal").textContent = spyRevealed ? "اخفِ كلمتي" : "اكشف كلمتي";
      $("btn-spy-ready").disabled = g.ready;
      $("btn-spy-ready").textContent = g.ready ? "جاهز ✓" : "شفت كلمتي — جاهز";
      $("spy-ready-strip").innerHTML =
        "<span class='player-chip'>" + g.readyCount + " / " + g.readyTotal + " جاهزين</span>";
      return;
    }

    if (state.phase === "spy_clues") {
      showStage("stage-spy-clues");
      $("spy-clue-note").textContent = "كلمتك: " + g.myWord + " — اكتب كلمة واحدة توصفها من غير ما تفضحها.";
      $("spy-clue-form").style.display = g.hasClue ? "none" : "flex";
      $("spy-clue-strip").innerHTML =
        "<span class='player-chip'>" + g.clueCount + " / " + g.totalPlayers + " كتبوا تلميح</span>";
      return;
    }

    if (state.phase === "spy_vote") {
      showStage("stage-spy-vote");
      const list = $("spy-clues-list");
      list.innerHTML = "";
      g.clues.forEach((c) => {
        const d = document.createElement("div");
        d.className = "guess-item";
        d.textContent = c.name + ": " + c.text;
        list.appendChild(d);
      });

      const box = $("spy-vote-buttons");
      box.innerHTML = "";
      state.players
        .filter((p) => p.id !== state.youId)
        .forEach((p) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn btn-sm";
          b.textContent = "صوّت لـ " + p.name;
          b.disabled = g.voted;
          b.addEventListener("click", () => {
            socket.emit("spyVote", { targetId: p.id }, (r) => {
              if (r && r.error) showToast(r.error);
            });
          });
          box.appendChild(b);
        });
      $("spy-vote-note").textContent = g.voted
        ? "تم تسجيل صوتك — في انتظار الباقي (" + g.voteCount + " / " + g.totalPlayers + ")"
        : "اختار مين الجاسوس في رأيك (" + g.voteCount + " / " + g.totalPlayers + " صوّتوا)";
      return;
    }

    if (state.phase === "spy_result" || state.phase === "results") {
      if (state.phase === "spy_result") showStage("stage-spy-result");
      const r = g.result;
      if (!r) return;
      const spyName = playerName(state, r.spyId);
      $("spy-result-title").textContent = r.caught ? "🎉 تم القبض على الجاسوس!" : "😈 الجاسوس هرب!";
      $("spy-result-detail").innerHTML =
        "الجاسوس كان: <strong>" +
        spyName +
        "</strong> — كلمة الجواسيس: <strong>" +
        r.spyWord +
        "</strong> — كلمة الباقي: <strong>" +
        r.word +
        "</strong>";
      renderPlayersList("spy-result-players", state);
    }
  }

  // ===== كمل القصة =====
  function renderStory(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "story_write") {
      showStage("stage-story-write");
      $("story-turn-label").textContent =
        "دور " + (g.written + 1) + " من " + g.total + " — بيكتب: " + playerName(state, g.currentWriterId);
      $("story-prev").textContent = g.prevText;
      $("story-my-turn").style.display = g.isMyTurn ? "block" : "none";
      $("story-wait-note").style.display = g.isMyTurn ? "none" : "block";
      if (!g.isMyTurn) {
        $("story-wait-note").textContent = "استنى " + playerName(state, g.currentWriterId) + " يكتب سطره...";
      }
      return;
    }

    if (state.phase === "story_vote") {
      showStage("stage-story-vote");
      const box = $("story-lines-list");
      box.innerHTML = "";
      g.chain.forEach((line, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "story-line" + (g.myVote === idx ? " voted" : "");
        b.disabled = line.playerId === state.youId || g.myVote !== -1;
        const t = document.createElement("span");
        t.textContent = line.text;
        const a = document.createElement("span");
        a.className = "line-author";
        a.textContent = "— " + line.name;
        b.append(t, a);
        b.addEventListener("click", () => {
          socket.emit("storyVote", { index: idx }, (r) => {
            if (r && r.error) showToast(r.error);
          });
        });
        box.appendChild(b);
      });
      return;
    }

    if (state.phase === "story_result" || state.phase === "results") {
      if (state.phase === "story_result") showStage("stage-story-result");
      const box = $("story-full");
      box.innerHTML = "";
      const h = document.createElement("h3");
      h.className = "article-title";
      h.textContent = "حكاية الحارة — نسخة الليلة";
      box.appendChild(h);
      const body = document.createElement("p");
      body.className = "article-body";
      body.textContent = g.chain.map((l) => l.text).join(" ");
      box.appendChild(body);
      const by = document.createElement("div");
      by.className = "article-byline";
      by.textContent = "بأقلام: " + g.chain.map((l) => l.name).join(" • ");
      box.appendChild(by);

      const r = g.result;
      if (r && r.winnerIndex !== null && r.winnerIndex >= 0) {
        const line = g.chain[r.winnerIndex];
        $("story-winner").textContent = "أضحك سطر كان لـ " + line.name + " (+2 نقطة) 🏆";
      } else {
        $("story-winner").textContent = "مفيش أصوات كفاية — الجولة خلصت!";
      }
    }
  }

  // ===== تلميح واحد =====
  function renderClue(state) {
    const g = state.game;
    if (!g) return;
    const guesserName = playerName(state, g.guesserId);

    if (state.phase === "clue_write") {
      showStage("stage-clue-write");
      $("clue-turn-label").textContent =
        "دور " + (g.turnIndex + 1) + " من " + g.totalTurns + " — المخمّن: " + guesserName;
      $("clue-word-box").style.display = g.isGuesser ? "none" : "block";
      $("clue-form").style.display = g.isGuesser || g.hasClue ? "none" : "flex";
      $("clue-secret-word").textContent = g.word;
      $("clue-wait-note").textContent = g.isGuesser
        ? "أنت المخمّن! استنى التلميحات من اللاعبين..."
        : g.hasClue
        ? "تم إرسال تلميحك — استنى الباقي (" + g.clueCount + " / " + g.writersTotal + ")"
        : "اكتب تلميح من كلمة واحدة بس. التلميح المتكرر بيتلغي!";
      return;
    }

    if (state.phase === "clue_guess") {
      showStage("stage-clue-guess");
      const list = $("clue-list");
      list.innerHTML = "";
      g.clues.forEach((c) => {
        const d = document.createElement("div");
        d.className = "guess-item" + (c.cancelled ? " correct" : "");
        d.textContent = c.cancelled ? "🏳️ " + c.text + " — ملغي (متكرر)" : "💡 " + c.text + " — " + c.name;
        list.appendChild(d);
      });
      $("clue-guess-form").style.display = g.isGuesser ? "flex" : "none";
      $("clue-guess-note").textContent = g.isGuesser
        ? "خمّن الكلمة السرية من التلميحات — عندك 45 ثانية."
        : "المخمّن (" + guesserName + ") بيفكر... استعد للدور الجاي.";
      return;
    }

    if (state.phase === "clue_result" || state.phase === "results") {
      if (state.phase === "clue_result") showStage("stage-clue-result");
      const r = g.result;
      if (!r) return;
      $("clue-result-word").textContent = "الكلمة: " + r.word;
      $("clue-result-note").textContent = r.correct
        ? "🎉 " + guesserName + " خمّن صح! (+2 ليه و +1 لكل صاحب تلميح صالح)"
        : "❌ " + guesserName + " مخمّنش صح" + (r.guess ? " (قال: " + r.guess + ")" : "") + " — (+1 لكل صاحب تلميح صالح)";
      renderPlayersList("clue-result-players", state);
    }
  }

  // ===== أسرع إجابة =====
  function buildCatFields() {
    const box = $("cat-fields");
    if (!box || box.dataset.built) return;
    box.dataset.built = "1";
    window.RoomEngine.CATS.forEach((cat, i) => {
      const wrap = document.createElement("div");
      wrap.className = "cat-field";
      const label = document.createElement("label");
      label.htmlFor = "cat-input-" + i;
      label.textContent = cat;
      const inp = document.createElement("input");
      inp.id = "cat-input-" + i;
      inp.className = "input";
      inp.type = "text";
      inp.maxLength = 24;
      inp.autocomplete = "off";
      inp.dataset.cat = cat;
      wrap.append(label, inp);
      box.appendChild(wrap);
    });
  }

  function resetCatInputs() {
    window.RoomEngine.CATS.forEach((cat, i) => {
      const el = $("cat-input-" + i);
      if (el) el.value = "";
    });
  }

  function renderCategories(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "cat_fill") {
      showStage("stage-cat-fill");
      $("cat-letter").textContent = g.letter;
      $("cat-round-note").textContent =
        "الجولة " + Math.min(g.round, g.rounds) + " من " + g.rounds + " — لازم كل إجابة تبدأ بحرف «" + g.letter + "»";
      const inputs = window.RoomEngine.CATS.map((c, i) => $("cat-input-" + i));
      inputs.forEach((inp) => {
        if (inp) inp.disabled = g.submitted;
      });
      $("btn-cat-submit").disabled = g.submitted;
      $("btn-cat-submit").textContent = g.submitted ? "تم التسليم ✓" : "خلصت — أوقف الساعة!";
      $("cat-note").textContent = g.submitted
        ? "تم تسليم إجاباتك — في انتظار الباقي (" + g.submitCount + " / " + g.totalPlayers + ")"
        : "أول واحد يسلّم بيبدأ عدّ 12 ثانية للباقي — سرّع!";
      return;
    }

    if (state.phase === "cat_score" || state.phase === "results") {
      if (state.phase === "cat_score") showStage("stage-cat-score");
      const wrap = $("cat-score-table");
      wrap.innerHTML = "";
      const table = document.createElement("table");
      table.className = "cat-score-table";

      const thead = document.createElement("thead");
      const hr = document.createElement("tr");
      const th0 = document.createElement("th");
      th0.textContent = "اللاعب";
      hr.appendChild(th0);
      window.RoomEngine.CATS.forEach((c) => {
        const th = document.createElement("th");
        th.textContent = c;
        hr.appendChild(th);
      });
      const tht = document.createElement("th");
      tht.textContent = "نقاط الجولة";
      hr.appendChild(tht);
      thead.appendChild(hr);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      state.players.forEach((p) => {
        const tr = document.createElement("tr");
        const tdName = document.createElement("td");
        tdName.textContent = p.name + (p.id === state.youId ? " (أنت)" : "");
        tr.appendChild(tdName);
        let total = 0;
        window.RoomEngine.CATS.forEach((c) => {
          const td = document.createElement("td");
          const cell = g.scored && g.scored[p.id] ? g.scored[p.id][c] : null;
          if (cell && cell.text) {
            td.textContent = cell.text + " (" + cell.points + ")";
            td.className = cell.duplicate ? "dup" : "win";
            total += cell.points;
          } else {
            td.textContent = "—";
          }
          tr.appendChild(td);
        });
        const tdTotal = document.createElement("td");
        tdTotal.textContent = total + "";
        tr.appendChild(tdTotal);
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
    }
  }

  // ===== حقيقة وكذبة =====
  function setTTLie(i) {
    ttLie = i;
    document.querySelectorAll(".tt-lie").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.lie) === i);
    });
  }

  function renderTwoTruths(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "tt_write") {
      showStage("stage-tt-write");
      ["tt-s1", "tt-s2", "tt-s3"].forEach((id) => {
        const el = $(id);
        if (el) el.disabled = g.submitted;
      });
      document.querySelectorAll(".tt-lie").forEach((b) => (b.disabled = g.submitted));
      $("btn-tt-submit").disabled = g.submitted;
      $("btn-tt-submit").textContent = g.submitted ? "تم التسليم ✓" : "سلّم جملّي";
      $("tt-write-note").textContent = g.submitted
        ? "تم تسليم جملّك — في انتظار الباقي (" + g.submitCount + " / " + g.totalPlayers + ")"
        : "لازم 3 جمل + تحديد الكذبة. جملّك بتظهر للكل بعد كده.";
      return;
    }

    if (state.phase === "tt_vote") {
      showStage("stage-tt-vote");
      const box = $("tt-vote-list");
      box.innerHTML = "";
      g.entries
        .filter((e) => !e.isMine)
        .forEach((e) => {
          const block = document.createElement("div");
          block.className = "tt-player-block";
          const name = document.createElement("span");
          name.className = "tt-player-name";
          name.textContent = e.name + (e.myPick !== -1 ? " — اخترت الجملة " + (e.myPick + 1) : "");
          block.appendChild(name);
          e.statements.forEach((s, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "tt-stmt" + (e.myPick === i ? " picked" : "");
            b.textContent = s;
            b.disabled = e.myPick !== -1;
            b.addEventListener("click", () => {
              socket.emit("ttVote", { authorId: e.playerId, index: i }, (r) => {
                if (r && r.error) showToast(r.error);
              });
            });
            block.appendChild(b);
          });
          box.appendChild(block);
        });
      return;
    }

    if (state.phase === "tt_result" || state.phase === "results") {
      if (state.phase === "tt_result") showStage("stage-tt-result");
      const box = $("tt-result-list");
      box.innerHTML = "";
      g.result.forEach((e) => {
        const block = document.createElement("div");
        block.className = "tt-player-block";
        const name = document.createElement("span");
        name.className = "tt-player-name";
        name.textContent = e.name;
        block.appendChild(name);
        e.statements.forEach((s, i) => {
          const d = document.createElement("div");
          d.className = "tt-stmt" + (i === e.lieIndex ? " lie was-lie" : "");
          d.textContent = s;
          block.appendChild(d);
        });
        box.appendChild(block);
      });
    }
  }

  // ===== الصحفي الساخر =====
  function renderHeadline(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "hl_write") {
      showStage("stage-hl-write");
      $("hl-prompt").textContent = g.prompt;
      const inp = $("hl-input");
      if (inp) inp.disabled = g.submitted;
      $("btn-hl-submit").disabled = g.submitted;
      $("btn-hl-submit").textContent = g.submitted ? "تم النشر ✓" : "انشر العنوان";
      $("hl-write-note").textContent = g.submitted
        ? "تم نشر عنوانك — في انتظار الباقي (" + g.submitCount + " / " + g.totalPlayers + ")"
        : "العنوان الأضحك بياخد +2 نقطة.";
      return;
    }

    if (state.phase === "hl_vote") {
      showStage("stage-hl-vote");
      const box = $("hl-vote-list");
      box.innerHTML = "";
      g.entries.forEach((e) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "headline-item" + (g.myVote === e.index ? " voted" : "");
        b.disabled = e.isMine || g.myVote !== -1;
        const t = document.createElement("span");
        t.textContent = e.text;
        const a = document.createElement("span");
        a.className = "headline-author";
        a.textContent = e.isMine ? "— عنوانك" : "— " + e.name;
        b.append(t, a);
        b.addEventListener("click", () => {
          socket.emit("hlVote", { index: e.index }, (r) => {
            if (r && r.error) showToast(r.error);
          });
        });
        box.appendChild(b);
      });
      return;
    }

    if (state.phase === "hl_result" || state.phase === "results") {
      if (state.phase === "hl_result") showStage("stage-hl-result");
      const box = $("hl-result-box");
      box.innerHTML = "";
      const best = g.result && g.result.winnerIndex !== null ? g.entries[g.result.winnerIndex] : null;
      if (best) {
        const win = document.createElement("div");
        win.className = "headline-item winner";
        win.textContent = best.text;
        const a = document.createElement("span");
        a.className = "headline-author";
        a.textContent = "🏆 أضحك مانشيت — " + best.name + " (+2)";
        win.appendChild(a);
        box.appendChild(win);
      }
      const rest = document.createElement("div");
      rest.className = "headline-list";
      rest.style.marginTop = "10px";
      g.entries.forEach((e) => {
        if (best && e.index === best.index) return;
        const d = document.createElement("div");
        d.className = "headline-item";
        d.textContent = e.text;
        const a = document.createElement("span");
        a.className = "headline-author";
        a.textContent = "— " + e.name;
        d.appendChild(a);
        rest.appendChild(d);
      });
      box.appendChild(rest);
    }
  }

  // ===== احكي بالإيموجي =====
  function renderEmoji(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "emoji_write") {
      showStage("stage-emoji-write");
      $("emoji-my-word").textContent = g.myWord || "—";
      const inp = $("emoji-input");
      if (inp) inp.disabled = g.submitted;
      $("btn-emoji-submit").disabled = g.submitted;
      $("btn-emoji-submit").textContent = g.submitted ? "تم الإرسال ✓" : "ابعث الإيموجي";
      $("emoji-write-note").textContent = g.submitted
        ? "تم إرسال إيموجيك — في انتظار الباقي (" + g.submitCount + " / " + g.totalPlayers + ")"
        : "كل لاعب عنده فيلم/مثل مختلف — خلي إيموجيك واضح للباقي.";
      return;
    }

    if (state.phase === "emoji_guess") {
      showStage("stage-emoji-guess");
      $("emoji-show").textContent = g.currentEmojis;
      $("emoji-author").textContent =
        "صاحب الإيموجي: " + g.currentName + " — الخمّان (" + g.guessCount + " / " + (g.totalPlayers - 1) + ")";
      const form = $("emoji-guess-form");
      form.style.display = g.isAuthor || g.hasGuessed ? "none" : "flex";
      $("emoji-guess-note").textContent = g.isAuthor
        ? "إيموجيك بتاعك — استنى الباقي يخمنوا: " + g.myWord
        : g.hasGuessed
        ? "تم إرسال توقعك — استنى الباقي..."
        : "خمّن الفيلم أو المثل من الإيموجي.";
      return;
    }

    if (state.phase === "emoji_result" || state.phase === "results") {
      if (state.phase === "emoji_result") showStage("stage-emoji-result");
      const box = $("emoji-log");
      box.innerHTML = "";
      g.log.forEach((item) => {
        const row = document.createElement("div");
        row.className = "emoji-log-item";
        const seq = document.createElement("span");
        seq.className = "emoji-seq";
        seq.textContent = item.emojis;
        const meta = document.createElement("span");
        meta.className = "emoji-meta";
        meta.textContent =
          item.name + " — " + item.word + " — خمنوا صح: " + item.correctCount + " (+2 لكل واحد)";
        row.append(seq, meta);
        box.appendChild(row);
      });
    }
  }

  // ===== الرسم التتابعي =====
  function renderChain(state) {
    const g = state.game;
    if (!g) return;
    const drawerName = playerName(state, g.currentDrawerId);

    if (state.phase === "chain_draw") {
      showStage("stage-chain-draw");
      $("chain-label").textContent =
        "الرسم التتابعي — الخطوة " + g.step + " من " + g.total;
      $("chain-prompt").textContent = "الموضوع: " + g.prompt;
      const isMine = g.isMyTurn;
      $("chain-controls").style.display = isMine ? "block" : "none";
      $("chain-wait-note").style.display = isMine ? "none" : "block";
      if (!isMine) $("chain-wait-note").textContent = "استنى " + drawerName + " يرسم ويضيف على اللوحة...";

      if (chainPad) {
        if (lastRenderedTurn !== -1000 - g.step) {
          lastRenderedTurn = -1000 - g.step;
          chainPad.setOps(g.ops || []);
        }
        chainPad.setLocked(!isMine);
      }
      return;
    }

    if (state.phase === "chain_result" || state.phase === "results") {
      if (state.phase === "chain_result") showStage("stage-chain-result");
      const wrap = $("chain-result-wrap");
      wrap.innerHTML = "";
      g.snapshots.forEach((snap, i) => {
        const card = document.createElement("div");
        card.className = "chain-shot";
        const label = document.createElement("span");
        label.className = "chain-shot-label";
        label.textContent = "بعد رسم " + playerName(state, snap.playerId) + " (الخطوة " + (i + 1) + ")";
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 400;
        card.append(label, canvas);
        wrap.appendChild(card);
        window.DrawEngine.renderOpsToCanvas(canvas, snap.ops);
      });
    }
  }

  // ===== مين يعرف أكتر؟ =====
  function renderAuction(state) {
    const g = state.game;
    if (!g) return;

    if (state.phase === "auction_bid") {
      showStage("stage-auction-bid");
      $("auction-question").textContent = g.question;
      const inp = $("auction-bid-input");
      if (inp) inp.disabled = g.myBid > 0;
      $("btn-auction-bid").disabled = g.myBid > 0;
      $("btn-auction-bid").textContent = g.myBid > 0 ? "تم التزايد ✓ (" + g.myBid + ")" : "زايد";
      $("auction-bid-note").textContent =
        "زايد (" + g.bidCount + " / " + g.totalPlayers + ") — أعلى مزايدة بتكسب التحدي.";
      return;
    }

    if (state.phase === "auction_answer") {
      showStage("stage-auction-answer");
      $("auction-question-2").textContent = g.question;
      const winnerName = playerName(state, g.winnerId);
      $("auction-answer-title").textContent = g.isWinner
        ? "إنت الفايز! نفّذ " + g.winningBid + " إجابة"
        : "استنى " + winnerName + " ينفّذ التحدي";
      $("auction-answer-note").textContent = g.isWinner
        ? "اكتب على الأقل " + g.winningBid + " إجابة صحيحة مفصولة بفاصلة — كل إجابة صح +1 نقطة (بحد أقصى المزايدة)."
        : "المزايدة الفايزة: " + g.winningBid + " — مين هيعرف يجيبهم؟";
      $("auction-answer-area").style.display = g.isWinner ? "block" : "none";
      return;
    }

    if (state.phase === "auction_result" || state.phase === "results") {
      if (state.phase === "auction_result") showStage("stage-auction-result");
      const box = $("auction-result-box");
      box.innerHTML = "";
      const r = g.result;
      if (!r) return;
      const banner = document.createElement("div");
      banner.className = "result-banner";
      banner.textContent =
        "المزايدة: " + r.bid + " — كتب " + r.count + " إجابة — خد " + r.points + " نقطة";
      box.appendChild(banner);
      const list = document.createElement("div");
      list.className = "guess-feed";
      list.style.maxHeight = "none";
      r.items.forEach((it) => {
        const d = document.createElement("div");
        d.className = "guess-item correct";
        d.textContent = "✔ " + it;
        list.appendChild(d);
      });
      if (!r.items.length) {
        const d = document.createElement("div");
        d.className = "guess-item";
        d.textContent = "مفيش إجابات — التحدي فشل!";
        list.appendChild(d);
      }
      box.appendChild(list);
    }
  }

  // ===== الموزع الرئيسي =====
  function uiKeyOf(state) {
    const g = state.game || {};
    return [
      state.gameId,
      state.phase,
      g.turnIndex !== undefined ? g.turnIndex : g.idx !== undefined ? g.idx : 0,
      g.round || 0,
    ].join("|");
  }

  function renderState(state) {
    currentState = state;
    renderGamesCatalog();

    if (!state) {
      showStage("stage-entry");
      return;
    }

    const key = uiKeyOf(state);
    if (key !== lastUiKey) {
      lastUiKey = key;
      spyRevealed = false;
      if (state.phase === "cat_fill") resetCatInputs();
      if (state.phase === "tt_write" && state.game && !state.game.submitted) {
        ["tt-s1", "tt-s2", "tt-s3"].forEach((id) => {
          const el = $(id);
          if (el) el.value = "";
        });
        setTTLie(0);
      }
      if (state.phase === "hl_write") {
        const hli = $("hl-input");
        if (hli) hli.value = "";
      }
      if (state.phase === "emoji_write") {
        const ei = $("emoji-input");
        if (ei) ei.value = "";
      }
      if (state.phase === "emoji_guess") {
        const egi = $("emoji-guess-input");
        if (egi) egi.value = "";
      }
      if (state.phase === "auction_bid") {
        const ai = $("auction-bid-input");
        if (ai) ai.value = "";
      }
      if (state.phase === "story_write" && state.game && state.game.isMyTurn) {
        const si = $("story-input");
        if (si) si.value = "";
      }
    }

    startCountdown(state.phaseEndsAt || 0);

    if (state.phase === "lobby") {
      showStage("stage-lobby");
      $("lobby-code").textContent = state.code;
      const joinUrl = location.origin + location.pathname + "?room=" + state.code;
      const qr = window.qrDataUrl ? window.qrDataUrl(joinUrl, 5) : "";
      if (qr) $("lobby-qr").src = qr;
      $("lobby-wa").href =
        "https://wa.me/?text=" +
        encodeURIComponent("تعالوا نلعب في جريدة الحارة! كود الغرفة: " + state.code + "\n" + joinUrl);
      renderPlayersList("lobby-players", state);

      const isHost = state.youId === state.hostId;
      const startBtn = $("btn-start-game");
      const activeCount = state.players.filter((p) => p.connected).length;
      startBtn.style.display = isHost ? "inline-flex" : "none";
      startBtn.disabled = activeCount < 2;
      $("lobby-wait-note").textContent = isHost
        ? activeCount < 2
          ? "في انتظار دخول لاعب واحد على الأقل للبدء..."
          : "الجلسة جاهزة! اضغط ابدأ اللعبة."
        : "في انتظار صانع الغرفة يبدأ اللعبة...";
      return;
    }

    if (state.phase === "results") {
      showStage("stage-results");
      const list = $("results-list");
      list.innerHTML = "";
      const sorted = state.players.slice().sort((a, b) => b.score - a.score);
      sorted.forEach((p, idx) => {
        const row = document.createElement("div");
        row.className = "guess-item" + (idx === 0 ? " correct" : "");
        row.textContent = (idx + 1) + ". " + p.name + " — " + p.score + " نقطة";
        list.appendChild(row);
      });
      $("btn-new-game").style.display = state.youId === state.hostId ? "inline-flex" : "none";

      // عرض ملخص اللعبة لو متاح
      if (state.gameId === "spy" && state.game) renderSpy(state);
      if (state.gameId === "story" && state.game) renderStory(state);
      if (state.gameId === "one_clue" && state.game) renderClue(state);
      if (state.gameId === "categories" && state.game) renderCategories(state);
      if (state.gameId === "two_truths" && state.game) renderTwoTruths(state);
      if (state.gameId === "headline" && state.game) renderHeadline(state);
      if (state.gameId === "emoji_story" && state.game) renderEmoji(state);
      if (state.gameId === "chain_draw" && state.game) renderChain(state);
      if (state.gameId === "auction" && state.game) renderAuction(state);
      return;
    }

    if (state.gameId === "draw_guess") return renderDrawGuess(state);
    if (state.gameId === "spy") return renderSpy(state);
    if (state.gameId === "story") return renderStory(state);
    if (state.gameId === "one_clue") return renderClue(state);
    if (state.gameId === "categories") return renderCategories(state);
    if (state.gameId === "two_truths") return renderTwoTruths(state);
    if (state.gameId === "headline") return renderHeadline(state);
    if (state.gameId === "emoji_story") return renderEmoji(state);
    if (state.gameId === "chain_draw") return renderChain(state);
    if (state.gameId === "auction") return renderAuction(state);
  }

  // ===== لوحة الرسم =====
  function toggleFullscreen(force) {
    isFullscreen = typeof force === "boolean" ? force : !isFullscreen;
    const ws = $("draw-workspace");
    if (ws) ws.classList.toggle("is-fullscreen", isFullscreen);
    const btn = $("btn-fullscreen");
    if (btn) btn.textContent = isFullscreen ? "تصغير الشاشة" : "تكبير شاشة الرسم";
  }

  function initDrawTools() {
    const canvas = $("draw-canvas");
    const stage = $("canvas-stage");
    let syncTimeout = null;

    drawPad = window.DrawEngine.createPad(canvas, stage, (ops) => {
      try {
        sessionStorage.setItem("jrd_draft_ops", JSON.stringify(ops.slice(-150)));
      } catch (_) {}
      clearTimeout(syncTimeout);
      syncTimeout = setTimeout(() => {
        if (currentState && currentState.phase === "draw" && currentState.currentDrawerId === currentState.youId) {
          socket.emit("syncDrawing", { ops });
        }
      }, 450);
    });

    const colors = ["#2b2118", "#8c2d19", "#1d4ed8", "#2d5a38", "#b07d2b", "#6b21a8", "#0f766e", "#ffffff"];
    const pal = $("draw-colors");
    colors.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "color-dot" + (i === 0 ? " active" : "");
      b.style.background = c;
      b.addEventListener("click", () => {
        pal.querySelectorAll(".color-dot").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        drawPad.setColor(c);
      });
      pal.appendChild(b);
    });

    $("draw-size").addEventListener("change", (e) => drawPad.setSize(e.target.value));
    $("tool-pen").addEventListener("click", () => drawPad.setTool("pen"));
    $("tool-fill").addEventListener("click", () => drawPad.setTool("fill"));
    $("tool-eraser").addEventListener("click", () => drawPad.setTool("eraser"));
    $("tool-pan").addEventListener("click", () => drawPad.setTool("pan"));
    $("tool-undo").addEventListener("click", () => drawPad.undo());
    $("tool-redo").addEventListener("click", () => drawPad.redo());
    $("tool-clear").addEventListener("click", () => drawPad.clear());
    $("btn-fullscreen").addEventListener("click", () => toggleFullscreen());

    $("zoom-in").addEventListener("click", () => {
      const z = drawPad.setZoom(drawPad.getZoom() + 0.5);
      $("zoom-label").textContent = z.toFixed(1) + "x";
    });
    $("zoom-out").addEventListener("click", () => {
      const z = drawPad.setZoom(drawPad.getZoom() - 0.5);
      $("zoom-label").textContent = z.toFixed(1) + "x";
    });

    $("btn-finish-draw").addEventListener("click", () => {
      socket.emit("finishDrawing", { ops: drawPad.getOps() }, (r) => {
        if (r && r.error) showToast(r.error);
      });
    });
  }

  function initChainTools() {
    const canvas = $("chain-canvas");
    const stage = $("chain-canvas-stage");
    if (!canvas) return;

    chainPad = window.DrawEngine.createPad(canvas, stage, (ops) => {
      clearTimeout(chainSyncTimer);
      chainSyncTimer = setTimeout(() => {
        if (
          currentState &&
          currentState.phase === "chain_draw" &&
          currentState.game &&
          currentState.game.isMyTurn
        ) {
          socket.emit("chainSync", { ops });
        }
      }, 400);
    });

    const colors = ["#2b2118", "#8c2d19", "#1d4ed8", "#2d5a38", "#b07d2b", "#6b21a8", "#0f766e", "#ffffff"];
    const pal = $("chain-colors");
    colors.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "color-dot" + (i === 0 ? " active" : "");
      b.style.background = c;
      b.addEventListener("click", () => {
        pal.querySelectorAll(".color-dot").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        chainPad.setColor(c);
      });
      pal.appendChild(b);
    });

    $("chain-undo").addEventListener("click", () => chainPad.undo());
    $("chain-clear").addEventListener("click", () => chainPad.clear());
    $("btn-chain-finish").addEventListener("click", () => {
      socket.emit("chainFinish", { ops: chainPad.getOps() }, (r) => {
        if (r && r.error) showToast(r.error);
      });
    });
  }

  // ===== الأحداث =====
  function initEvents() {
    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab));
    });

    document.querySelectorAll("[data-paper-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        paperMode = b.dataset.paperMode;
        document.querySelectorAll("[data-paper-mode]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        renderNewspaper();
      });
    });

    $("paper-cat-filter").addEventListener("change", (e) => {
      paperCat = e.target.value;
      renderNewspaper();
    });

    $("btn-create-room").addEventListener("click", () => {
      const name = $("player-name").value.trim();
      if (!name) return showToast("اكتب اسمك الأول");
      requestWakeLock();
      socket.emit("createRoom", { name }, (res) => {
        if (res && res.error) return showToast(res.error);
        showToast("تم فتح الغرفة: " + res.code);
      });
    });

    $("btn-join-room").addEventListener("click", () => {
      const name = $("player-name").value.trim();
      const code = $("join-code").value.trim().toUpperCase();
      if (!name) return showToast("اكتب اسمك الأول");
      if (code.length !== 4) return showToast("اكتب كود الغرفة من 4 حروف");
      socket.emit("joinRoom", { name, code }, (res) => {
        if (res && res.error) return showToast(res.error);
        showToast("أهلاً بك في الغرفة!");
      });
    });

    $("btn-copy-code").addEventListener("click", async () => {
      if (!currentState) return;
      try {
        await navigator.clipboard.writeText(currentState.code);
        showToast("تم نسخ الكود: " + currentState.code);
      } catch (_) {
        showToast("الكود: " + currentState.code);
      }
    });

    $("btn-start-game").addEventListener("click", () => {
      socket.emit("startGame", {}, (r) => {
        if (r && r.error) showToast(r.error);
      });
    });

    $("guess-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("guess-input");
      const text = inp.value.trim();
      if (!text) return;
      socket.emit("submitGuess", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    $("btn-new-game").addEventListener("click", () => {
      socket.emit("newGame", {}, (r) => {
        if (r && r.error) showToast(r.error);
      });
    });

    $("btn-leave-room").addEventListener("click", () => {
      socket.reset();
      currentState = null;
      lastUiKey = "";
      renderState(null);
      showToast("خرجت من الغرفة");
    });

    // مين الجاسوس؟
    $("btn-spy-reveal").addEventListener("click", () => {
      spyRevealed = !spyRevealed;
      if (currentState && currentState.game) {
        $("spy-secret-word").textContent = spyRevealed ? currentState.game.myWord : "•••••";
        $("spy-secret-word").classList.toggle("masked", !spyRevealed);
      }
      $("btn-spy-reveal").textContent = spyRevealed ? "اخفِ كلمتي" : "اكشف كلمتي";
    });

    $("btn-spy-ready").addEventListener("click", () => {
      socket.emit("spyReady", {}, (r) => {
        if (r && r.error) showToast(r.error);
      });
    });

    $("spy-clue-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("spy-clue-input");
      const text = inp.value.trim();
      if (!text) return;
      socket.emit("spyClue", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    // كمل القصة
    $("btn-story-submit").addEventListener("click", () => {
      const inp = $("story-input");
      const text = inp.value.trim();
      if (!text) return showToast("اكتب سطر واحد الأول");
      socket.emit("storyLine", { text }, (r) => {
        if (r && r.error) return showToast(r.error);
        inp.value = "";
      });
    });

    // تلميح واحد
    $("clue-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("clue-input");
      const text = inp.value.trim();
      if (!text) return;
      socket.emit("clueSubmit", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    $("clue-guess-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("clue-guess-input");
      const text = inp.value.trim();
      if (!text) return;
      socket.emit("clueGuess", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    // أسرع إجابة
    $("btn-cat-submit").addEventListener("click", () => {
      const answers = {};
      window.RoomEngine.CATS.forEach((cat, i) => {
        const el = $("cat-input-" + i);
        answers[cat] = el ? el.value.trim() : "";
      });
      socket.emit("catSubmit", { answers }, (r) => {
        if (r && r.error) showToast(r.error);
        else showToast("تم تسليم إجاباتك!");
      });
    });

    // حقيقة وكذبة
    document.querySelectorAll(".tt-lie").forEach((b) => {
      b.addEventListener("click", () => setTTLie(Number(b.dataset.lie)));
    });

    $("btn-tt-submit").addEventListener("click", () => {
      const statements = ["tt-s1", "tt-s2", "tt-s3"].map((id) => {
        const el = $(id);
        return el ? el.value.trim() : "";
      });
      if (statements.some((s) => !s)) return showToast("اكتب الجمل الثلاثة كلها");
      socket.emit("ttSubmit", { statements, lieIndex: ttLie }, (r) => {
        if (r && r.error) showToast(r.error);
        else showToast("تم تسليم جملّك!");
      });
    });

    // الصحفي الساخر
    $("btn-hl-submit").addEventListener("click", () => {
      const inp = $("hl-input");
      const text = inp.value.trim();
      if (!text) return showToast("اكتب عنوان مضحك الأول");
      socket.emit("hlSubmit", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    // احكي بالإيموجي
    $("btn-emoji-submit").addEventListener("click", () => {
      const inp = $("emoji-input");
      const text = inp.value.trim();
      if (!text) return showToast("اكتب شوية إيموجي الأول");
      socket.emit("emojiSubmit", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    $("emoji-guess-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("emoji-guess-input");
      const text = inp.value.trim();
      if (!text) return;
      socket.emit("emojiGuess", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    // مين يعرف أكتر؟
    $("btn-auction-bid").addEventListener("click", () => {
      const inp = $("auction-bid-input");
      const val = Number(inp.value);
      if (!val || val < 1 || val > 20) return showToast("اكتب رقم من 1 إلى 20");
      socket.emit("auctionBid", { bid: val }, (r) => {
        if (r && r.error) showToast(r.error);
        else showToast("تم التزايد بـ " + val + " إجابة!");
      });
    });

    $("btn-auction-answer").addEventListener("click", () => {
      const inp = $("auction-answer-input");
      const text = inp.value.trim();
      if (!text) return showToast("اكتب إجاباتك الأول");
      socket.emit("auctionAnswer", { text }, (r) => {
        if (r && r.error) showToast(r.error);
        else inp.value = "";
      });
    });

    socket.on("state", renderState);
    socket.on("news", (article) => {
      const saved = window.NewsStore.addArticle(article);
      if (saved) {
        renderNewspaper();
        showToast("خبر جديد في الجرنال: " + saved.title);
      }
    });
  }

  // ===== التشغيل =====
  document.addEventListener("DOMContentLoaded", () => {
    initMasthead();
    renderNewspaper();
    renderGamesCatalog();
    initEditor();
    initDrawTools();
    initChainTools();
    buildCatFields();
    initEvents();

    const params = new URLSearchParams(location.search);
    const roomParam = (params.get("room") || "").trim().toUpperCase();
    if (roomParam.length === 4) {
      $("join-code").value = roomParam;
      switchTab("view-games");
    }
  });
})();
