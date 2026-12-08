/* net.js — طبقة الاتصال P2P (PeerJS WebRTC + BroadcastChannel للتجربة المحلية) */

(function (global) {
  "use strict";

  const PREFIX = "jrd1-";
  const JOIN_TIMEOUT = 20000;
  const CALL_TIMEOUT = 20000;

  const ICE = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
      { urls: "stun:global.stun.twilio.com:3478" },
      { urls: "stun:stun.nextcloud.com:443" },
    ],
    iceCandidatePoolSize: 4,
  };

  const ACTIONS = {
    selectGame: (code, pid, d) => global.RoomEngine.selectGame(code, pid, d && d.gameId),
    startGame: (code, pid) => global.RoomEngine.startGame(code, pid),
    pickWord: (code, pid, d) => global.RoomEngine.pickWord(code, pid, d && d.word),
    syncDrawing: (code, pid, d) => global.RoomEngine.syncDrawing(code, pid, d && d.ops),
    finishDrawing: (code, pid, d) => global.RoomEngine.finishDrawing(code, pid, d && d.ops),
    submitGuess: (code, pid, d) => global.RoomEngine.submitGuess(code, pid, d && d.text),
    spyReady: (code, pid) => global.RoomEngine.spyReady(code, pid),
    spyClue: (code, pid, d) => global.RoomEngine.spyClue(code, pid, d && d.text),
    spyVote: (code, pid, d) => global.RoomEngine.spyVote(code, pid, d && d.targetId),
    storyLine: (code, pid, d) => global.RoomEngine.storyLine(code, pid, d && d.text),
    storyVote: (code, pid, d) => global.RoomEngine.storyVote(code, pid, d && d.index),
    clueSubmit: (code, pid, d) => global.RoomEngine.clueSubmit(code, pid, d && d.text),
    clueGuess: (code, pid, d) => global.RoomEngine.clueGuess(code, pid, d && d.text),
    catSubmit: (code, pid, d) => global.RoomEngine.catSubmit(code, pid, d && d.answers),
    ttSubmit: (code, pid, d) => global.RoomEngine.ttSubmit(code, pid, d),
    ttVote: (code, pid, d) => global.RoomEngine.ttVote(code, pid, d && d.authorId, d && d.index),
    hlSubmit: (code, pid, d) => global.RoomEngine.hlSubmit(code, pid, d && d.text),
    hlVote: (code, pid, d) => global.RoomEngine.hlVote(code, pid, d && d.index),
    emojiSubmit: (code, pid, d) => global.RoomEngine.emojiSubmit(code, pid, d && d.text),
    emojiGuess: (code, pid, d) => global.RoomEngine.emojiGuess(code, pid, d && d.text),
    chainSync: (code, pid, d) => global.RoomEngine.chainSync(code, pid, d && d.ops),
    chainFinish: (code, pid, d) => global.RoomEngine.chainFinish(code, pid, d && d.ops),
    auctionBid: (code, pid, d) => global.RoomEngine.auctionBid(code, pid, d && d.bid),
    auctionAnswer: (code, pid, d) => global.RoomEngine.auctionAnswer(code, pid, d && d.text),
    newGame: (code, pid) => global.RoomEngine.newGame(code, pid),
  };

  function NetSocket() {
    this.handlers = {};
    this.role = null; // 'host' | 'guest'
    this.peer = null;
    this.bc = null;
    this.code = null;
    this.playerId = null;
    this.hostConn = null;
    this.conns = new Map();
    this.pending = new Map();
    this.seq = 0;
  }

  NetSocket.prototype.on = function (ev, fn) {
    (this.handlers[ev] = this.handlers[ev] || []).push(fn);
    return this;
  };

  NetSocket.prototype.fire = function (ev, data) {
    const list = (this.handlers[ev] || []).slice();
    for (const fn of list) {
      try {
        fn(data);
      } catch (e) {
        console.error("[net]", ev, e);
      }
    }
  };

  NetSocket.prototype.emit = function (ev, data, cb) {
    if (ev === "createRoom") return this._createRoom(data, cb);
    if (ev === "joinRoom") return this._joinRoom(data, cb);
    if (ev === "publishNews") return this._publishNews(data);

    if (!this.role) {
      if (cb) cb({ error: "مش متصل بأي غرفة" });
      return;
    }

    if (this.role === "host") {
      const fn = ACTIONS[ev];
      const res = fn ? fn(this.code, this.playerId, data) : { error: "أمر غير معروف" };
      if (cb) cb(res);
      return;
    }

    const id = ++this.seq;
    if (cb) {
      const t = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          cb({ error: "انتهى وقت الاتصال بالمضيف" });
        }
      }, CALL_TIMEOUT);
      this.pending.set(id, (res) => {
        clearTimeout(t);
        cb(res);
      });
    }
    this._sendToHost({ t: "act", id, ev, data });
  };

  NetSocket.prototype._publishNews = function (article) {
    if (!this.role) return;
    if (this.role === "host") {
      this._broadcastPacket({ t: "news", article });
    } else {
      this._sendToHost({ t: "news", article });
    }
  };

  NetSocket.prototype._sendToHost = function (msg) {
    if (this.bc) {
      this.bc.postMessage({ from: this.guestId, to: "host", msg });
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  };

  NetSocket.prototype._broadcastPacket = function (msg) {
    for (const rec of this.conns.values()) {
      if (rec.kind === "bc" && this.bc) {
        this.bc.postMessage({ from: "host", to: rec.key, msg });
      } else if (rec.conn && rec.conn.open) {
        rec.conn.send(msg);
      }
    }
  };

  NetSocket.prototype._broadcastState = function (room) {
    this.fire("state", global.RoomEngine.publicView(room, this.playerId));
    for (const rec of this.conns.values()) {
      if (!rec.playerId) continue;
      const msg = { t: "state", state: global.RoomEngine.publicView(room, rec.playerId) };
      if (rec.kind === "bc" && this.bc) {
        this.bc.postMessage({ from: "host", to: rec.key, msg });
      } else if (rec.conn && rec.conn.open) {
        rec.conn.send(msg);
      }
    }
  };

  NetSocket.prototype._createRoom = function (data, cb) {
    this.reset();
    const res = global.RoomEngine.createRoom(data && data.name);
    if (res.error) return cb && cb(res);

    this.role = "host";
    this.code = res.room.code;
    this.playerId = res.playerId;

    global.RoomEngine.setBroadcaster((room) => this._broadcastState(room));

    // قناة محلية BroadcastChannel لنفس المتصفح/الجهاز
    if (typeof global.BroadcastChannel === "function") {
      this.bc = new global.BroadcastChannel("jrd-bc-" + this.code);
      this.bc.onmessage = (ev) => {
        const p = ev.data;
        if (!p || p.to !== "host") return;
        this._handleGuestMsg("bc:" + p.from, p.from, p.msg, "bc");
      };
    }

    if (typeof global.Peer !== "function") {
      // يشتغل محلياً عبر BroadcastChannel حتى لو PeerJS محجوب
      this._broadcastState(res.room);
      return cb && cb({ ok: true, code: this.code, playerId: this.playerId });
    }

    const peer = new global.Peer(PREFIX + this.code, { debug: 0, config: ICE });
    this.peer = peer;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      // حتى لو PeerJS تأخر، القناة المحلية شغالة
      this._broadcastState(res.room);
      if (cb) cb({ ok: true, code: this.code, playerId: this.playerId, localOnly: true });
    }, 10000);

    peer.on("open", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      this._broadcastState(res.room);
      if (cb) cb({ ok: true, code: this.code, playerId: this.playerId });
    });

    peer.on("connection", (conn) => {
      const key = "rtc:" + conn.peer;
      this.conns.set(key, { kind: "rtc", key, conn, playerId: null });
      conn.on("data", (msg) => this._handleGuestMsg(key, conn.peer, msg, "rtc", conn));
      conn.on("close", () => {
        const rec = this.conns.get(key);
        this.conns.delete(key);
        if (rec && rec.playerId) {
          const room = global.RoomEngine.setConnected(this.code, rec.playerId, false);
          if (room) this._broadcastState(room);
        }
      });
    });

    peer.on("error", (err) => {
      console.warn("[net] host peer error", err && err.type);
    });
  };

  NetSocket.prototype._handleGuestMsg = function (key, peerKey, msg, kind, conn) {
    if (!msg || typeof msg !== "object") return;
    let rec = this.conns.get(key);
    if (!rec) {
      rec = { kind, key: peerKey, conn: conn || null, playerId: null };
      this.conns.set(key, rec);
    }

    const sendBack = (payload) => {
      if (kind === "bc" && this.bc) {
        this.bc.postMessage({ from: "host", to: peerKey, msg: payload });
      } else if (rec.conn && rec.conn.open) {
        rec.conn.send(payload);
      }
    };

    if (msg.t === "join") {
      const r = global.RoomEngine.joinRoom(this.code, msg.name);
      if (r.error) return sendBack({ t: "joinRes", res: r });
      rec.playerId = r.playerId;
      sendBack({ t: "joinRes", res: { ok: true, code: this.code, playerId: r.playerId } });
      this._broadcastState(r.room);
      return;
    }

    if (msg.t === "act") {
      const fn = ACTIONS[msg.ev];
      const res = fn ? fn(this.code, rec.playerId, msg.data) : { error: "أمر غير معروف" };
      sendBack({ t: "ack", id: msg.id, res });
      return;
    }

    if (msg.t === "news" && msg.article) {
      this.fire("news", msg.article);
      // مرر الخبر لباقي اللاعبين في الغرفة
      for (const other of this.conns.values()) {
        if (other === rec) continue;
        if (other.kind === "bc" && this.bc) {
          this.bc.postMessage({ from: "host", to: other.key, msg });
        } else if (other.conn && other.conn.open) {
          other.conn.send(msg);
        }
      }
    }
  };

  NetSocket.prototype._joinRoom = function (data, cb) {
    this.reset();
    const code = String((data && data.code) || "").trim().toUpperCase();
    const name = String((data && data.name) || "").trim();
    if (!code || code.length !== 4) return cb && cb({ error: "اكتب كود الغرفة من 4 حروف" });
    if (!name) return cb && cb({ error: "اكتب اسمك الأول" });

    this.role = "guest";
    this.code = code;
    this.guestId = "g_" + Math.random().toString(36).slice(2, 9);

    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      if (res.error) this.reset();
      if (cb) cb(res);
    };

    const timeout = setTimeout(() => {
      finish({ error: "مقدرناش نوصل للغرفة — تأكد إن صانع الغرفة فاتح الصفحة" });
    }, JOIN_TIMEOUT);

    const handleHostMsg = (msg) => {
      if (!msg || typeof msg !== "object") return;
      if (msg.t === "joinRes") {
        if (msg.res && msg.res.ok) {
          this.playerId = msg.res.playerId;
          finish(msg.res);
        } else {
          finish(msg.res || { error: "فشل الانضمام" });
        }
      } else if (msg.t === "state") {
        this.fire("state", msg.state);
      } else if (msg.t === "ack") {
        const fn = this.pending.get(msg.id);
        if (fn) {
          this.pending.delete(msg.id);
          fn(msg.res);
        }
      } else if (msg.t === "news" && msg.article) {
        this.fire("news", msg.article);
      }
    };

    // 1) جرّب القناة المحلية أولاً (فورية على نفس الجهاز)
    if (typeof global.BroadcastChannel === "function") {
      this.bc = new global.BroadcastChannel("jrd-bc-" + code);
      this.bc.onmessage = (ev) => {
        const p = ev.data;
        if (!p || p.to !== this.guestId) return;
        handleHostMsg(p.msg);
      };
      this.bc.postMessage({ from: this.guestId, to: "host", msg: { t: "join", name } });
    }

    // 2) بالتوازي افتح WebRTC للأجهزة المختلفة
    if (typeof global.Peer !== "function") return;
    const peer = new global.Peer({ debug: 0, config: ICE });
    this.peer = peer;
    peer.on("open", () => {
      if (done) return;
      const conn = peer.connect(PREFIX + code, { reliable: true });
      this.hostConn = conn;
      conn.on("open", () => {
        if (done) return;
        // لو القناة المحلية ما ردتش، اقفلها واستخدم WebRTC
        if (this.bc) {
          try {
            this.bc.close();
          } catch (_) {}
          this.bc = null;
        }
        conn.send({ t: "join", name });
      });
      conn.on("data", handleHostMsg);
    });
    peer.on("error", () => {});
  };

  NetSocket.prototype.reset = function () {
    if (this.role === "host" && this.code) {
      global.RoomEngine.discard(this.code);
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch (_) {}
      this.bc = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (_) {}
      this.peer = null;
    }
    this.role = null;
    this.code = null;
    this.playerId = null;
    this.hostConn = null;
    this.conns.clear();
    this.pending.clear();
  };

  global.io = function () {
    return new NetSocket();
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
