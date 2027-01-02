// Announcements tab: owner / admin / editor compose a notice that lands in every agent's Inbox.
// Emailing all agents is intentionally not wired up (Resend free tier is reserved for match alerts).
(function () {
  var TPG = window.TPG, sb = TPG.sb, $ = function (i) { return document.getElementById(i); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // Shared WhatsApp-style announcement formatter. Input is escaped before parsing.
  var AF = (function () {
    var tags = { "*": "strong", "_": "em", "~": "s", "`": "code", "```": "code" };
    var wordRe = /[\p{L}\p{N}\p{M}]/u;
    var cjkRe = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
    var urlRe = /(?:https?:\/\/|www\.)[^\s<>"'`，。！？；：、）】」』]+/gi;
    function ws(c) { return !c || /\s/.test(c); }
    function prev(s, i) {
      if (i <= 0) return "";
      var n = i - 1;
      if (n > 0 && /[\uDC00-\uDFFF]/.test(s[n]) && /[\uD800-\uDBFF]/.test(s[n - 1])) n--;
      return s.slice(n, i);
    }
    function next(s, i) { return i >= s.length ? "" : String.fromCodePoint(s.codePointAt(i)); }
    // Chinese and other CJK text has no spaces between words.
    function word(c, marker) {
      if (!c) return false;
      if (c === marker) return false;
      return wordRe.test(c) && !cjkRe.test(c);
    }
    function canOpen(s, i, m) {
      var before = prev(s, i), after = next(s, i + m.length);
      if (ws(after) || word(before, m) || before === "\\") return false;
      if (before === m[0] || after === m[0]) return false;
      return true;
    }
    function canClose(s, i, m) {
      var before = prev(s, i), after = next(s, i + m.length);
      if (ws(before) || word(after, m)) return false;
      if (before === m[0] || after === m[0]) return false;
      return true;
    }

    function parseLine(s, mode) {
      // Escape first: every subsequent slice is already safe HTML.
      var urls = new Int32Array(s.length).fill(-1), starts = new Int32Array(s.length).fill(-1);
      var um; urlRe.lastIndex = 0;
      while ((um = urlRe.exec(s))) {
        var a = um.index, b = a + um[0].length;
        // A closing marker after a URL may belong to formatting that started earlier.
        var end = b;
        while (end > a && /[.,!?;:)\]}，。！？；：、）】」』]/.test(s[end - 1])) end--;
        var tail = end;
        while (tail > a && "*_~".indexOf(s[tail - 1]) >= 0) tail--;
        if (tail < end) {
          var prefix = s.slice(0, a);
          for (var q = tail; q < end; q++) {
            if (prefix.indexOf(s[q]) >= 0 && canClose(s, q, s[q])) { b = q; break; }
          }
        }
        starts[a] = b;
        for (var u = a; u < b; u++) urls[u] = b;
      }

      // Code is literal. Identify code spans before emphasis.
      var codeStart = new Map(), codeMask = new Uint8Array(s.length);
      for (var c = 0; c < s.length;) {
        if (starts[c] >= 0) { c = starts[c]; continue; }
        if (s[c] !== "`") { c++; continue; }
        var run = 1;
        while (s[c + run] === "`") run++;
        var cm = run === 3 ? "```" : run === 1 ? "`" : "";
        var found = -1;
        if (cm && canOpen(s, c, cm)) {
          var search = c + run;
          while ((search = s.indexOf(cm, search)) >= 0) {
            if (canClose(s, search, cm)) { found = search; break; }
            search += 1;
            // A malformed line with many backticks must stay cheap.
            if (budget-- <= 0) { search = -1; break; }
          }
        }
        if (found >= 0) {
          codeStart.set(c, { end: found, marker: cm });
          for (var z = c; z < found + cm.length; z++) codeMask[z] = 1;
          c = found + cm.length;
        } else c += run;
      }

      // Match emphasis delimiters using stacks. Crossed pairs are discarded.
      var pairs = new Map(), closeAt = new Map();
      var candidates = { "*": [], "_": [], "~": [] };
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        if (candidates[ch] && urls[i] < 0 && !codeMask[i]) candidates[ch].push(i);
      }
      var stack = [];
      for (var j = 0; j < s.length; j++) {
        var m = s[j];
        if (!candidates[m] || urls[j] >= 0 || codeMask[j]) continue;
        var closed = false;
        if (canClose(s, j, m)) {
          for (var k = stack.length - 1; k >= 0; k--) {
            if (stack[k].m === m) {
              if (j > stack[k].i + 1) {
                pairs.set(stack[k].i, j);
                closeAt.set(j, stack[k].i);
                stack.length = k;
                closed = true;
              }
              break;
            }
          }
        }
        if (!closed && canOpen(s, j, m)) { if (stack.length >= 64) stack.shift(); stack.push({ i: j, m: m }); }
      }

      // Emit linearly, preserving protected URLs.
      var out = "";
      for (var x = 0; x < s.length;) {
        if (codeStart.has(x)) {
          var code = codeStart.get(x), mark = code.marker, inner = s.slice(x + mark.length, code.end);
          if (mode === "plain") out += inner;
          else if (mode === "editor") out += "<span class='ann-fmt ann-fmt-code'>" + marker(mark) + inner + marker(mark) + "</span>";
          else out += "<code>" + inner + "</code>";
          x = code.end + mark.length; continue;
        }
        if (pairs.has(x)) {
          var open = s[x];
          if (mode === "editor") out += "<span class='ann-fmt ann-fmt-" + tags[open] + "'>" + marker(open);
          else if (mode !== "plain") out += "<" + tags[open] + ">";
          x++; continue;
        }
        if (closeAt.has(x)) {
          var close = s[x];
          if (mode === "editor") out += marker(close) + "</span>";
          else if (mode !== "plain") out += "</" + tags[close] + ">";
          x++; continue;
        }
        if (starts[x] >= 0) { out += s.slice(x, starts[x]); x = starts[x]; continue; }
        out += s[x++];
      }
      return out;
    }
    var budget = 0;
    function marker(m) { return "<span class='ann-marker'>" + m + "</span>"; }
    function lineInfo(line) {
      var m = /^([ \t]*)([-*] |([0-9]{1,9})\. |&gt; )([\s\S]*)$/.exec(line);
      if (!m || !m[4].trim()) return { type: "text", prefix: "", text: line };
      return { type: m[2] === "&gt; " ? "quote" : m[3] ? "ol" : "ul", prefix: m[1] + m[2], number: m[3], text: m[4] };
    }
    function render(value, mode) {
      budget = 20000;
      var escaped = esc(value).replace(/\r\n?/g, "\n");
      var lines = escaped.split("\n");
      if (mode === "editor") {
        return lines.map(function (line) {
          var info = lineInfo(line);
          if (info.type === "text") return parseLine(line, mode);
          var content = parseLine(info.text, mode);
          return marker(info.prefix) + (info.type === "quote" ? "<span class='ann-editor-quote'>" + content + "</span>" : content);
        }).join("\n");
      }
      if (mode === "plain") {
        return lines.map(function (line) {
          var info = lineInfo(line), content = parseLine(info.text, mode);
          var prefix = info.type === "ul" ? "• " : info.type === "ol" ? info.number + ". " : "";
          return prefix + content;
        }).join("\n").replace(/&(amp|lt|gt|quot|#39);/g, function (_, e) {
          return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" }[e];
        });
      }

      if (!lines.some(function (line) { return lineInfo(line).type !== "text"; })) return parseAll(lines);
      var groups = [];
      lines.forEach(function (line) {
        var info = lineInfo(line), last = groups[groups.length - 1];
        if (!last || last.type !== info.type) { last = { type: info.type, lines: [] }; groups.push(last); }
        last.lines.push(info);
      });
      return groups.map(function (g) {
        if (g.type === "text") {
          return g.lines.map(function (l) {
            return "<span class='ann-line'>" + (parseLine(l.text, "html") || "<br>") + "</span>";
          }).join("");
        }
        if (g.type === "quote") return "<blockquote class='ann-quote'>" + g.lines.map(function (l) { return parseLine(l.text, "html"); }).join("<br>") + "</blockquote>";
        if (g.type === "ol") return "<ol class='ann-list'>" + g.lines.map(function (l) { return "<li value='" + Number(l.number) + "'>" + parseLine(l.text, "html") + "</li>"; }).join("") + "</ol>";
        return "<ul class='ann-list'>" + g.lines.map(function (l) { return "<li>" + parseLine(l.text, "html") + "</li>"; }).join("") + "</ul>";
      }).join("");
    }
    function parseAll(lines) {
      return lines.map(function (line) { return parseLine(line, "html"); }).join("\n");
    }
    function isAnnouncement(n) {
      return !!n && (n.source === "announcement" || n.kind === "broadcast" || /^a:/.test(String(n.id || "")));
    }
    return {
      html: function (s) { return render(s, "html"); },
      inline: function (s) { budget = 20000; return esc(s).replace(/\r\n?/g, "\n").split("\n").map(function (l) { return parseLine(l, "html"); }).join("\n"); },
      editor: function (s) { return render(s, "editor"); },
      plain: function (s) { return render(s, "plain"); },
      isAnnouncement: isAnnouncement
    };
  })();
  TPG.annFormat = AF;

  function t(key, vars) { return window.TPG_I18N ? TPG_I18N.tx(key, vars) : key; }
  function msg(text, ok) { var e = $("ann-msg"); e.textContent = text || ""; e.className = "msg" + (ok ? " ok" : ""); }
  function errText(e) { return (e && (e.message || e.msg)) || String(e); }
  function whenTxt(iso) {
    try { var loc = (window.TPGSettings && TPGSettings.lang && TPGSettings.lang() === "zh") ? "zh-CN" : "en-GB"; return new Date(iso).toLocaleString(loc, { timeZone: "Asia/Kuala_Lumpur", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }); }
    catch (e) { return iso; }
  }

  var items = [], editing = null;
  var syncEditor = function () {};

  function renderPreview() {
    var title = $("ann-title").value.trim(), body = $("ann-body").value;
    var el = $("ann-preview");
    syncEditor();
    if (!title && !body.trim()) { el.innerHTML = "<p class='muted'>" + esc(t("previewHere")) + "</p>"; return; }
    el.innerHTML = "<h3>" + (title ? AF.inline(title) : esc(t("untitled"))) + "</h3>" +
      (body.trim() ? "<div class='ann-body'>" + AF.html(body) + "</div>" : "<p class='muted'>" + esc(t("noMessageBody")) + "</p>");
  }
  if ($("ann-title")) $("ann-title").addEventListener("input", renderPreview);
  if ($("ann-body")) $("ann-body").addEventListener("input", renderPreview);

  function resetForm() {
    editing = null;
    $("f-ann").reset();
    document.dispatchEvent(new Event("tpg-ann-reset"));
    $("ann-send").textContent = t("sendToAll");
    $("ann-cancel").hidden = true;
    renderPreview();
    msg("");
  }
  if ($("ann-cancel")) $("ann-cancel").addEventListener("click", resetForm);

  function loadList() {
    return sb.from("announcements").select("id,title,body,audience,created_at").eq("audience", "all").order("created_at", { ascending: false }).limit(100).then(function (r) {
      if (r.error) { $("ann-list").innerHTML = "<p class='msg'>" + esc(errText(r.error)) + "</p>"; return; }
      items = r.data || [];
      if (!items.length) { $("ann-list").innerHTML = "<p class='empty-note'>" + esc(t("noAnnYet")) + "</p>"; return; }
      $("ann-list").innerHTML = items.map(function (a) {
        var can = TPG.access && ["owner", "admin", "editor"].indexOf(TPG.access.role) >= 0;
        return "<div class='item'><div class='t'>" + (a.title ? AF.inline(a.title) : esc(t("untitled"))) + "</div>" +
          (a.body ? "<div class='ann-body'>" + AF.html(a.body) + "</div>" : "") +
          "<small class='muted'>" + esc(whenTxt(a.created_at)) + "</small>" +
          (can ? "<div class='acts'><button class='btn sm grey' data-edit='" + a.id + "'>" + esc(t("edit")) + "</button>" +
          "<button class='btn sm red' data-del='" + a.id + "'>" + esc(t("delete")) + "</button></div>" : "") + "</div>";
      }).join("");
    });
  }

  $("ann-list").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.del) {
      if (!confirm(t("confirmDelAnn"))) return;
      sb.from("announcements").delete().eq("id", b.dataset.del).then(function (r) {
        if (r.error) return msg(errText(r.error));
        if (editing && String(editing) === String(b.dataset.del)) resetForm();
        msg(t("deleted"), true); loadList(); if (TPG.refreshInboxBadge) TPG.refreshInboxBadge();
      });
    }
    if (b.dataset.edit) {
      var a = items.filter(function (x) { return String(x.id) === String(b.dataset.edit); })[0];
      if (!a) return;
      editing = a.id;
      $("ann-title").value = a.title || "";
      $("ann-body").value = a.body || "";
      $("ann-send").textContent = t("update");
      $("ann-cancel").hidden = false;
      renderPreview();
      $("f-ann").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  if ($("f-ann")) $("f-ann").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var title = $("ann-title").value.trim(), body = $("ann-body").value.trim() || null;
    if (!title) return msg(t("pleaseTitle"));
    if (!editing && !confirm(t("confirmSendAnn"))) return;
    var row = { title: title, body: body, audience: "all", kind: "broadcast" };
    msg(editing ? t("saving") : t("sendingAnn"), true);
    var q = editing ? sb.from("announcements").update({ title: title, body: body }).eq("id", editing)
                    : sb.from("announcements").insert(row);
    q.then(function (r) {
      if (r.error) return msg(errText(r.error));
      msg(editing ? t("updatedOk") : t("sentInbox"), true);
      resetForm();
      loadList();
      if (TPG.refreshInboxBadge) TPG.refreshInboxBadge();
    });
  });

  (function initEditor() {
    var ta = $("ann-body");
    if (!ta) return;
    var label = ta.closest("label");
    var field = document.createElement("div");
    field.className = "full ann-message-field";
    label.parentNode.insertBefore(field, label);
    field.appendChild(label);
    label.htmlFor = "ann-body";

    var toolbar = document.createElement("div");
    toolbar.className = "ann-toolbar";
    toolbar.setAttribute("role", "toolbar");
    var wrap = document.createElement("div");
    wrap.className = "ann-editor-wrap";
    var mirror = document.createElement("div");
    mirror.className = "ann-editor-mirror";
    mirror.setAttribute("aria-hidden", "true");
    var content = document.createElement("div");
    content.className = "ann-editor-content";
    mirror.appendChild(content);
    ta.parentNode.insertBefore(wrap, ta);
    wrap.appendChild(mirror);
    wrap.appendChild(ta);
    field.appendChild(toolbar);
    field.appendChild(wrap);

    var menu = document.createElement("div");
    menu.className = "ann-toolbar ann-float";
    menu.id = "ann-float";
    menu.setAttribute("role", "toolbar");
    menu.hidden = true;
    document.body.appendChild(menu);

    var actions = [
      { id: "bold", marker: "*", icon: "<b>B</b>", zh: "粗体", en: "Bold" },
      { id: "italic", marker: "_", icon: "<i>I</i>", zh: "斜体", en: "Italic" },
      { id: "strike", marker: "~", icon: "<s>S</s>", zh: "删除线", en: "Strikethrough" },
      { id: "mono", marker: "```", icon: "<span class='ann-mono-icon'>&lt;/&gt;</span>", zh: "等宽", en: "Monospace" },
      { id: "bullet", icon: "<span aria-hidden='true'>•</span>", zh: "列表", en: "Bullet list" },
      { id: "number", icon: "<span aria-hidden='true'>1.</span>", zh: "编号", en: "Numbered list" },
      { id: "quote", icon: "<span aria-hidden='true'>❝</span>", zh: "引用", en: "Quote" }
    ];
    var composing = false, dragging = false, timer = null, frame = 0;
    function zh() {
      if (window.TPGSettings && TPGSettings.lang) return TPGSettings.lang() === "zh";
      return /^zh/i.test(document.documentElement.lang || "");
    }
    function labels() {
      var chinese = zh();
      [toolbar, menu].forEach(function (bar) {
        bar.setAttribute("aria-label", chinese ? "文字格式" : "Text formatting");
        bar.innerHTML = actions.map(function (a) {
          var name = chinese ? a.zh : a.en;
          return "<button type='button' data-ann-format='" + a.id + "' aria-label='" + esc(name) + "' title='" + esc(name) + "'>" +
            a.icon + "<span class='ann-btn-label'>" + esc(name) + "</span></button>";
        }).join("");
      });
    }
    function hide() { menu.hidden = true; }
    function scrollSync() {
      content.style.transform = "translate(" + (-ta.scrollLeft) + "px," + (-ta.scrollTop) + "px)";
    }
    function geometry() {
      if (!ta.getClientRects().length) return;
      var cs = window.getComputedStyle(ta);
      ["fontFamily","fontSize","fontWeight","fontStyle","fontStretch","fontVariant","letterSpacing","wordSpacing","lineHeight","textAlign","textIndent","textTransform","direction","tabSize","paddingTop","paddingRight","paddingBottom","paddingLeft"].forEach(function (k) {
        content.style[k] = cs[k];
      });
      mirror.style.left = (ta.offsetLeft + (parseFloat(cs.borderLeftWidth) || 0)) + "px";
      mirror.style.top = (ta.offsetTop + (parseFloat(cs.borderTopWidth) || 0)) + "px";
      mirror.style.width = ta.clientWidth + "px";
      mirror.style.height = ta.clientHeight + "px";
      scrollSync();
    }
    syncEditor = function () {
      var value = ta.value;
      content.innerHTML = AF.editor(value) + (value.endsWith("\n") ? "\n" : "");
      var active = !!value && !composing;
      wrap.classList.toggle("is-formatted", active);
      geometry();
    };

    function pointAt(offset) {
      var walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
      var node, last = null, count = 0;
      while ((node = walker.nextNode())) {
        last = node;
        if (offset <= count + node.nodeValue.length) return { node: node, offset: Math.max(0, offset - count) };
        count += node.nodeValue.length;
      }
      return last ? { node: last, offset: last.nodeValue.length } : null;
    }
    function selectionRect() {
      var start = pointAt(ta.selectionStart), end = pointAt(ta.selectionEnd);
      if (!start || !end) return null;
      var range = document.createRange();
      try {
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
      } catch (e) { return null; }
      var rects = Array.prototype.slice.call(range.getClientRects()).filter(function (r) { return r.width || r.height; });
      if (!rects.length) return null;
      var area = ta.getBoundingClientRect();
      var visible = rects.filter(function (r) { return r.bottom > area.top && r.top < area.bottom && r.bottom > 0 && r.top < window.innerHeight; });
      return visible.length ? visible[0] : null;
    }
    function updateMenu() {
      if (dragging || composing || document.activeElement !== ta || ta.selectionStart === ta.selectionEnd || !ta.getClientRects().length) {
        if (menu.contains(document.activeElement)) return;
        hide(); return;
      }
      var r = selectionRect();
      if (!r) { hide(); return; }
      menu.hidden = false;
      var vw = document.documentElement.clientWidth || window.innerWidth;
      var vv = window.visualViewport;
      var minTop = vv ? vv.offsetTop + 8 : 8;
      var maxBottom = vv ? vv.offsetTop + vv.height - 8 : window.innerHeight - 8;
      var w = menu.offsetWidth, h = menu.offsetHeight;
      var left = Math.max(8, Math.min(vw - w - 8, r.left + Math.min(r.width, w) / 2 - w / 2));
      var above = r.top - h - 10, below = r.bottom + 10;
      var mobile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      // On touch screens the native selection menu usually appears above the text.
      var top = mobile ? below + 8 : above;
      if (mobile && top + h > maxBottom) top = above;
      if (!mobile && top < minTop) top = below;
      top = Math.max(minTop, Math.min(maxBottom - h, top));
      menu.style.left = Math.round(left) + "px";
      menu.style.top = Math.round(top) + "px";
    }
    function schedule(delay) {
      clearTimeout(timer);
      timer = setTimeout(updateMenu, delay == null ? 30 : delay);
    }
    function replace(start, end, replacement, selStart, selEnd) {
      var value = ta.value;
      var nextValue = value.slice(0, start) + replacement + value.slice(end);
      if (ta.maxLength >= 0 && nextValue.length > ta.maxLength && nextValue.length > value.length) {
        msg(zh() ? "内容太长，最多可输入 " + ta.maxLength + " 个字符。" : "The message is too long. Maximum " + ta.maxLength + " characters.");
        return;
      }
      var scroll = ta.scrollTop;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(start, end);
      var done = false;
      if (value !== nextValue) {
        try {
          if (replacement) done = document.execCommand("insertText", false, replacement);
          else done = document.execCommand("delete", false, null);
        } catch (e) { done = false; }
        if (!done || ta.value !== nextValue) {
          ta.value = nextValue;
        }
      }
      ta.setSelectionRange(selStart, selEnd);
      ta.scrollTop = scroll;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      schedule(30);
    }
    function apply(id) {
      var action = actions.filter(function (a) { return a.id === id; })[0];
      if (!action) return;
      var value = ta.value, start = ta.selectionStart, end = ta.selectionEnd;
      if (action.marker) {
        var m = action.marker, n = m.length;
        if (start === end) {
          // Toggle an empty pair inserted by the same button.
          if (value.slice(start - n, start) === m && start >= n && value.slice(end, end + n) === m) {
            replace(start - n, end + n, "", start - n, start - n);
          } else {
            replace(start, end, m + m, start + n, start + n);
          }
          return;
        }
        var selected = value.slice(start, end);
        if (selected.indexOf("\n") < 0 && start >= n && value.slice(start - n, start) === m && value.slice(end, end + n) === m) {
          replace(start - n, end + n, selected, start - n, end - n);
          return;
        }
        if (selected.indexOf("\n") < 0 && selected.length > n * 2 && selected.slice(0, n) === m && selected.slice(-n) === m) {
          var unwrapped = selected.slice(n, -n);
          replace(start, end, unwrapped, start, start + unwrapped.length);
          return;
        }
        if (/^\s*$/.test(selected)) {
          replace(start, end, m + selected + m, start + n, end + n);
          return;
        }
        var chunks = selected.split("\n").map(function (line) {
          if (!line.trim()) return line;
          var parts = /^(\s*(?:(?:[-*>]|[0-9]{1,9}\.)\s+)?)([\s\S]*?)(\s*)$/.exec(line);
          return parts[1] + m + parts[2] + m + parts[3];
        });
        var result = chunks.join("\n");
        var lead = (selected.match(/^\s*/) || [""])[0].length;
        var trail = (selected.match(/\s*$/) || [""])[0].length;
        if (selected.indexOf("\n") >= 0) replace(start, end, result, start, start + result.length);
        else replace(start, end, result, start + lead + n, start + result.length - trail - n);
        return;
      }

      var lineStart = start === 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
      var effectiveEnd = end > start && value[end - 1] === "\n" ? end - 1 : end;
      var lineEnd = value.indexOf("\n", effectiveEnd);
      if (lineEnd < 0) lineEnd = value.length;
      var block = value.slice(lineStart, lineEnd);
      var lines = block.split("\n");
      var prefixRe = /^([ \t]*)([-*] |[0-9]{1,9}\. |> )?/;
      var typeRe = id === "bullet" ? /^[ \t]*[-*] / : id === "number" ? /^[ \t]*[0-9]{1,9}\. / : /^[ \t]*> /;
      var nonempty = lines.filter(function (l) { return l.trim(); });
      var remove = (nonempty.length ? nonempty : lines).every(function (l) { return typeRe.test(l); });
      var counter = 0;
      var changed = lines.map(function (line) {
        if (lines.length > 1 && !line.trim()) return line;
        var match = prefixRe.exec(line), indent = match[1], old = match[2] || "";
        var rest = line.slice(indent.length + old.length);
        counter++;
        return indent + (remove ? "" : id === "bullet" ? "- " : id === "number" ? counter + ". " : "> ") + rest;
      }).join("\n");
      if (start === end) {
        var cursor = Math.max(lineStart, start + changed.length - block.length);
        replace(lineStart, lineEnd, changed, cursor, cursor);
      } else {
        replace(lineStart, lineEnd, changed, lineStart, lineStart + changed.length);
      }
    }

    [toolbar, menu].forEach(function (bar) {
      bar.addEventListener("pointerdown", function (e) {
        if (e.target.closest("button")) e.preventDefault();
      });
      bar.addEventListener("mousedown", function (e) {
        if (e.target.closest("button")) e.preventDefault();
      });
      bar.addEventListener("click", function (e) {
        var b = e.target.closest("[data-ann-format]");
        if (!b) return;
        e.preventDefault();
        apply(b.getAttribute("data-ann-format"));
      });
    });

    ta.addEventListener("input", function () { syncEditor(); schedule(); });
    ta.addEventListener("select", function () { schedule(); });
    ta.addEventListener("keyup", function (e) { if (e.key !== "Escape") schedule(); });
    ta.addEventListener("pointerdown", function () { dragging = true; hide(); });
    document.addEventListener("pointerup", function () {
      if (dragging) { dragging = false; schedule(80); }
    });
    document.addEventListener("pointercancel", function () { dragging = false; schedule(120); });
    document.addEventListener("pointerdown", function (e) {
      if (e.target !== ta && !menu.contains(e.target) && !toolbar.contains(e.target)) hide();
    });
    document.addEventListener("selectionchange", function () {
      if (document.activeElement === ta) schedule(60);
    });
    ta.addEventListener("focus", function () { schedule(); });
    ta.addEventListener("blur", function () {
      setTimeout(function () {
        if (document.activeElement !== ta && !menu.contains(document.activeElement)) hide();
      }, 180);
    });
    ta.addEventListener("compositionstart", function () { composing = true; hide(); syncEditor(); });
    ta.addEventListener("compositionend", function () { composing = false; syncEditor(); schedule(); });
    ta.addEventListener("scroll", function () { scrollSync(); if (!menu.hidden) schedule(); });
    window.addEventListener("scroll", function (e) {
      if (menu.contains(e.target)) return;
      if (!menu.hidden || document.activeElement === ta) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(function () { scrollSync(); if (!menu.hidden) updateMenu(); });
      }
    }, true);
    window.addEventListener("resize", function () { geometry(); if (!menu.hidden) updateMenu(); });
    if (window.visualViewport) window.visualViewport.addEventListener("resize", function () { if (!menu.hidden) updateMenu(); });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) { hide(); e.stopPropagation(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !composing) {
        var key = e.key.toLowerCase();
        var id = !e.shiftKey && key === "b" ? "bold" : !e.shiftKey && key === "i" ? "italic" : e.shiftKey && key === "x" ? "strike" : "";
        if (id) { e.preventDefault(); apply(id); }
      }
    });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { geometry(); if (!menu.hidden) updateMenu(); });
      ro.observe(ta);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(geometry);
    document.addEventListener("tpg-langchange", function () { labels(); geometry(); if (!menu.hidden) updateMenu(); });
    document.addEventListener("tpg-ann-reset", hide);
    labels();
    syncEditor();
  })();

  TPG.loadAnnouncements = function () { if ($("ann-preview") && $("ann-compose") && !$("ann-compose").hidden) renderPreview(); return loadList(); };
  document.addEventListener("tpg-langchange", function () {
    if ($("ann-send")) $("ann-send").textContent = editing ? t("update") : t("sendToAll");
    if ($("ann-preview") && $("ann-compose") && !$("ann-compose").hidden) renderPreview();
    loadList();
  });
})();
