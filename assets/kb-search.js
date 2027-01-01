(function () {
  "use strict";
  var STOP = new Set("the a an of to in on for and or is are be do does how what which can i my me you your it this that with at by from as about please 的 了 是 我 你 在 有 和 与 吗 呢 什么 怎么 怎样 如何 请 问 这 那 个 要 会 可以 多少".split(" "));
  var SYN = [
    ["工厂","厂房","厂","factory","kilang"],
    ["仓库","warehouse","gudang"],
    ["外国人","外国","foreigner","foreign","asing"],
    ["印花税","stamp duty","duti setem"],
    ["律师费","legal fee","solicitor","yuran guaman"],
    ["电力","电","power","electricity","amp","安培","kva"],
    ["租","出租","rent","rental","sewa"],
    ["买","购买","buy","purchase","beli"],
    ["执照","licence","license","lesen"],
    ["地契","title","hakmilik"],
    ["签到","check-in","checkin"],
    ["柔佛","johor"], ["新山","johor bahru","jb"], ["士乃","senai"], ["古来","kulai"],
    ["士古来","skudai"],
    ["巴西古当","pasir gudang"], ["依斯干达","iskandar"], ["振林山","gelang patah"], ["地不佬","tebrau"],
    ["ccc","cfo","cf","完工及符合证书","入伙证明","certificate of completion and compliance","certificate of fitness for occupation"],
    ["拍卖","lelong","auction"],
    ["出顶","business takeover","pengambilalihan perniagaan"],
    ["门牌税","cukai pintu","cukai taksiran","assessment tax"],
    ["地税","cukai tanah","quit rent"],
    ["保险","insurans","insurance"],
    ["贷款","pinjaman","loan"],
    ["押金","deposit"],
    ["公积金","epf","kwsp"],
    ["买卖合约","perjanjian jual beli","spa"]
  ];
  function norm(s) { return String(s == null ? "" : s).normalize("NFKC").toLowerCase(); }
  function tokenize(s) {
    s = norm(s);
    var out = [];
    var words = s.match(/[a-z0-9][a-z0-9\-\.]*/g) || [];
    words.forEach(function (w) {
      w = w.replace(/[\-\.]+$/, "");
      if (w.length >= 2 && !STOP.has(w)) out.push(w);
    });
    (s.match(/[\u3400-\u9fff]+/g) || []).forEach(function (run) {
      if (run.length === 1) { if (!STOP.has(run)) out.push(run); return; }
      for (var i = 0; i < run.length - 1; i++) {
        var b = run.slice(i, i + 2);
        if (!STOP.has(b)) out.push(b);
      }
    });
    return out;
  }
  function collect(v, out) {
    if (v == null) return;
    if (typeof v === "string" || typeof v === "number") { if (String(v).trim()) out.push(String(v)); return; }
    if (Array.isArray(v)) { v.forEach(function (x) { collect(x, out); }); return; }
    if (typeof v === "object") {
      Object.keys(v).forEach(function (k) { if (k !== "url" && k !== "id") collect(v[k], out); });
    }
  }
  function lines(v) { var out = []; collect(v, out); return out; }
  function matchesSyn(s, x) {
    if (/[\u3400-\u9fff]/.test(x)) return s.indexOf(x) >= 0;
    var i = s.indexOf(x), alnum = /[a-z0-9]/;
    while (i >= 0) {
      var before = i > 0 ? s.charAt(i - 1) : "", after = s.charAt(i + x.length);
      if ((!before || !alnum.test(before)) && (!after || !alnum.test(after))) return true;
      i = s.indexOf(x, i + 1);
    }
    return false;
  }
  function expandQuery(s) {
    return SYN.filter(function (g) { return g.some(function (x) { return matchesSyn(s, x); }); });
  }
  function snippet(doc, q, terms) {
    var s = norm(q).trim(), best = "", bestPos = -1, bestScore = 0;
    var candidates = [s].concat(s.split(/\s+/)).concat(terms || []);
    candidates = candidates.filter(function (x, i) { return x && !STOP.has(x) && candidates.indexOf(x) === i; });
    doc.parts.forEach(function (part) {
      var low = norm(part), score = 0, pos = -1, top = 0;
      candidates.forEach(function (c, j) {
        var k = low.indexOf(c);
        if (k < 0) return;
        var weight = j === 0 ? 100 : (c.length >= 2 ? Math.min(c.length, 12) : 0.5);
        score += weight;
        if (weight > top) { top = weight; pos = k; }
      });
      if (score > 0) {
        var hasZh = /[\u3400-\u9fff]/.test(part);
        var zh = typeof document === "undefined" || /^zh/i.test(document.documentElement.lang);
        if (zh && hasZh) score *= 1.5;
        if (!zh && !hasZh) score *= 1.3;
        if (/^[\u3400-\u9fffA-Za-z0-9].{0,12}$/.test(part)) score *= 0.8;
      }
      if (score > bestScore) { bestScore = score; best = part; bestPos = pos; }
    });
    if (!best) best = doc.article.summary || doc.parts[0] || "";
    best = String(best);
    if (bestPos < 0) bestPos = 0;
    var start = Math.max(0, bestPos - 28), end = Math.min(best.length, start + 120);
    var latin = /[A-Za-z0-9]/;
    if (start > 0 && latin.test(best.charAt(start - 1)) && latin.test(best.charAt(start))) {
      while (start < bestPos && latin.test(best.charAt(start))) start++;
    }
    if (end < best.length && latin.test(best.charAt(end - 1)) && latin.test(best.charAt(end))) {
      while (end > bestPos + 1 && end > start && latin.test(best.charAt(end - 1))) end--;
    }
    return (start > 0 ? "…" : "") + best.slice(start, end).replace(/\s+/g, " ") + (end < best.length ? "…" : "");
  }
  function makeDocs(articles) {
    return (articles || []).filter(function (a) { return a && a.id; }).map(function (a, i) {
      var parts = [];
      Object.keys(a).forEach(function (k) {
        if (["id","title","titleEn","summary","summaryEn","sources"].indexOf(k) < 0) collect(a[k], parts);
      });
      return {id:i, article:a, parts:parts.concat(lines([a.summary,a.summaryEn])), title:lines([a.title,a.titleEn]).join(" "),
        summary:lines([a.summary,a.summaryEn]).join(" "), text:parts.join("\n")};
    });
  }
  function fallback(articles, q) {
    var s = norm(q).trim();
    if (!s) return [];
    var words = s.split(/\s+/).filter(Boolean), out = [];
    makeDocs(articles).forEach(function (d) {
      var title = norm(d.title + " " + d.summary), body = norm(d.text), all = title + "\n" + body;
      if (!words.every(function (w) { return all.indexOf(w) >= 0; })) return;
      out.push({article:d.article, snippet:snippet(d,q,words), score:1 + (title.indexOf(s) >= 0 ? 5 : 0) + (body.indexOf(s) >= 0 ? 2 : 0)});
    });
    return out.sort(function (a,b) { return b.score-a.score; });
  }
  function split(x) { return String(x).split(" ").filter(Boolean); }
  function build(articles, MS) {
    var docs = makeDocs(articles);
    var ms = new MS({fields:["title","summary","text"], tokenize:tokenize, processTerm:function (t) { return t; }});
    ms.addAll(docs.map(function (d) { return {id:d.id,title:d.title,summary:d.summary,text:d.text}; }));
    var vocabulary = new Set();
    docs.forEach(function (d) { tokenize(d.title+"\n"+d.summary+"\n"+d.text).forEach(function (t) { vocabulary.add(t); }); });
    SYN.forEach(function (g) { g.forEach(function (x) { tokenize(x).forEach(function (t) { vocabulary.add(t); }); }); });
    function correct(t) {
      if (!/^[a-z]{4,}$/.test(t) || vocabulary.has(t)) return t;
      for (var i = 0; i < t.length - 1; i++) {
        if (t.charAt(i) === t.charAt(i + 1)) continue;
        var v = t.slice(0,i) + t.charAt(i+1) + t.charAt(i) + t.slice(i+2);
        if (vocabulary.has(v)) return v;
      }
      return t;
    }
    return {
      search:function (q) {
        var s = norm(q).trim();
        if (!s) return [];
        var original = tokenize(s), toks = original.map(correct), map = new Map();
        toks.forEach(function (t, i) {
          if (t !== original[i]) s = s.split(original[i]).join(t);
        });
        function add(results, factor) {
          results.forEach(function (r) {
            var cur = map.get(r.id);
            if (!cur) { cur = {id:r.id,score:0,terms:[]}; map.set(r.id,cur); }
            cur.score += r.score * factor;
            cur.terms = cur.terms.concat(r.terms || []);
          });
        }
        if (toks.length) add(ms.search(toks.join(" "), {
          tokenize:split, combineWith:"OR",
          prefix:function (t) { return !/[\u3400-\u9fff]/.test(t) && t.length >= 2; },
          fuzzy:function (t) {
            if (/[\u3400-\u9fff]/.test(t) || t.length < 4) return false;
            return t.length >= 7 ? 2 : 1;
          },
          boost:{title:3,summary:2}, weight:{fuzzy:0.45,prefix:0.4}
        }),1);
        expandQuery(s).forEach(function (g) {
          var extra = tokenize(g.join(" ")).filter(function (t) { return toks.indexOf(t) < 0; });
          if (extra.length) add(ms.search(extra.join(" "), {
            tokenize:split, combineWith:"OR", prefix:false, fuzzy:false, boost:{title:3,summary:2}
          }), g[0] === "ccc" ? 1.5 : 0.3);
        });
        docs.forEach(function (d) {
          var title=norm(d.title), all=norm(d.title+"\n"+d.summary+"\n"+d.text);
          if (all.indexOf(s) < 0) return;
          var cur=map.get(d.id);
          if (!cur) {
            if (!(toks.length === 0 || s.length <= 2 || /\d/.test(s))) return;
            cur={id:d.id,score:0,terms:[s]}; map.set(d.id,cur);
          }
          cur.score = cur.score * (title.indexOf(s)>=0 ? 1.6 : 1.25) + (cur.score ? 0 : 1);
        });
        var results=Array.from(map.values()).sort(function (a,b) { return b.score-a.score; });
        if (results.length) {
          var min=results[0].score*0.12;
          results=results.filter(function (r) { return r.score>=min; });
        }
        if (!results.length) return fallback(articles,q);
        return results.map(function (r) {
          var d=docs[r.id];
          return {article:d.article,snippet:snippet(d,q,toks.concat(r.terms)),score:r.score};
        });
      }
    };
  }
  var api={build:build,fallback:fallback,tokenize:tokenize};
  if (typeof module !== "undefined" && module.exports) module.exports=api;
  else window.TPGKBSearch=api;
})();
