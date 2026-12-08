/* draw.js — محرك الرسم المتقدم (Strokes + Undo/Redo + Fill + Zoom/Pan + Fullscreen) */

(function (global) {
  "use strict";

  const LOGICAL_W = 640;
  const LOGICAL_H = 420;

  function hexToRgb(hex) {
    const clean = String(hex || "#2b2118").replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }

  function floodFill(ctx, startX, startY, fillHex) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const sx = Math.max(0, Math.min(w - 1, Math.round(startX)));
    const sy = Math.max(0, Math.min(h - 1, Math.round(startY)));
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const idx0 = (sy * w + sx) * 4;
    const sr = data[idx0];
    const sg = data[idx0 + 1];
    const sb = data[idx0 + 2];
    const [fr, fg, fb] = hexToRgb(fillHex);

    if (Math.abs(sr - fr) < 12 && Math.abs(sg - fg) < 12 && Math.abs(sb - fb) < 12) return;

    const tol = 36;
    const visited = new Uint8Array(w * h);
    const stack = [sx, sy];

    while (stack.length) {
      const y = stack.pop();
      const x = stack.pop();
      const p = y * w + x;
      if (visited[p]) continue;
      visited[p] = 1;
      const i = p * 4;
      if (
        Math.abs(data[i] - sr) > tol ||
        Math.abs(data[i + 1] - sg) > tol ||
        Math.abs(data[i + 2] - sb) > tol
      ) {
        continue;
      }
      data[i] = fr;
      data[i + 1] = fg;
      data[i + 2] = fb;
      data[i + 3] = 255;

      if (x > 0) stack.push(x - 1, y);
      if (x < w - 1) stack.push(x + 1, y);
      if (y > 0) stack.push(x, y - 1);
      if (y < h - 1) stack.push(x, y + 1);
    }
    ctx.putImageData(img, 0, 0);
  }

  function drawStrokeOnCtx(ctx, op) {
    const pts = op.points;
    if (!pts || !pts.length) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = op.color || "#2b2118";
    ctx.fillStyle = op.color || "#2b2118";
    ctx.lineWidth = op.size || 6;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0], pts[0][1], (op.size || 6) / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const mx = (prev[0] + cur[0]) / 2;
      const my = (prev[1] + cur[1]) / 2;
      ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
    ctx.stroke();
    ctx.restore();
  }

  function renderOpsToCanvas(canvas, ops) {
    if (!canvas) return;
    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    if (!Array.isArray(ops)) return;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (!op) continue;
      if (op.type === "fill") {
        floodFill(ctx, op.x, op.y, op.color);
      } else if (op.type === "stroke") {
        drawStrokeOnCtx(ctx, op);
      }
    }
  }

  function createPad(canvas, stageEl, onChange) {
    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const state = {
      ops: [],
      redo: [],
      color: "#2b2118",
      size: 6,
      tool: "pen", // 'pen' | 'eraser' | 'fill' | 'pan'
      zoom: 1,
      panX: 0,
      panY: 0,
      drawing: false,
      activeOp: null,
      panStart: null,
      locked: false,
    };

    function applyTransform() {
      if (!stageEl) return;
      stageEl.style.transform =
        "translate(" + state.panX + "px, " + state.panY + "px) scale(" + state.zoom + ")";
    }

    function redraw() {
      renderOpsToCanvas(canvas, state.ops);
      if (state.activeOp) drawStrokeOnCtx(ctx, state.activeOp);
    }

    function notify() {
      if (typeof onChange === "function") onChange(state.ops);
    }

    function pointFromEvent(e) {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
      return [
        Math.round(Math.max(0, Math.min(LOGICAL_W, x)) * 10) / 10,
        Math.round(Math.max(0, Math.min(LOGICAL_H, y)) * 10) / 10,
      ];
    }

    canvas.addEventListener("pointerdown", function (e) {
      if (state.locked) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);

      if (state.tool === "pan") {
        state.panStart = {
          x: e.clientX - state.panX,
          y: e.clientY - state.panY,
        };
        return;
      }

      const [x, y] = pointFromEvent(e);
      if (state.tool === "fill") {
        state.ops.push({ type: "fill", x, y, color: state.color });
        state.redo = [];
        redraw();
        notify();
        return;
      }

      state.drawing = true;
      state.redo = [];
      state.activeOp = {
        type: "stroke",
        color: state.tool === "eraser" ? "#ffffff" : state.color,
        size: state.tool === "eraser" ? Math.max(14, state.size * 2) : state.size,
        points: [[x, y]],
      };
      redraw();
    });

    canvas.addEventListener("pointermove", function (e) {
      if (state.tool === "pan" && state.panStart) {
        state.panX = e.clientX - state.panStart.x;
        state.panY = e.clientY - state.panStart.y;
        applyTransform();
        return;
      }
      if (!state.drawing || !state.activeOp) return;
      const pt = pointFromEvent(e);
      const pts = state.activeOp.points;
      const last = pts[pts.length - 1];
      // تصفية النقاط القريبة جداً لتخفيف حجم البيانات المرسلة
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= 2.2) {
        pts.push(pt);
        redraw();
      }
    });

    function finishStroke() {
      if (state.panStart) {
        state.panStart = null;
        return;
      }
      if (!state.drawing || !state.activeOp) return;
      state.drawing = false;
      state.ops.push(state.activeOp);
      state.activeOp = null;
      redraw();
      notify();
    }

    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);

    redraw();
    applyTransform();

    return {
      setColor(c) {
        state.color = c;
        if (state.tool === "eraser" || state.tool === "pan") state.tool = "pen";
      },
      setSize(s) {
        state.size = Number(s) || 6;
      },
      setTool(t) {
        state.tool = t;
      },
      setZoom(z) {
        state.zoom = Math.max(1, Math.min(2.5, z));
        if (state.zoom === 1) {
          state.panX = 0;
          state.panY = 0;
        }
        applyTransform();
        return state.zoom;
      },
      getZoom() {
        return state.zoom;
      },
      undo() {
        if (!state.ops.length) return;
        state.redo.push(state.ops.pop());
        redraw();
        notify();
      },
      redo() {
        if (!state.redo.length) return;
        state.ops.push(state.redo.pop());
        redraw();
        notify();
      },
      clear() {
        state.ops = [];
        state.redo = [];
        redraw();
        notify();
      },
      getOps() {
        return state.ops;
      },
      setOps(ops) {
        state.ops = Array.isArray(ops) ? ops : [];
        state.redo = [];
        redraw();
      },
      setLocked(v) {
        state.locked = !!v;
      },
      toDataUrl() {
        return canvas.toDataURL("image/png");
      },
    };
  }

  global.DrawEngine = {
    LOGICAL_W,
    LOGICAL_H,
    createPad,
    renderOpsToCanvas,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
