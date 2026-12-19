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

  function webglOK() {
    try {
      var t = document.createElement("canvas");
      return !!(t.getContext("webgl2") || t.getContext("webgl"));
    } catch (err) { return false; }
  }

  function paintInto(host, w, h, seed, drawFn, cb) {
    if (!window.p5 || !window.brush || !webglOK()) { if (cb) cb(false); return; }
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


  /* ---------- 4. illuminated initials: one sheet, eight vignettes ---------- */
  var CELL = 220;
  function makeInitials() {
    var holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-9999px;top:-9999px;";
    document.body.appendChild(holder);
    var vignettes = [
      /* I  — the neuron */
      function (p, ox) {
        blob(p, ox + 110, 110, 62, 54, "#e8b98a", 62, 0.05);
        ink(p, ox, [[52, 92], [86, 62], [104, 40]], "#7a4d26", 5);
        ink(p, ox, [[54, 128], [92, 150], [120, 172]], "#7a4d26", 5);
        ink(p, ox, [[170, 108], [206, 96], [238, 104]], "#7a4d26", 6);
        blob(p, ox + 178, 168, 40, 30, "#bcd8d2", 46, -0.3);
      },
      /* II — the electrode */
      function (p, ox) {
        ink(p, ox, [[70, 20], [96, 70], [96, 118]], "#3c352d", 6);
        blob(p, ox + 104, 140, 58, 46, "#e8b98a", 58, 0);
        ink(p, ox, [[140, 190], [168, 176], [196, 184]], "#7c2d1e", 5);
      },
      /* III — the spike */
      function (p, ox) {
        ink(p, ox, [[40, 150], [90, 148], [108, 60], [124, 40], [140, 62], [156, 120], [190, 148]], "#1f5a50", 8);
        ink(p, ox, [[36, 152], [196, 152]], "#7c2d1e", 4);
      },
      /* IV — go and stop */
      function (p, ox) {
        blob(p, ox + 74, 88, 42, 40, "#cfe0c3", 55, 0.1);
        blob(p, ox + 146, 132, 40, 36, "#eecdc3", 55, -0.1);
        blob(p, ox + 112, 156, 52, 44, "#bcd8d2", 50, 0.15);
        ink(p, ox, [[74, 90], [104, 122], [118, 150]], "#3d6a36", 5);
        ink(p, ox, [[146, 134], [126, 152], [116, 158]], "#a03d27", 5);
      },
      /* V  — the motif triangle */
      function (p, ox) {
        ink(p, ox, [[70, 70], [150, 60]], "#3c352d", 5);
        ink(p, ox, [[150, 60], [120, 140]], "#3c352d", 5);
        ink(p, ox, [[120, 140], [70, 70]], "#3c352d", 5);
        blob(p, ox + 70, 70, 22, 20, "#e8b98a", 60, 0);
        blob(p, ox + 150, 60, 22, 20, "#bcd8d2", 60, 0);
        blob(p, ox + 120, 140, 22, 20, "#cfe0c3", 60, 0);
      },
      /* VI — the knee */
      function (p, ox) {
        ink(p, ox, [[52, 150], [110, 104], [170, 116]], "#7a4d26", 9);
        ink(p, ox, [[170, 116], [196, 170], [190, 210]], "#7a4d26", 7);
        blob(p, ox + 170, 116, 12, 11, "#c8801f", 85, 0);
        ink(p, ox, [[92, 56], [140, 78]], "#3c352d", 6);
        blob(p, ox + 156, 88, 26, 18, "#d9d2c4", 70, 0.4);
      },
      /* VII — the bands */
      function (p, ox) {
        blob(p, ox + 60, 110, 44, 88, "#5a5244", 60, 0);
        blob(p, ox + 160, 110, 44, 88, "#efe8d6", 80, 0);
        ink(p, ox, [[108, 60], [112, 160]], "#7c2d1e", 6);
        ink(p, ox, [[36, 118], [188, 118]], "#1f5a50", 4);
      },
      /* VIII — the loop */
      function (p, ox) {
        ink(p, ox, [[70, 160], [60, 100], [90, 62], [140, 58], [172, 92], [166, 140], [122, 166], [82, 150]], "#7c2d1e", 7);
        blob(p, ox + 112, 110, 34, 32, "#e8d9b0", 55, 0.2);
        blob(p, ox + 118, 112, 12, 11, "#c8801f", 80, 0);
      }
    ];
    function ink(p, ox, pts, color, w) {
      brush.set("rotring", color, w);
      brush.spline(pts.map(function (q) { return [q[0] + ox, q[1]]; }), 0.45);
    }
    /* note: ink() shifts each vignette's x by its cell offset via ox below */
    paintInto(holder, CELL * 8, CELL, 67, function (p) {
      p.background(251, 246, 234);
      for (var v = 0; v < vignettes.length; v++) {
        /* centered coords: cell v spans x in [(v-4)*CELL, (v-3)*CELL] */
        var ox = (v - 4) * CELL;
        brush.seed(67 + v * 13);
        vignettes[v](p, ox);
      }
    }, function (ok) {
      if (!ok) { holder.remove(); return; }
      var cv = holder.querySelector("canvas");
      try {
        var url = cv.toDataURL("image/png");
        document.documentElement.style.setProperty("--initials-sheet", "url(" + url + ")");
        document.querySelectorAll("section.scene[data-num]").forEach(function (sec, i) {
          var no = sec.querySelector(".scene-no");
          if (!no) return;
          var sp = document.createElement("span");
          sp.className = "initial";
          sp.setAttribute("aria-hidden", "true");
          /* slice: sheet is 8 cells wide; background-size 8*44px */
          sp.style.backgroundPosition = -(i * 44) + "px 0px";
          no.insertBefore(sp, no.firstChild);
        });
      } catch (e) { /* ignore */ }
      holder.remove();
    });
  }


  /* ---------- 5. painted numerals: brush-stroke roman glyphs ---------- */
  var NCELL = 300;
  function makeNumeralSheet() {
    var holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-9999px;top:-9999px;";
    document.body.appendChild(holder);
    var I = function (x) { return [x, 60, x, 240]; };
    var V = [[30, 60, 120, 240], [120, 240, 210, 60]];
    var glyphs = [
      [I(150)],
      [I(100), I(200)],
      [I(70), I(150), I(230)],
      [I(40), V[0], V[1]],
      V,
      V.concat([I(250)]),
      V.concat([I(235), I(275)]),
      V.concat([I(225), I(255), I(285)])
    ];
    paintInto(holder, NCELL * 8, NCELL, 83, function (p) {
      p.background(246, 239, 224); /* matches folio paper: no seams at 0.16 opacity */
      for (var g = 0; g < glyphs.length; g++) {
        var ox = (g - 4) * NCELL;
        brush.seed(83 + g * 17);
        for (var st = 0; st < glyphs[g].length; st++) {
          var q = glyphs[g][st];
          brush.set("charcoal", "#7a4d26", 30);
          brush.line(q[0] + ox, q[1], q[2] + ox, q[3]);
          brush.set("charcoal", "#9a6a3a", 13);
          brush.line(q[0] + ox + 2, q[1], q[2] + ox + 2, q[3]);
        }
      }
    }, function (ok) {
      if (!ok) { holder.remove(); return; }
      var cv = holder.querySelector("canvas");
      try {
        var url = cv.toDataURL("image/png");
        document.documentElement.style.setProperty("--numerals-sheet", "url(" + url + ")");
        document.querySelectorAll("section.scene[data-num]").forEach(function (sec, i) {
          sec.classList.add("has-numeral");
          sec.style.setProperty("--num-pos", -(i * 150) + "px 0px");
        });
      } catch (e) { /* keep text numerals */ }
      holder.remove();
    });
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
    makeInitials();
    makeNumeralSheet();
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
