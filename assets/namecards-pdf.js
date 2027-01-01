/* Private name cards: PDF generated entirely in the browser. Loaded only on click. */
(function () {
  "use strict";
  var W = 595.28, H = 841.89, S = 2, M = 32, TOP = 40, BOTTOM = 800;
  var FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC","Noto Sans",Arial,sans-serif';

  function pdf(pages) {
    var enc = new TextEncoder(), parts = [], offsets = [0], size = 0;
    function put(x) { var b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); size += b.length; }
    function obj(n, body, stream) {
      offsets[n] = size; put(n + " 0 obj\n" + body);
      if (stream) { put("\nstream\n"); put(stream); put("\nendstream"); }
      put("\nendobj\n");
    }
    put("%PDF-1.4\n"); 
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    var kids = pages.map(function (_, i) { return (3 + i * 3) + " 0 R"; }).join(" ");
    obj(2, "<< /Type /Pages /Kids [" + kids + "] /Count " + pages.length + " >>");
    pages.forEach(function (p, i) {
      var n = 3 + i * 3;
      var content = enc.encode("q " + W + " 0 0 " + H + " 0 0 cm /Im0 Do Q");
      obj(n, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /XObject << /Im0 " + (n + 2) + " 0 R >> >> /Contents " + (n + 1) + " 0 R >>");
      obj(n + 1, "<< /Length " + content.length + " >>", content);
      obj(n + 2, "<< /Type /XObject /Subtype /Image /Width " + p.w + " /Height " + p.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + p.bytes.length + " >>", p.bytes);
    });
    var xref = size;
    put("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
    for (var i = 1; i < offsets.length; i++) put(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    put("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(parts, { type: "application/pdf" });
  }

  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("photo")); };
      img.src = url;
    });
  }

  async function generate(o) {
    var sb = o.sb, T = o.T, missingPhotos = 0;
    async function currentUser() {
      var r = await sb.auth.getSession();
      return r && r.data && r.data.session && r.data.session.user ? r.data.session.user : null;
    }
    var user = await currentUser();
    if (!user) throw new Error("session");
    var access = await sb.rpc("my_access");
    var a = access && !access.error && access.data && access.data[0];
    if (!a || a.status !== "active") throw new Error("access");

    // Fetch fresh data, in pages, ignoring any search or filter on screen.
    var all = [], seen = Object.create(null);
    function check(r) { if (!r || r.error || !Array.isArray(r.data)) throw new Error("load"); return r.data; }
    function add(rows) {
      rows.forEach(function (c) {
        if (c.owner_id === user.id && !seen[c.id]) { seen[c.id] = true; all.push(c); }
      });
    }
    if (window.TPG_TEST) {
      add(check(await sb.from("name_cards").select("*").eq("owner_id", user.id)));
    } else {
      var last = null;
      for (;;) {
        var query = sb.from("name_cards").select("*").eq("owner_id", user.id).order("id", { ascending: true }).limit(500);
        if (last !== null) query = query.gt("id", last);
        var rows = check(await query);
        if (!rows.length) break;
        add(rows);
        var next = rows[rows.length - 1].id;
        if (next === last) throw new Error("pagination");
        last = next;
      }
    }
    all.sort(function (x, y) {
      var d = String(y.updated_at || "").localeCompare(String(x.updated_at || ""));
      return d || String(x.id).localeCompare(String(y.id));
    });

    var canvas = document.createElement("canvas");
    canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
    var ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    var pages = [], y = TOP, active = false;

    function font(size, bold) { ctx.font = (bold ? "700 " : "400 ") + size + "px " + FONT; }
    function text(str, x, yy, size, color, bold, align) {
      font(size, bold); ctx.fillStyle = color || "#222"; ctx.textAlign = align || "left"; ctx.textBaseline = "top";
      ctx.fillText(str, x, yy);
      ctx.textAlign = "left";
    }
    function wrap(value, width, size, bold) {
      font(size, bold);
      var out = [];
      String(value == null ? "" : value).replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n").forEach(function (para) {
        var tokens = para.match(/[A-Za-z0-9À-ɏ@._+\-\/:%#&=?,;]+|\s+|[^\s]/gu) || [];
        var line = "";
        function fits(s) { return ctx.measureText(s).width <= width; }
        tokens.forEach(function (tok) {
          if (fits(line + tok)) { line += tok; return; }
          if (/^\s+$/.test(tok)) { out.push(line.trimEnd()); line = ""; return; }
          if (line) { out.push(line.trimEnd()); line = ""; }
          if (fits(tok)) { line = tok; return; }
          Array.from(tok).forEach(function (ch) {
            if (line && !fits(line + ch)) { out.push(line); line = ""; }
            line += ch;
          });
        });
        out.push(line.trimEnd());
      });
      return out.length ? out : [""];
    }
    function reset() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      active = true; y = TOP;
    }
    async function flush() {
      if (!active) return;
      var num = pages.length + 1;
      ctx.strokeStyle = "#d9cfc0"; ctx.lineWidth = .6;
      ctx.beginPath(); ctx.moveTo(M, H - 30); ctx.lineTo(W - M, H - 30); ctx.stroke();
      text(T("私人名片 · 仅供本人使用", "Private Name Cards · Personal and confidential"), M, H - 24, 8, "#777");
      text(T("时间：马来西亚时间（UTC+8）", "Time: Malaysia (UTC+8)"), W / 2 + 20, H - 24, 8, "#777", false, "center");
      text(String(num), W - M, H - 24, 8, "#777", false, "right");
      var blob = await new Promise(function (res) { canvas.toBlob(res, "image/jpeg", .88); });
      if (!blob) throw new Error("encode");
      pages.push({ w: canvas.width, h: canvas.height, bytes: new Uint8Array(await blob.arrayBuffer()) });
      active = false;
      await new Promise(function (res) { setTimeout(res, 0); });
    }

    var now = new Date(Date.now() + 8 * 3600e3).toISOString();
    var date = now.slice(0, 10), time = now.slice(11, 16);
    var agent = a.full_name || a.email || user.email || "";

    reset();
    ctx.fillStyle = "#211b14"; ctx.fillRect(0, 0, W, 300);
    text("THE PILLARS GROUP", M + 16, 62, 13, "#e2b57e", true);
    text("私人名片", M + 16, 122, 38, "#fff", true);
    text("Private Name Cards", M + 16, 177, 21, "#e2b57e");
    ctx.fillStyle = "#c9a06a"; ctx.fillRect(M + 16, 338, 62, 3);
    var cy = 370;
    [
      [T("经纪人", "Agent"), agent],
      [T("导出日期", "Export date"), date + " " + time + " (UTC+8)"],
      [T("名片总数", "Total cards"), String(all.length)]
    ].forEach(function (item) {
      text(item[0], M + 16, cy, 11, "#777");
      var lines = wrap(item[1], W - 2 * M - 32, 20, true);
      cy += 20;
      lines.forEach(function (l) { text(l, M + 16, cy, 20, "#222", true); cy += 27; });
      cy += 24;
    });
    text(T("本文件包含你保存的全部名片，请妥善保管。", "This file contains all your saved cards. Please keep it safe."), M + 16, 750, 10, "#666");
    await flush();

    var X = M, BW = W - 2 * M, PAD = 10, INNER = BW - 2 * PAD, LH = 14;

    function val(c, k) {
      var v = o.cell(c, k);
      if ((k === "follow_up_status") && !v) v = T("未设定", "Not set");
      return v == null || v === "" ? "—" : String(v);
    }
    var labels = {};
    o.cols.forEach(function (c) { labels[c[0]] = T(c[1], c[2]); });
    labels.ocr_text = T("识别原文", "Scanned text");

    function buildCard(c, index, img) {
      var rows = [];
      var title = (index + 1) + ". " + (c.full_name || c.company || (c.phones || [])[0] || T("未命名", "Unnamed"));
      function fields(keys, width, target) {
        var gap = 12, cw = (width - gap * (keys.length - 1)) / keys.length;
        var cols = keys.map(function (k) {
          var lw = o.zh ? 52 : 76;
          if (cw < 230) lw = Math.min(lw, cw * .32);
          var ls = wrap(labels[k] || k, lw - 4, 9, true);
          var vs = wrap(k === "ocr_text" ? c.ocr_text : val(c, k), cw - lw, 9.5, false);
          var n = Math.max(ls.length, vs.length), out = [];
          for (var i = 0; i < n; i++) out.push({ l: ls[i] || "", v: vs[i] || "", lw: lw });
          return out;
        });
        var n = Math.max.apply(null, cols.map(function (l) { return l.length; }));
        for (var i = 0; i < n; i++) (function (idx) {
          target.push({ h: LH, draw: function (x, yy) {
            cols.forEach(function (col, j) {
              var f = col[idx]; if (!f) return;
              var xx = x + j * (cw + gap);
              text(f.l, xx, yy + .5, 9, "#82613a", true);
              text(f.v, xx + f.lw, yy, 9.5, "#222");
            });
          } });
        })(i);
        target.push({ h: 1.5, draw: function () {} });
      }
      var photoW = 126, narrow = INNER - photoW - 12;
      var head = wrap(title, img ? narrow : INNER, 12, true).map(function (l) {
        return { h: 17, draw: function (x, yy) { text(l, x, yy, 12, "#211b14", true); } };
      });
      head.push({ h: 3, draw: function () {} });
      if (img) {
        ["company", "phones", "category"].forEach(function (k) { fields([k], narrow, head); });
        var ph = 78, scale = Math.min(photoW / img.naturalWidth, ph / img.naturalHeight);
        var dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
        // Draw the first heading lines beside the photo. Unusually long headings continue below.
        var side = [], rest = [], used = 0;
        head.forEach(function (r) {
          if (!rest.length && used + r.h <= 400) { side.push(r); used += r.h; }
          else rest.push(r);
        });
        rows.push({ h: Math.max(used, ph) + 5, draw: function (x, yy) {
          var sy = yy;
          side.forEach(function (r) { r.draw(x, sy); sy += r.h; });
          var px = x + INNER - dw;
          ctx.drawImage(img, px, yy, dw, dh);
          ctx.strokeStyle = "#d8cdbd"; ctx.lineWidth = .6; ctx.strokeRect(px, yy, dw, dh);
        } });
        rows = rows.concat(rest);
        fields(["full_name", "title"], INNER, rows);
        fields(["email", "website"], INNER, rows);
        fields(["follow_up_status", "follow_up_date"], INNER, rows);
        fields(["tags"], INNER, rows);
      } else {
        rows = head;
        if (c.photo_path) rows.push({ h: LH, draw: function (x, yy) {
          text(T("已保存的名片照片无法读取", "The saved card photo could not be loaded"), x, yy, 9.5, "#a33");
        } });
        if (!c.full_name) fields(["full_name", "company"], INNER, rows);
        else fields(["company", "title"], INNER, rows);
        if (!c.full_name) fields(["title", "category"], INNER, rows);
        fields(["phones", "email"], INNER, rows);
        if (c.full_name) fields(["category", "tags"], INNER, rows);
        else fields(["tags"], INNER, rows);
        fields(["follow_up_status", "follow_up_date"], INNER, rows);
        fields(["website", "address"], INNER, rows);
      }
      if (img) fields(["address"], INNER, rows);
      fields(["remark"], INNER, rows);
      fields(["created_at", "updated_at"], INNER, rows);
      if (c.ocr_text) fields(["ocr_text"], INNER, rows);
      // Include any future columns rather than silently dropping saved data.
      var known = Object.assign(Object.create(null), { id: 1, owner_id: 1, ocr_text: 1, photo_path: 1 });
      o.cols.forEach(function (col) { known[col[0]] = 1; });
      Object.keys(c).forEach(function (k) {
        if (known[k] || c[k] == null || c[k] === "") return;
        var v = typeof c[k] === "object" ? JSON.stringify(c[k]) : String(c[k]);
        wrap(k + ": " + v, INNER, 9.5, false).forEach(function (l) {
          rows.push({ h: LH, draw: function (x, yy) { text(l, x, yy, 9.5, "#222"); } });
        });
      });
      return rows;
    }
    function sum(rows) { return rows.reduce(function (s, r) { return s + r.h; }, 0); }
    function drawPart(part) {
      var h = sum(part) + PAD * 2 - 3;
      ctx.fillStyle = "#fffdfa"; ctx.fillRect(X, y, BW, h);
      ctx.strokeStyle = "#d8cdbd"; ctx.lineWidth = .7; ctx.strokeRect(X, y, BW, h);
      var yy = y + PAD;
      part.forEach(function (r) { r.draw(X + PAD, yy); yy += r.h; });
      y += h + 9;
    }

    try {
      for (var i = 0; i < all.length; i++) {
        var c = all[i], img = null;
        var u = await currentUser();
        if (!u || u.id !== user.id) throw new Error("session changed");
        o.progress(i + 1, all.length);
        if (c.photo_path) {
          try {
            if (String(c.photo_path).split("/")[0] !== String(user.id)) throw new Error("photo owner");
            var pr = await sb.storage.from("name-cards").download(c.photo_path);
            if (!pr || pr.error || !pr.data) throw new Error("photo");
            img = await loadImage(pr.data);
          } catch (e) { missingPhotos++; img = null; }
        }
        if (!active) reset();
        var cardRows = buildCard(c, i, img);
        var total = sum(cardRows) + PAD * 2 - 3;
        if (y + total > BOTTOM && y > TOP && (total <= BOTTOM - TOP || BOTTOM - y < 140)) { await flush(); reset(); }
        var cursor = 0, continued = false;
        while (cursor < cardRows.length) {
          if (!active) reset();
          var part = [], used = PAD * 2 - 3;
          if (continued) {
            var cont = (i + 1) + ". " + (c.full_name || c.company || "") + T("（续）", " (continued)");
            cont = wrap(cont, INNER, 11, true)[0];
            (function (cont) { part.push({ h: 19, draw: function (x, yy) { text(cont, x, yy, 11, "#211b14", true); } }); })(cont);
            used += 19;
          }
          while (cursor < cardRows.length && y + used + cardRows[cursor].h <= BOTTOM) {
            part.push(cardRows[cursor]); used += cardRows[cursor].h; cursor++;
          }
          if (!part.length || (continued && part.length === 1)) {
            if (y === TOP) throw new Error("layout");
            await flush(); reset(); continue;
          }
          drawPart(part);
          continued = true;
          if (cursor < cardRows.length) { await flush(); reset(); }
        }
      }
      if (!all.length) {
        reset(); text(T("还没有名片。", "No cards yet."), M, TOP + 10, 12, "#666");
      }
      await flush();
      var endUser = await currentUser();
      if (!endUser || endUser.id !== user.id) throw new Error("session changed");
      return { blob: pdf(pages), count: all.length, pages: pages.length, missingPhotos: missingPhotos, date: date };
    } finally {
      canvas.width = 1; canvas.height = 1;
    }
  }
  window.TPGNameCardsPDF = { generate: generate };
})();
