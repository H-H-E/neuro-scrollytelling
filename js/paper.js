/* ============================================================
   PAPER & CLOTH — the painted surfaces of the site.
   Runs alongside paint.js; generates, with p5.brush:
     1. a full-page fixed watercolor-paper wash (background)
     2. painted museum cloth for the masthead and colophon
     3. a seamless watercolor paper tile (dataURL) applied to
        every instrument panel, plate mat, aside and label
   plus 2D-canvas hand-drawn ink rules for headings.
   Everything degrades gracefully: if p5/WebGL are missing the
   flat design-system colors remain.
   ============================================================ */

(function () {
  "use strict";

  var INK = "#3c352d", GOLD = "#c8a04c", OXBLOOD = "#7c2d1e";

  /* ---------- 2D helpers (no WebGL needed) ---------- */
  function wobbleRule(color, w, h, thickness) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var x = c.getContext("2d");
    x.strokeStyle = color;
    x.lineWidth = thickness || 2.5;
    x.lineCap = "round";
    x.beginPath();
    var y = h / 2;
    x.moveTo(2, y + Math.sin(0) * 1.5);
    for (var i = 0; i <= w - 4; i += 4) {
      var t = i / (w - 4);
      var yy = y + Math.sin(t * 14 + 1.3) * 1.8 + Math.sin(t * 47) * 0.9 + (Math.random() - .5) * 1.1;
      x.lineTo(i + 2, yy);
    }
    x.stroke();
    /* dry-brush gaps */
    x.globalCompositeOperation = "destination-out";
    for (var g = 0; g < w; g += 9 + Math.random() * 26) {
      x.fillRect(g, 0, 1 + Math.random() * 2.4, h);
    }
    return c.toDataURL();
  }

  function setRules() {
    var ink = wobbleRule("rgba(60,53,45,.8)", 640, 12, 2.6);
    var gold = wobbleRule("rgba(200,160,76,.9)", 480, 10, 2);
    document.documentElement.style.setProperty("--ink-rule", "url(" + ink + ")");
    document.documentElement.style.setProperty("--gold-rule", "url(" + gold + ")");
  }

  /* ---------- shared p5.brush painter ---------- */
  /* shares the global queue with paint.js — one active brush instance */
  function serial(task) {
    window.__paintQueue = (window.__paintQueue || Promise.resolve()).then(function () {
      return new Promise(function (resolve) {
        var finished = false;
        var done = function () { if (!finished) { finished = true; resolve(); } };
        try { task(done); } catch (err) { done(); }
      });
    });
    return window.__paintQueue;
  }

  function paintInto(host, w, h, seed, drawFn, cb) {
    if (!window.p5 || !window.brush) { if (cb) cb(false); return; }
    serial(function (done) {
      var sketch = function (p) {
        if (brush.instance) brush.instance(p);
        p.setup = function () {
          var ok = false;
          try {
            p.createCanvas(w, h, p.WEBGL);
            p.noLoop();
            brush.load();
            brush.seed(seed);
            drawFn(p);
            ok = true;
          } catch (err) { ok = false; }
          if (cb) cb(ok);
          done();
        };
      };
      try {
        new p5(sketch, host);
      } catch (err) {
        if (cb) cb(false);
        done();
      }
    });
  }

  function blob(p, cx, cy, rx, ry, color, op, rot) {
    brush.fill(color, op == null ? 42 : op);
    brush.bleed(0.8, 0.05);
    brush.fillTexture(0.7, 0.6);
    if (rot) brush.rotate(rot);
    brush.beginShape();
    for (var i = 0; i < 10; i++) {
      var a = (i / 10) * p.TWO_PI;
      var wob = 1 + 0.16 * Math.sin(i * 7.13) + 0.06 * Math.cos(i * 3.7);
      brush.vertex(cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob, 0.9);
    }
    brush.endShape(true);
    if (rot) brush.rotate(0);
  }

  /* ---------- 1. paper tile for panels ---------- */
  function makePaperTile() {
    var holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-9999px;top:-9999px;";
    document.body.appendChild(holder);
    paintInto(holder, 512, 512, 5, function (p) {
      p.background(251, 246, 234);
      /* broad quiet washes */
      blob(p, 120, 110, 210, 130, "#f2e3c2", 26, -0.05);
      blob(p, 400, 380, 240, 160, "#e4ead6", 22, 0.04);
      blob(p, 380, 90, 150, 110, "#efe0e0", 14, 0.2);
      blob(p, 90, 420, 160, 120, "#e2e8ea", 12, -0.1);
      /* pigment pooling: small dense spots */
      brush.set("rotring", "#8a5a2b", 2.2);
      for (var i = 0; i < 7; i++) {
        brush.set("marker", i % 3 ? "#c9a86a" : "#9b6b3a", 1);
        brush.fill(i % 3 ? "#c9a86a" : "#9b6b3a", 16);
        brush.circle(40 + i * 67, 60 + (i % 4) * 120, 3 + (i % 3) * 2, true);
      }
      /* fine specks */
      brush.set("2H", "#8a7d63", 1.6);
      for (var s = 0; s < 90; s++) {
        brush.circle((s * 53) % 512, (s * 97) % 512, 0.7, true);
      }
    }, function (ok) {
      if (!ok) { holder.remove(); return; }
      var cv = holder.querySelector("canvas");
      /* seam-blur edges so the tile can repeat quietly */
      try {
        var url = cv.toDataURL("image/png");
        document.documentElement.style.setProperty("--paper-tile", "url(" + url + ")");
      } catch (e) { /* tainted canvas should not happen locally */ }
      holder.remove();
    });
  }

  /* ---------- 2. full-page wash behind everything ---------- */
  function makePageWash() {
    var holder = document.createElement("div");
    holder.className = "page-wash";
    document.body.appendChild(holder);
    var paint = function () {
      var w = Math.max(innerWidth, 900), h = Math.min(innerHeight, 1200);
      holder.innerHTML = "";
      paintInto(holder, w, h, 23, function (p) {
        p.background(246, 239, 224);
        /* horizon washes, top-lit */
        blob(p, w * 0.18, h * 0.12, w * 0.34, h * 0.22, "#f0e2c0", 30, -0.04);
        blob(p, w * 0.85, h * 0.3, w * 0.3, h * 0.26, "#e2e9e6", 24, 0.05);
        blob(p, w * 0.5, h * 0.95, w * 0.5, h * 0.3, "#eedfc2", 26, 0.02);
        /* verdigris and oxblood ghosts */
        blob(p, w * 0.9, h * 0.85, w * 0.22, h * 0.2, "#d5e3df", 16, 0.1);
        blob(p, w * 0.06, h * 0.75, w * 0.18, h * 0.18, "#ecd9c9", 12, -0.12);
        /* long dry-brush sweeps */
        brush.field("waves");
        brush.set("charcoal", "#d9c8a8", 10);
        brush.flowLine(-w / 2 + 40, h * 0.42 - h / 2, w - 80, 0.02);
        brush.set("charcoal", "#d3cdbf", 7);
        brush.flowLine(-w / 2 + 60, h * 0.42 - h / 2 + 40, w - 120, -0.015);
        brush.noField();
      });
    };
    paint();
    var t = null;
    addEventListener("resize", function () {
      if (t) clearTimeout(t);
      t = setTimeout(paint, 350);
    });
  }

  /* ---------- 3. museum cloth for masthead + colophon ---------- */
  function makeCloth(host, seed, cb) {
    var holder = document.createElement("div");
    holder.className = "cloth-paint";
    host.insertBefore(holder, host.firstChild);
    host.classList.add("cloth-host");
    var w = 1600, h = host.classList.contains("colophon") ? 320 : 900;
    paintInto(holder, w, h, seed, function (p) {
      p.background(23, 19, 15);
      /* bold tonal washes — clearly visible brushwork */
      blob(p, 280, 190, 560, 330, "#3b2f1a", 88, -0.06);
      blob(p, 1240, 470, 620, 380, "#1d2f2a", 78, 0.07);
      blob(p, 660, 820, 700, 330, "#452c10", 72, 0.03);
      blob(p, 1480, 120, 340, 260, "#2e1d12", 70, -0.1);
      /* lighter body sweeps that read as brushed pigment */
      blob(p, 950, 260, 380, 180, "#51402a", 42, 0.02);
      blob(p, 380, 640, 300, 190, "#31473f", 40, -0.08);
      /* gold pooling + dry gold sweeps */
      for (var g = 0; g < 14; g++) {
        brush.set("marker", GOLD, 1);
        brush.fill(GOLD, 22);
        brush.circle(120 + g * 118, 140 + (g % 4) * 240, 2.5 + (g % 2) * 2.2, true);
      }
      brush.field("waves");
      brush.set("charcoal", "#5a4930", 16);
      brush.flowLine(-w / 2 + 60, -160, w - 120, 0.028);
      brush.set("charcoal", GOLD, 7);
      brush.flowLine(-w / 2 + 140, 120, w - 280, -0.018);
      brush.set("charcoal", "#6b5537", 9);
      brush.flowLine(-w / 2 + 90, 340, w - 180, 0.012);
      brush.noField();
      /* oxblood ghost */
      blob(p, 1380, 720, 260, 170, "#5f2618", 46, 0.14);
    }, cb);
  }

  /* ---------- wiring ---------- */
  function init() {
    setRules(); /* 2D — always available */
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      /* painting the whole page is decorative; keep flat surfaces */
      return;
    }
    makePageWash();
    makePaperTile();
    var mast = document.querySelector(".masthead");
    if (mast) makeCloth(mast, 31);
    var colo = document.querySelector(".colophon");
    if (colo && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { makeCloth(colo, 47); io.disconnect(); }
        });
      }, { rootMargin: "300px" });
      io.observe(colo);
    } else if (colo) {
      makeCloth(colo, 47);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
