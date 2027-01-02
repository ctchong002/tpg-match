(function () {
  var TPG = window.TPG, sb = TPG.sb, $ = function (i) { return document.getElementById(i); };
  function show(id) { ["boot", "login", "blocked", "app"].forEach(function (x) { $(x).hidden = x !== id; }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function t(key, vars) { return window.TPG_I18N ? TPG_I18N.tx(key, vars) : key; }
  function roleLab(r) { return t({ owner: "roleOwner", admin: "roleAdmin", editor: "roleEditor", agent: "roleAgent" }[r] || "") || r; }
  function typLab(v) {
    var map = { highrise: "typHighrise", landed: "typLanded", industry: "typIndustry", commercial: "typCommercial", land: "typLand", "business takeover": "bizTakeover", terrace: "typTerrace", "semi-d": "typSemi", cluster: "typCluster", bungalow: "typBungalow", apartment: "typApt", townhouse: "typTownhouse", condo: "typCondo", factory: "typFactory", warehouse: "typWarehouse", shoplot: "typShoplot" };
    return t(map[String(v || "").toLowerCase()] || "") || v;
  }
  function displayTitle(title) {
    var m = String(title || "").match(/^(\d+) 个新盘符合你的需求 · \1 new matching listings?$/);
    if (m) return t(Number(m[1]) === 1 ? "notifTitleMatch" : "notifTitleMatchPl", { n: m[1] });
    return title;
  }
  function noticeTitle(n) {
    var title = displayTitle(n.title || "");
    return TPG.annFormat && TPG.annFormat.isAnnouncement(n) && title ? TPG.annFormat.inline(title) : esc(title);
  }
  function msg(id, text, ok) { var e = $(id); e.textContent = text || ""; e.className = "msg" + (ok ? " ok" : ""); }
  function errText(e) {
    var m = (e && (e.message || e.msg)) || String(e);
    if (/Database error saving new user|not authori[sz]ed|42501/i.test(m)) return t("emailNotAuthorised");
    if (/rate limit|too many|security purposes/i.test(m)) return t("tooManyRequests", { m: m });
    return m;
  }

  // ---------- login ----------
  var email = "";
  var pendingCheckin = new URLSearchParams(location.hash.split("?")[1]).get("checkin");
  if (/^#meeting[?]/.test(location.hash) && (pendingCheckin === "weekly" || /^[\da-f-]{36}$/i.test(pendingCheckin || ""))) {
    sessionStorage.setItem("tpg-checkin", pendingCheckin);
  }
  $("f-email").addEventListener("submit", function (ev) {
    ev.preventDefault(); email = $("email").value.trim().toLowerCase(); msg("login-msg", t("sending"), true);
    sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }).then(function (r) {
      if (r.error) return msg("login-msg", errText(r.error));
      $("sent-to").textContent = email; $("f-email").hidden = true; $("f-code").hidden = false; msg("login-msg", ""); $("code").focus();
    });
  });
  $("f-code").addEventListener("submit", function (ev) {
    ev.preventDefault(); msg("login-msg", t("verifying"), true);
    sb.auth.verifyOtp({ email: email, token: $("code").value.trim(), type: "email" }).then(function (r) {
      if (r.error) return msg("login-msg", errText(r.error));
      msg("login-msg", ""); enter();
    });
  });
  $("back").addEventListener("click", function () { $("f-email").hidden = false; $("f-code").hidden = true; msg("login-msg", ""); });
  $("out").addEventListener("click", TPG.signOut); $("out2").addEventListener("click", TPG.signOut);
  function setSettingsOpen(on) {
    $("wa-settings").hidden = !on;
    $("wa-settings-backdrop").hidden = !on;
  }
  TPG.setSettingsOpen = setSettingsOpen;
  $("wa-settings-btn").addEventListener("click", function () { setSettingsOpen(true); });
  $("wa-settings-close").addEventListener("click", function () { setSettingsOpen(false); });
  $("wa-settings-backdrop").addEventListener("click", function () { setSettingsOpen(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && $("wa-settings") && !$("wa-settings").hidden) setSettingsOpen(false);
  });

  // ---------- after login ----------
  var started = false, myRole = "";
  function enter() {
    TPG.checkAccess().then(function (a) {
      if (!a || a.status !== "active") { TPG.clearCache(); show("blocked"); return; }
      if (started) return; started = true;
      myRole = a.role;
      $("a-role").disabled = myRole !== "owner";
      $("who").textContent = (a.full_name || a.email) + " · " + roleLab(a.role);
      $("tab-agents").hidden = !(a.role === "owner" || a.role === "admin");
      $("tab-announce").hidden = false;
      var canAnn = a.role === "owner" || a.role === "admin" || a.role === "editor";
      document.body.classList.toggle("is-admin", a.role === "owner" || a.role === "admin");
      document.body.classList.toggle("can-announce", canAnn);
      if ($("ann-compose")) $("ann-compose").hidden = !canAnn;
      if ($("ann-read")) $("ann-read").hidden = canAnn;
      if (a.role === "owner" && !$("a-role").querySelector("option[value='editor']")) {
        var opt = document.createElement("option"); opt.value = "editor"; opt.setAttribute("data-i18n", "roleEditor"); opt.textContent = t("roleEditor"); $("a-role").appendChild(opt);
      }
      show("app");
      fillNavCounts();
      var route = (location.hash || "#industry").slice(1).split("?");
      var params = new URLSearchParams(route[1]);
      var checkinToken = sessionStorage.getItem("tpg-checkin");
      sessionStorage.removeItem("tpg-checkin");
      if (checkinToken) openTab("meeting", null, checkinToken);
      else openTab(route[0], params.get("listing"), params.get("checkin"), params.get("n"), params.get("sr"), params.get("r"), params.get("g"));
      refreshInboxBadge();
      maybeShowUnreadPopup(a.email || "");
      if (window.TPGWa) TPGWa.bindProfile(sb, a.email || "");
      if (window.TPGSettings) TPGSettings.bindProfile(sb, a.email || "");
      if (window.TPGFav) TPGFav.bind(sb);
      sb.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("email", a.email).then(function () {});
    }).catch(function (e) { $("blocked-msg").textContent = errText(e); show("blocked"); });
  }

  // ---------- tabs ----------
  var listingTypes = { D: "I", S: "I", C: "I", T: "I", W: "I", F: "I", O: "I", X: "I", P: "C", B: "B", E: "C", H: "C", K: "C", L: "L" };
  TPG.findListingId = function (id) {
    var tabs = { I: "industry", C: "commercial", B: "commercial", L: "land" };
    var cat = id.charAt(0) === "R" ? "residential" : "industry";
    return TPG.getData(cat).then(function (data) {
      var rows = cat === "industry" ? data.FDATA.L : data.RES.L;
      var index = rows.findIndex(function (row) {
        var reference = cat === "industry" ? row.id : row[0];
        return String(reference || "").toUpperCase() === id;
      });
      if (index < 0) return null;
      var row = rows[index];
      return { id: data.listingIds[index], tab: cat === "industry" ? tabs[listingTypes[row.t] || "I"] : cat };
    });
  };
  function fillNavCounts() {
    function fmt(n) { return Number(n).toLocaleString("en-US"); }
    if (!TPG.getData) return;
    TPG.getData("industry").then(function (d) {
      var L = (d.FDATA && d.FDATA.L) || [], CN = { I: 0, C: 0, L: 0, B: 0 };
      L.forEach(function (x) { CN[listingTypes[x.t] || "I"]++; });
      if ($("nI")) $("nI").textContent = fmt(CN.I);
      if ($("nC")) $("nC").textContent = fmt(CN.C + CN.B);
      if ($("nL")) $("nL").textContent = fmt(CN.L);
    }).catch(function () {});
    TPG.getData("residential").then(function (d) {
      var n = (d.RES && d.RES.L && d.RES.L.length) || (d.listingIds && d.listingIds.length) || 0;
      if ($("nR")) $("nR").textContent = fmt(n);
    }).catch(function () {});
  }

  function openTab(t, listingId, checkinToken, notifIds, sr, reqId, sub) {
    var TYPE_TABS = { industry: "I", commercial: "C", land: "L" };
    if (t === "takeover") { t = "commercial"; sr = "t"; }
    if (["industry", "commercial", "land", "residential", "projects", "matches", "meeting", "announcements", "agents", "tools", "tools-more"].indexOf(t) < 0
        || (t === "agents" && $("tab-agents").hidden)
        || (t === "announcements" && $("tab-announce").hidden)) t = "industry";
    [].forEach.call($("tabs").querySelectorAll("button[data-tab]"), function (b) { b.classList.toggle("on", b.dataset.tab === t); });
    var typeCat = TYPE_TABS[t] || null;
    var listingPane = typeCat ? "industry" : (t === "residential" ? "residential" : null);
    listingId = listingPane && /^\d+$/.test(listingId || "") ? listingId : null;
    if (t !== "commercial") sr = null;
    else if (sr !== "t") sr = null;
    ["industry", "residential"].forEach(function (c) {
      var frame = $("fr-" + c);
      frame.hidden = c !== listingPane;
      if (c === listingPane) {
        var q = ["v=reinstatement-zero-20261230"];
        // A deep-linked listing may be any industry-library type; don't lock the category.
        if (typeCat && !listingId) q.push("cat=" + typeCat);
        if (sr === "t" && !listingId) q.push("sr=t");
        if (listingId) q.push("listing=" + listingId);
        var source = c + "/" + (q.length ? "?" + q.join("&") : "");
        if (frame.getAttribute("src") !== source) frame.src = source;
      }
    });
    if ($("pane-projects")) $("pane-projects").hidden = t !== "projects";
    $("pane-meeting").hidden = t !== "meeting";
    if (t === "meeting") TPG.loadMeetingHub(checkinToken);
    else TPG.clearMeetingHub();
    $("pane-matches").hidden = t !== "matches"; $("pane-agents").hidden = t !== "agents";
    $("pane-announcements").hidden = t !== "announcements";
    notifIds = t === "matches" && /^\d+(,\d+)*$/.test(notifIds || "") ? notifIds : null;
    reqId = notifIds && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reqId || "") ? String(reqId).toLowerCase() : null;
    sub = reqId && typeof sub === "string" && sub.indexOf("|") >= 0 && sub.length <= 200 ? sub : null;
    if (t === "matches") {
      if (window.TPGDemand) TPGDemand.enter(!!notifIds);
      if (TPG.focusMatches) TPG.focusMatches(notifIds ? notifIds.split(",") : null, reqId, sub);
      loadMatches();
    }
    if (t === "agents") loadAgents();
    if (t === "announcements" && TPG.loadAnnouncements) TPG.loadAnnouncements();
    var extra = listingId ? "?listing=" + listingId : notifIds ? "?n=" + notifIds + (reqId ? "&r=" + reqId : "") + (sub ? "&g=" + encodeURIComponent(sub) : "") : (sr === "t" ? "?sr=t" : "");
    if (window.TPGTools) TPGTools.sync(t);
    if (window.TPGMoreTools) TPGMoreTools.sync(t);
    history.replaceState(null, "", "#" + t + extra);
  }
  TPG.openMeetingListing = openTab;
  $("tabs").addEventListener("click", function (e) { var b = e.target.closest("button[data-tab]"); if (b) openTab(b.dataset.tab); });

  // ---------- My Matches (matches.js) ----------
  function loadMatches() { if (TPG.loadMatches) TPG.loadMatches(); }

  // ---------- Agents (owner/admin) ----------
  var agents = [], editingAgent = null;
  function resetAgentForm() {
    editingAgent = null;
    $("f-agent").reset();
    $("a-email").readOnly = false;
    var own = $("a-role").querySelector("option[value='owner']"); if (own) own.remove();
    $("a-role").disabled = myRole !== "owner";
    if (myRole !== "owner") $("a-role").value = "agent";
    $("a-save").textContent = t("add");
    $("a-cancel").hidden = true;
    $("a-email-hint").hidden = true;
    msg("agent-msg", "");
  }
  function renderAgents() {
    var f = $("a-filter").value.trim().toLowerCase();
    $("agents").innerHTML = agents.filter(function (a) { return !f || (a.email + " " + (a.full_name || "") + " " + agentRen(a)).toLowerCase().indexOf(f) >= 0; }).map(function (a) {
      var on = a.status === "active";
      var acts = "<button class='btn sm grey' data-edit='" + esc(a.email) + "'>" + esc(t("edit")) + "</button>";
      if (a.role !== "owner" && (myRole === "owner" || a.role === "agent")) {
        acts += "<button class='btn sm " + (on ? "grey" : "") + "' data-toggle='" + esc(a.email) + "' data-to='" + (on ? "inactive" : "active") + "'>" + esc(on ? t("setInactive") : t("restoreActive")) + "</button>";
      }
      return "<div class='item'><div class='t'>" + esc(a.full_name || "-") + " <span class='tag'>" + esc(roleLab(a.role)) + "</span><span class='tag " + (on ? "" : "off") + "'>" + esc(on ? t("statusActive") : t("statusInactive")) + "</span></div>" +
        "<div class='muted' style='overflow-wrap:anywhere'>" + esc(a.email) + (a.phone ? " · " + esc(a.phone) : "") + "</div>" +
        agentRegLabel(a) +
        "<div class='acts' style='margin-top:6px'>" + acts + "</div></div>";
    }).join("") || "<p class='muted'>" + esc(t("noAgents")) + "</p>";
  }
  function loadAgents() {
    sb.from("allowlist").select("email,full_name,phone,ren,pea,note,role,status,created_at").order("created_at").then(function (r) {
      if (r.error) return msg("agent-msg", errText(r.error)); agents = r.data; renderAgents();
    });
  }
  $("a-filter").addEventListener("input", renderAgents);
  $("a-cancel").addEventListener("click", resetAgentForm);
  $("agents").addEventListener("click", function (e) {
    var ed = e.target.closest("button[data-edit]");
    if (ed) {
      var a = agents.filter(function (x) { return x.email === ed.dataset.edit; })[0];
      if (!a) return;
      editingAgent = a;
      $("a-email").value = a.email;
      $("a-email").readOnly = !(myRole === "owner" || a.role === "agent");
      $("a-name").value = a.full_name || "";
      $("a-phone").value = a.phone || "";
      $("a-ren").value = a.ren || a.pea || "";
      $("a-note").value = a.note || "";
      var own = $("a-role").querySelector("option[value='owner']");
      if (a.role === "owner") {
        if (!own) { own = document.createElement("option"); own.value = "owner"; own.setAttribute("data-i18n", "roleOwner"); own.textContent = t("roleOwner"); $("a-role").appendChild(own); }
      } else if (own) own.remove();
      $("a-role").value = a.role;
      $("a-role").disabled = myRole !== "owner" || a.role === "owner";
      $("a-save").textContent = t("save");
      $("a-cancel").hidden = false;
      $("a-email-hint").hidden = false;
      $("a-email-hint").textContent = $("a-email").readOnly ? t("emailHintOwnerOnly") : t("emailHint");
      msg("agent-msg", "");
      $("f-agent").scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var b = e.target.closest("button[data-toggle]"); if (!b) return;
    function applyToggle() {
      sb.from("allowlist").update({ status: to }).eq("email", email).then(function (r) { if (r.error) alert(errText(r.error)); loadAgents(); });
    }
    var to = b.dataset.to, email = b.dataset.toggle;
    if (to !== "inactive") { applyToggle(); return; }
    if (document.getElementById("agent-deactivate-dialog")) return;
    var dialog = document.createElement("dialog");
    dialog.id = "agent-deactivate-dialog";
    dialog.className = "wa-chooser-card";
    dialog.setAttribute("aria-label", t("setInactive"));
    dialog.setAttribute("aria-describedby", "agent-deactivate-text");
    dialog.style.cssText = "box-sizing:border-box;position:fixed;inset:0;width:min(420px,calc(100% - 24px));max-height:calc(100% - 24px);margin:auto;overflow:auto;text-align:left;background:var(--card,#16130F);color:var(--ink,#F4EDE3)";
    dialog.innerHTML = '<div id="agent-deactivate-text"><p lang="zh-CN" style="margin:0 0 10px;font-size:16px;line-height:1.5">停用前请先导出名片。确认这位 agent 已导出私人名片了吗？停用后他将无法登入门户导出。</p>' +
      '<p lang="en" style="margin:0 0 18px;font-size:14px;line-height:1.5">Please export their name cards before deactivating. Confirm that this agent has exported their private name cards? Once deactivated, they will not be able to log in to the portal to export them.</p></div>' +
      '<button type="button" class="wa-chooser-btn" data-deactivate="confirm">确认 / Confirm</button>' +
      '<button type="button" class="wa-chooser-btn alt" data-deactivate="cancel" autofocus>取消 / Cancel</button>';
    var done = false;
    function closeDialog(confirmed) {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      if (b.isConnected) b.focus({ preventScroll: true });
      if (confirmed) applyToggle();
    }
    dialog.querySelector('[data-deactivate="confirm"]').addEventListener("click", function () { closeDialog(true); });
    dialog.querySelector('[data-deactivate="cancel"]').addEventListener("click", function () { closeDialog(false); });
    dialog.addEventListener("cancel", function (ev) { ev.preventDefault(); closeDialog(false); });
    var style = document.createElement("style");
    style.textContent = "html #agent-deactivate-dialog{background:var(--card,#16130F);color:var(--ink,#F4EDE3);border-radius:16px;backdrop-filter:none;-webkit-backdrop-filter:none}html.tpg-glass:not(.theme-light) #agent-deactivate-dialog{background:#16130F;color:#F4EDE3}html #agent-deactivate-dialog::backdrop{background:rgba(6,5,4,.72)}";
    dialog.appendChild(style);
    document.body.appendChild(dialog);
    dialog.showModal();
    dialog.querySelector('[data-deactivate="cancel"]').focus();
  });
  $("f-agent").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("a-name").value.trim() || null, phone = $("a-phone").value.trim() || null, note = $("a-note").value.trim() || null;
    var renValue = $("a-ren").value.trim();
    var renOriginal = editingAgent ? (editingAgent.ren || editingAgent.pea || "") : "";
    var renChanged = editingAgent ? renValue !== renOriginal : true;
    var ren = null;
    if (renChanged) {
      try { ren = parseRen(renValue); } catch (e) { return msg("agent-msg", e.message); }
    }
    if (editingAgent) {
      var patch = { full_name: name, phone: phone, note: note };
      if (renChanged) {
        patch.ren = ren;
        if (editingAgent.pea) patch.pea = null;
      }
      if (myRole === "owner" && editingAgent.role !== "owner" && !$("a-role").disabled) patch.role = $("a-role").value;
      var newEmail = $("a-email").value.trim().toLowerCase();
      var key = editingAgent.email;
      var save = Promise.resolve();
      if (newEmail && newEmail !== editingAgent.email) {
        if ($("a-email").readOnly) return msg("agent-msg", t("emailHintOwnerOnly"));
        save = sb.rpc("admin_set_agent_email", { p_old: editingAgent.email, p_new: newEmail }).then(function (r) {
          if (r.error) throw r.error;
          key = newEmail;
        });
      }
      save.then(function () {
        return sb.from("allowlist").update(patch).eq("email", key);
      }).then(function (r) {
        if (r.error) return msg("agent-msg", errText(r.error));
        msg("agent-msg", t("updatedKey", { key: key }), true);
        TPG.checkAccess().catch(function () {});
        resetAgentForm();
        loadAgents();
      }).catch(function (e) { msg("agent-msg", errText(e)); });
      return;
    }
    var row = { email: $("a-email").value.trim().toLowerCase(), full_name: name, phone: phone, note: note, role: myRole === "owner" ? $("a-role").value : "agent" };
    if (ren) row.ren = ren;
    sb.from("allowlist").insert(row).then(function (r) {
      if (r.error) return msg("agent-msg", /duplicate/i.test(r.error.message) ? t("alreadyOnList") : errText(r.error));
      msg("agent-msg", t("addedOk", { email: row.email }), true); resetAgentForm(); loadAgents();
    });
  });



  // ---------- Authorised agents: optional REN, bulk upload and export ----------
  function az() {
    var l = "";
    try { l = TPG_I18N.tx("authorisedAgents") === TPG_I18N.STR.zh.authorisedAgents ? "zh" : "en"; } catch (e) {}
    return l === "zh";
  }
  function at(zhText, enText) { return az() ? zhText : enText; }
  function canManageAgents() { return myRole === "owner" || myRole === "admin"; }
  function agentRen(a) {
    var values = [a.ren, a.pea].filter(function (v) { return v != null && String(v).trim() !== ""; });
    return values.join(" · ");
  }
  function parseRen(value) {
    var v = String(value == null ? "" : value).trim().replace(/\s+/g, " ").toUpperCase();
    if (!v) return null;
    v = v.replace(/^(PEA|REN|PE|E) ?([0-9]+)$/, "$1 $2");
    if (!/^((PEA|REN|PE|E) )?[0-9]{1,20}$/.test(v)) {
      throw new Error(at("REN 格式不正确，请填写例如 18993、REN 18993、E 1234 或 PEA 1234，或留空。", "Invalid REN. Use, for example, 18993, REN 18993, E 1234 or PEA 1234, or leave it blank."));
    }
    return v;
  }
  function csvSafeAgent(value) {
    var s = String(value == null ? "" : value);
    if (/^[\s]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadAgents(rows, filename) {
    var csv = "\ufeff" + rows.map(function (r) { return r.map(csvSafeAgent).join(","); }).join("\r\n") + "\r\n";
    var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    var a = document.createElement("a"); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function parseAgentCsv(text) {
    text = text.replace(/^\ufeff/, "");
    var delimiter = ",", first = "", quoted = false;
    for (var c = 0; c < text.length; c++) {
      var ch = text[c];
      if (ch === '"') quoted = !quoted;
      if (!quoted && (ch === "\n" || ch === "\r")) break;
      first += ch;
    }
    if (first.indexOf(",") < 0) {
      if (first.indexOf("\t") >= 0) delimiter = "\t";
      else if (first.indexOf(";") >= 0) delimiter = ";";
    }
    var rows = [], row = [], cell = "", inQuote = false, closed = false, line = 1;
    function endRow() {
      row.push(cell);
      if (row.some(function (v) { return v.trim() !== ""; })) rows.push({ cells: row, line: line });
      row = []; cell = ""; closed = false; line++;
    }
    for (var i = 0; i < text.length; i++) {
      var x = text[i];
      if (inQuote) {
        if (x === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; }
          else { inQuote = false; closed = true; }
        } else cell += x;
      } else if (x === delimiter) { row.push(cell); cell = ""; closed = false; }
      else if (x === "\n" || x === "\r") {
        if (x === "\r" && text[i + 1] === "\n") i++;
        endRow();
      } else if (x === '"' && !cell && !closed) inQuote = true;
      else {
        if (closed || x === '"') throw new Error(at("CSV 引号格式不正确。", "Invalid CSV quoting."));
        cell += x;
      }
    }
    if (inQuote) throw new Error(at("CSV 引号没有闭合。", "Unclosed quote in CSV."));
    if (cell || row.length || closed) endRow();
    return rows;
  }
  async function parseAgentXlsx(buffer) {
    var bad = function () { return new Error(at("无法读取 Excel 文件，请使用 .xlsx 或 CSV 文件。", "Cannot read this Excel file. Please use an .xlsx or CSV file.")); };
    var u = new Uint8Array(buffer), dv = new DataView(buffer);
    if (u.length < 22) throw bad();
    var end = -1;
    for (var p = u.length - 22; p >= Math.max(0, u.length - 65557); p--) {
      if (dv.getUint32(p, true) === 0x06054b50) { end = p; break; }
    }
    if (end < 0) throw bad();
    var count = dv.getUint16(end + 10, true), pos = dv.getUint32(end + 16, true), entries = Object.create(null);
    for (var n = 0; n < count; n++) {
      if (pos + 46 > u.length || dv.getUint32(pos, true) !== 0x02014b50) throw bad();
      var nl = dv.getUint16(pos + 28, true), el = dv.getUint16(pos + 30, true), cl = dv.getUint16(pos + 32, true);
      var name = new TextDecoder().decode(u.subarray(pos + 46, pos + 46 + nl));
      entries[name] = { flags: dv.getUint16(pos + 8, true), method: dv.getUint16(pos + 10, true), size: dv.getUint32(pos + 20, true), unpacked: dv.getUint32(pos + 24, true), local: dv.getUint32(pos + 42, true) };
      pos += 46 + nl + el + cl;
    }
    var total = 0;
    async function readXml(name, optional) {
      var e = entries[name];
      if (!e) { if (optional) return null; throw bad(); }
      if (e.flags & 1 || e.local + 30 > u.length || dv.getUint32(e.local, true) !== 0x04034b50 || e.unpacked > 10 * 1024 * 1024) throw bad();
      var start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
      if (start + e.size > u.length) throw bad();
      var bytes = u.subarray(start, start + e.size), data;
      if (e.method === 0) data = bytes;
      else if (e.method === 8 && window.DecompressionStream) {
        var reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
        var chunks = [], length = 0;
        while (true) {
          var part = await reader.read();
          if (part.done) break;
          length += part.value.length;
          if (length + total > 20 * 1024 * 1024) { await reader.cancel(); throw bad(); }
          chunks.push(part.value);
        }
        data = new Uint8Array(length); var off = 0;
        chunks.forEach(function (chunk) { data.set(chunk, off); off += chunk.length; });
      } else throw bad();
      total += data.length;
      if (total > 20 * 1024 * 1024) throw bad();
      var xmlText = new TextDecoder().decode(data);
      if (/<!DOCTYPE/i.test(xmlText)) throw bad();
      var doc = new DOMParser().parseFromString(xmlText, "application/xml");
      if (doc.getElementsByTagName("parsererror").length) throw bad();
      return doc;
    }
    function tags(node, tag) { return node ? Array.prototype.slice.call(node.getElementsByTagNameNS("*", tag)) : []; }
    function resolvePath(target) {
      var parts = (target.charAt(0) === "/" ? target.slice(1) : "xl/" + target).split("/"), out = [];
      parts.forEach(function (s) { if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); });
      return out.join("/");
    }
    var workbook = await readXml("xl/workbook.xml"), rels = await readXml("xl/_rels/workbook.xml.rels");
    var sheet = tags(workbook, "sheet")[0];
    if (!sheet) throw bad();
    var rid = sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    var rel = tags(rels, "Relationship").filter(function (r) { return r.getAttribute("Id") === rid; })[0];
    if (!rel) throw bad();
    var ws = await readXml(resolvePath(rel.getAttribute("Target") || ""));
    var ss = await readXml("xl/sharedStrings.xml", true);
    function rich(node) {
      return tags(node, "t").filter(function (x) { return x.parentNode.localName !== "rPh"; }).map(function (x) { return x.textContent; }).join("");
    }
    var shared = tags(ss, "si").map(rich), result = [];
    tags(ws, "row").forEach(function (r, ri) {
      var cells = [], next = 0;
      tags(r, "c").forEach(function (c) {
        var ref = c.getAttribute("r") || "", letters = (ref.match(/^[A-Z]+/i) || [""])[0].toUpperCase(), col = 0;
        if (letters) {
          for (var k = 0; k < letters.length; k++) col = col * 26 + letters.charCodeAt(k) - 64;
          col--;
        } else col = next;
        if (col > 100) throw new Error(at("文件栏位太多。", "Too many columns."));
        next = col + 1;
        var type = c.getAttribute("t"), v = tags(c, "v")[0], value = v ? v.textContent : "";
        if (tags(c, "f").length || type === "e") throw new Error(at("请把 Excel 公式或错误单元格改为纯文字后再上传。", "Please replace Excel formulas or error cells with plain values before uploading."));
        if (type === "s") value = shared[Number(value)] || "";
        else if (type === "inlineStr") value = rich(c);
        while (cells.length <= col) cells.push("");
        cells[col] = value;
      });
      if (cells.some(function (v) { return String(v).trim() !== ""; })) result.push({ cells: cells, line: Number(r.getAttribute("r")) || ri + 1 });
    });
    return result;
  }
  function agentImportRows(table) {
    if (!table.length) throw new Error(at("文件是空的。", "The file is empty."));
    var aliases = {
      email: ["email", "e-mail", "电邮", "电子邮箱", "邮箱", "登录电邮"],
      full_name: ["fullname", "full_name", "name", "姓名", "全名", "名字"],
      phone: ["phone", "电话", "手机", "电话号码"],
      ren: ["ren", "rennumber", "renno", "ren/pea", "ren/pea/e", "ren号码", "ren编号", "注册号码", "注册编号"],
      note: ["note", "notes", "备注"],
      ignored: ["role", "status", "角色", "状态"]
    };
    var map = {}, seen = {};
    table[0].cells.forEach(function (h, i) {
      var raw = String(h).replace(/^\ufeff/, "").trim();
      var key = raw.replace(/[（(](?:optional|选填|可选)[）)]/ig, "").toLowerCase().replace(/[\s.]/g, "");
      if (!key) return;
      var found = Object.keys(aliases).filter(function (k) { return aliases[k].indexOf(key) >= 0; })[0];
      if (!found) throw new Error(at("无法识别栏位：", "Unknown column: ") + raw);
      if (found !== "ignored") {
        if (seen[found]) throw new Error(at("重复栏位：", "Duplicate column: ") + raw);
        seen[found] = true; map[found] = i;
      }
    });
    if (map.email == null) throw new Error(at("第一行必须包含 email（电邮）栏位，请参照模板。", "The first row must contain an email column. Please see the template."));
    var data = table.slice(1), emails = Object.create(null);
    if (!data.length) throw new Error(at("文件里没有成员资料。", "The file contains no agents."));
    if (data.length > 1000) throw new Error(at("每次最多上传 1000 位成员。", "Upload up to 1000 agents at a time."));
    return data.map(function (r) {
      try {
        if (r.cells.slice(table[0].cells.length).some(function (v) { return String(v).trim(); })) throw new Error(at("这一行的栏位比标题多。", "This row has more columns than the header."));
        var get = function (k) {
          var v = map[k] == null ? "" : String(r.cells[map[k]] == null ? "" : r.cells[map[k]]).trim();
          if (/^'[=+@-]/.test(v)) v = v.slice(1);
          return v;
        };
        var emailValue = get("email").toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) throw new Error(at("电邮格式不正确。", "Invalid email."));
        if (emails[emailValue]) throw new Error(at("文件内电邮重复：", "Duplicate email in file: ") + emailValue);
        emails[emailValue] = true;
        var item = { email: emailValue, full_name: get("full_name") || null, phone: get("phone") || null, note: get("note") || null };
        if (map.ren != null) item.ren = parseRen(get("ren"));
        return item;
      } catch (e) {
        throw new Error(at("第 " + r.line + " 行：", "Row " + r.line + ": ") + e.message);
      }
    });
  }

  var importPreview = null, importBusy = false, importVersion = 0, importMessage = null;
  function setImportMessage(zhText, enText) { importMessage = zhText == null ? null : [zhText, enText]; renderAgentImport(); }
  function renderAgentImport() {
    var root = $("agent-bulk"); if (!root) return;
    root.querySelectorAll("[data-az]").forEach(function (el) { el.textContent = az() ? el.dataset.az : el.dataset.ae; });
    var fp = $("a-ren-label");
    if (fp) fp.textContent = at("REN 注册号码", "REN registration number");
    $("a-filter").placeholder = at("搜索电邮 / 姓名 / REN", "Search email / name / REN");
    $("a-import-msg").textContent = importMessage ? at(importMessage[0], importMessage[1]) : "";
    $("a-import-preview").hidden = !importPreview;
    if (importPreview) {
      var existing = Object.create(null), add = 0, upd = 0, skip = 0;
      agents.forEach(function (a) { existing[a.email] = a; });
      importPreview.forEach(function (r) {
        var old = existing[r.email];
        if (!old) add++;
        else if (r.ren && r.ren !== (old.ren || old.pea)) upd++;
        else skip++;
      });
      $("a-import-summary").textContent = at(
        "新增 " + add + " 位，更新 REN " + upd + " 位，不变 " + skip + " 位。",
        add + " new, " + upd + " REN updates, " + skip + " unchanged.");
      $("a-import-rows").innerHTML = importPreview.slice(0, 20).map(function (r) {
        return '<div class="item" style="padding:8px 0;overflow-wrap:anywhere">' + esc(r.full_name || "-") + ' · ' + esc(r.email) +
          (r.ren ? '<div class="muted">REN / PEA / E: ' + esc(r.ren) + "</div>" : "") + "</div>";
      }).join("") + (importPreview.length > 20 ? '<p class="hint">' + esc(at("仅预览前 20 行，确认后会上传全部。", "Showing the first 20 rows. Confirming uploads all rows.")) + "</p>" : "");
    }
    ["a-import-file", "a-import-confirm", "a-import-cancel", "a-import-template", "a-export"].forEach(function (id) { $(id).disabled = importBusy; });
  }
  function agentRegLabel(a) {
    var v = agentRen(a);
    if (!v) return '<div class="muted">' + esc(at("REN：未填写", "REN: Not provided")) + "</div>";
    return '<div class="muted">' + esc((/^[0-9]/.test(v) ? "REN " : "") + v) + "</div>";
  }
  (function () {
    var root = document.createElement("div");
    root.id = "agent-bulk";
    function label(tag, zhText, enText, attrs) {
      var e1 = document.createElement("div");
      e1.textContent = zhText; var zh = e1.innerHTML; e1.textContent = enText;
      return "<" + tag + " " + (attrs || "") + ' data-az="' + esc(zhText) + '" data-ae="' + esc(enText) + '">' + (az() ? zh : esc(enText)) + "</" + tag + ">";
    }
    root.innerHTML = '<details class="card" id="a-bulk-details">' +
      label("summary", "批量上传成员", "Bulk upload agents", 'style="cursor:pointer;font-weight:650"') +
      '<div style="margin-top:12px">' +
      label("p", "支持 CSV 和 Excel（.xlsx，读取第一个工作表）。电邮必填，REN 可以不填，也可以没有这一栏。", "Supports CSV and Excel (.xlsx, first worksheet). Email is required; REN is optional and its column can be omitted.", 'class="hint"') +
      label("p", "新电邮会新增为普通成员。已有成员只会更新所填写的 REN；留空会保留原来的 REN。角色和状态不会通过上传改变。", "New emails are added as agents. Existing members only receive the REN provided; a blank REN keeps the current value. Uploads do not change roles or status.", 'class="hint"') +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0">' +
      label("button", "下载 CSV 模板", "Download CSV template", 'type="button" class="btn sm grey" id="a-import-template"') + "</div>" +
      label("label", "选择 CSV 或 Excel 文件", "Choose a CSV or Excel file", 'for="a-import-file"') +
      '<input type="file" id="a-import-file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="box-sizing:border-box;max-width:100%;margin-bottom:12px">' +
      '<div id="a-import-preview" hidden><p id="a-import-summary" aria-live="polite"></p><div id="a-import-rows"></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">' +
      label("button", "确认上传", "Confirm upload", 'type="button" class="btn" id="a-import-confirm"') +
      label("button", "取消", "Cancel", 'type="button" class="btn grey" id="a-import-cancel"') + "</div></div>" +
      '<p id="a-import-msg" class="msg" role="status" style="overflow-wrap:anywhere"></p></div></details>' +
      '<div style="margin:12px 0">' + label("button", "导出授权成员 CSV", "Export authorised agents CSV", 'type="button" class="btn sm grey" id="a-export"') + "</div>";
    $("f-agent").insertAdjacentElement("afterend", root);
    renderAgentImport();

    $("a-import-template").addEventListener("click", function () {
      if (!canManageAgents()) return;
      downloadAgents([["email", "full_name", "phone", "ren", "note"]], "TPG-authorised-agents-template.csv");
    });
    $("a-export").addEventListener("click", async function () {
      if (!canManageAgents() || importBusy) return;
      var r;
      try { r = await sb.from("allowlist").select("email,full_name,phone,ren,pea,note,role,status").order("created_at"); }
      catch (e) { return msg("agent-msg", errText(e)); }
      if (r.error) return msg("agent-msg", errText(r.error));
      var rows = [["email", "full_name", "phone", "ren", "note", "role", "status"]];
      (r.data || []).forEach(function (a) { rows.push([a.email, a.full_name, a.phone, agentRen(a), a.note, a.role, a.status]); });
      downloadAgents(rows, "TPG-authorised-agents.csv");
    });
    $("a-import-file").addEventListener("change", async function () {
      var version = ++importVersion, file = this.files && this.files[0];
      importPreview = null; setImportMessage(null);
      if (!file || !canManageAgents() || importBusy) return;
      try {
        if (file.size > 5 * 1024 * 1024) throw new Error(at("文件不能超过 5 MB。", "The file must not exceed 5 MB."));
        var buffer = await file.arrayBuffer(), table;
        if (/\.xlsx$/i.test(file.name)) {
          try { table = await parseAgentXlsx(buffer); }
          catch (e) {
            if (e instanceof RangeError || e instanceof TypeError) throw new Error(at("无法读取 Excel 文件，请使用 .xlsx 或 CSV 文件。", "Cannot read this Excel file. Please use an .xlsx or CSV file."));
            throw e;
          }
        } else if (/\.csv$/i.test(file.name)) {
          var bytes = new Uint8Array(buffer), text;
          try {
            if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder("utf-16le").decode(bytes);
            else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = new TextDecoder("utf-16be").decode(bytes);
            else text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
          } catch (e) { throw new Error(at("请将 CSV 另存为 UTF-8 编码后再上传。", "Please save the CSV as UTF-8 and upload it again.")); }
          table = parseAgentCsv(text);
        } else throw new Error(at("请选择 .csv 或 .xlsx 文件。", "Please choose a .csv or .xlsx file."));
        var parsed = agentImportRows(table);
        var latest = await sb.from("allowlist").select("email,full_name,phone,ren,pea,note,role,status,created_at").order("created_at");
        if (latest.error) throw latest.error;
        if (version !== importVersion) return;
        agents = latest.data || []; renderAgents();
        importPreview = parsed; renderAgentImport();
      } catch (e) {
        if (version === importVersion) { importPreview = null; var error = errText(e); setImportMessage(error, error); }
      }
    });
    $("a-import-cancel").addEventListener("click", function () {
      if (importBusy) return;
      importVersion++; importPreview = null; $("a-import-file").value = ""; setImportMessage(null);
    });
    $("a-import-confirm").addEventListener("click", async function () {
      if (!canManageAgents() || !importPreview || importBusy) return;
      importBusy = true; setImportMessage("正在上传…", "Uploading…");
      try {
        var r = await sb.rpc("admin_import_agents", { p_rows: importPreview });
        if (r.error) throw r.error;
        var d = r.data;
        importPreview = null; $("a-import-file").value = "";
        setImportMessage(
          "上传完成：新增 " + d.added + " 位，更新 REN " + d.updated + " 位，不变 " + d.skipped + " 位。",
          "Upload complete: " + d.added + " added, " + d.updated + " REN updates, " + d.skipped + " unchanged.");
        loadAgents();
        TPG.checkAccess().catch(function () {});
      } catch (e) {
        var error = errText(e);
        setImportMessage("上传失败：" + error, "Upload failed: " + error);
      } finally { importBusy = false; renderAgentImport(); }
    });
    document.addEventListener("tpg-langchange", renderAgentImport);
  })();

  // ---------- header inbox (match alerts + company announcements) ----------
  var inboxOpen = false, inboxTimer = null, inboxItems = [];
  function kindLab(k) { return t({ match_digest: "kindMatch", broadcast: "kindNotice", expiry_reminder: "kindReminder", system: "kindSystem" }[k] || "") || k || ""; }
  function setBadge(n) {
    var b = $("inbox-badge");
    if (!b) return;
    if (n > 0) { b.hidden = false; b.textContent = n > 99 ? "99+" : String(n); }
    else { b.hidden = true; b.textContent = ""; }
    $("inbox-btn").setAttribute("aria-label", n > 0 ? t("inboxAriaUnread", { n: n }) : t("inbox"));
  }
  function whenTxt(iso) {
    try { var loc = (window.TPGSettings && TPGSettings.lang && TPGSettings.lang() === "zh") ? "zh-CN" : "en-GB"; return new Date(iso).toLocaleString(loc, { timeZone: "Asia/Kuala_Lumpur", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }); }
    catch (e) { return iso; }
  }
  // ---------- inbox: one block per requirement (public.my_notification_groups) ----------
  // Markup is class-only (no inline styles): .req-groups > .req-group > .req-head/.req-name/.req-previews/.req-open.
  // Every bilingual label is <span class="bi"><span class="zh">..</span><span class="en">..</span></span> so a later 中/EN switch can hide one.
  var groupsByNotif = {};
  function tc(s){return String(s==null?"":s).replace(/(^|[\s\-\/(\[,&+])([a-z])/g,function(m,a,b){return a+b.toUpperCase()})}
  function letterOf(seq) { seq = Number(seq) || 0; return seq >= 0 && seq < 26 ? String.fromCharCode(65 + seq) : String(seq + 1); }
  function moneyShort(v) {
    v = Number(v); if (!isFinite(v) || v <= 0) return "";
    var f = function (x) { return x.toLocaleString("en-US", { maximumFractionDigits: 1 }); };
    if (v >= 1e6) return "RM" + f(Math.round(v / 1e4) / 100) + "mil";
    if (v >= 1e4) return "RM" + f(Math.round(v / 100) / 10) + "k";
    return "RM" + f(v);
  }
  function reqAutoName(g) {
    var areas = (g.areas || []).slice(0, 3).join(", ") + ((g.areas || []).length > 3 ? " +" + (g.areas.length - 3) : "");
    return [(g.kind || "") + " " + (g.property_types || []).map(typLab).join(" / "), areas].map(function (s) { return s.trim(); }).filter(Boolean).join(" · ");
  }
  function previewHtml(l, kind, inSub) {
    var price = kind === "WTR" ? (l.price_rent ? t("rentLbl") + " " + moneyShort(l.price_rent) + "/mo" : "") : (l.price_sale ? t("saleLbl") + " " + moneyShort(l.price_sale) : "");
    if (!price && l.takeover_fee) price = t("takeoverFee") + " " + moneyShort(l.takeover_fee) + (l.shop_rent ? " · Shop Rent " + moneyShort(l.shop_rent) + "/mo" : "");   // TA-9: business takeover fee instead of a blank price
    if (!price && (l.deal === "both" || (kind === "WTR" ? l.price_sale : l.price_rent))) price = kind === "WTR" ? t("rentSeeOrig") : t("saleSeeOrig");   // CT 8/12: never show the other side's price
    if (!price) price = l.price_sale ? t("saleLbl") + " " + moneyShort(l.price_sale) : (l.price_rent ? t("rentLbl") + " " + moneyShort(l.price_rent) + "/mo" : "");
    var what = inSub ? [l.built_up ? t("buLbl") + " " + Number(l.built_up).toLocaleString("en-US") + " sf" : (l.land ? t("landAreaLbl") + " " + Number(l.land).toLocaleString("en-US") + " sf" : (l.bedrooms != null ? (l.bedrooms === 0 ? t("studio") : t("bedN", { n: l.bedrooms })) : "")), tc(l.location || "")].filter(Boolean).join(" · ") || l.src_id || ""
      : [l.type, tc(l.area)].filter(Boolean).join(" · ");
    return "<li><span class='pv-what'>" + esc(what) + "</span>" + (price ? " <span class='pv-price'>" + esc(price) + "</span>" : "") + (l.deleted ? " <span class='tag off'>" + esc(t("removed")) + "</span>" : "") + "</li>";
  }
  // Inside each requirement: one row per "type · area" (public.my_notification_groups -> groups[].subgroups, tpg_021)
  // with its count, up to 2 previews and its own button (#matches?n=..&r=<req>&g=<type>|<area>).
  // The 需求 A/B label only shows when the alert covers 2+ requirements; otherwise the requirement name is a subtitle.
  var SUB_MAX = 4;
  function subRowHtml(nid, g, sg) {
    var key = (sg.type || "") + "|" + (sg.area || ""), c = Number(sg.count) || 0;
    return "<div class='req-sub'><div class='req-sub-head'><span class='req-sub-name'>" + esc([tc(typLab(sg.type)), tc(sg.area)].filter(Boolean).join(" · ") || t("other")) + "</span>" +
      "<span class='req-count'>" + esc(t("nNew", { n: c })) + "</span></div>" +
      "<ul class='req-previews'>" + (sg.previews || []).slice(0, 2).map(function (l) { return previewHtml(l, g.kind, true); }).join("") + "</ul>" +
      "<button type='button' class='btn req-open' data-notif='" + esc(nid) + "' data-req='" + esc(g.requirement_id) + "' data-g='" + esc(key) + "'>" + esc(t("viewTheseN", { n: c })) + " ›</button></div>";
  }
  function groupsHtml(nid, groups) {
    var total = groups.reduce(function (s, g) { return s + (Number(g.count) || 0); }, 0), multi = groups.length > 1;
    return "<div class='req-groups'>" + groups.map(function (g) {
      var L = letterOf(g.seq), title = String(g.title || "").trim(), auto = reqAutoName(g), subs = g.subgroups || [];
      var head = multi
        ? "<div class='req-head'><span class='req-lab'>" + esc(t("reqLetter", { L: L })) + "</span><span class='req-count'>" + esc(t("nNewListings", { n: g.count })) + "</span></div>"
        : "<div class='req-head'><span class='req-lab'>" + esc(t("yourReq")) + "</span><span class='req-count'>" + esc(t("nNewListings", { n: g.count })) + "</span></div>";
      var name = title ? "<div class='req-title'>" + esc(title) + "</div><div class='req-name req-auto'>" + esc(auto) + "</div>" : "<div class='req-name'>" + esc(auto) + "</div>";
      if (!subs.length) // older server without tpg_021: one button per requirement
        return "<div class='req-group' data-req-group='" + esc(g.requirement_id) + "'>" + head + name +
          "<ul class='req-previews'>" + (g.previews || []).map(function (l) { return previewHtml(l, g.kind); }).join("") + "</ul>" +
          "<button type='button' class='btn req-open' data-notif='" + esc(nid) + "' data-req='" + esc(g.requirement_id) + "'>" + esc(t("viewThese")) + " ›</button></div>";
      var more = subs.length > SUB_MAX ? "<button type='button' class='link req-more' data-notif='" + esc(nid) + "' data-req='" + esc(g.requirement_id) + "'>" +
        esc(t("allForReq", { n: g.count, more: subs.length - SUB_MAX })) + " ›</button>" : "";
      return "<div class='req-group' data-req-group='" + esc(g.requirement_id) + "'>" + head + name +
        "<div class='req-subs'>" + subs.slice(0, SUB_MAX).map(function (sg) { return subRowHtml(nid, g, sg); }).join("") + "</div>" + more + "</div>";
    }).join("") + "</div>" +
      (multi ? "<button type='button' class='link req-all' data-notif='" + esc(nid) + "'>" + esc(t("viewAllN", { n: total })) + " ›" + "</button>" : "");
  }
  function loadGroups(items) {
    var ids = (items || []).filter(function (n) { return n.kind === "match_digest" && /^n:\d+$/.test(n.id || ""); })
      .map(function (n) { return Number(n.id.slice(2)); }).slice(0, 50);
    if (!ids.length) return Promise.resolve();
    return sb.rpc("my_notification_groups", { p_ids: ids }).then(function (r) {
      if (r.error || !Array.isArray(r.data)) return; // older DB / error: the notice keeps its single "View listings" button
      r.data.forEach(function (e) { groupsByNotif[String(e.notification_id)] = e.groups || []; });
    }, function () {});
  }
  // Body of a notice: requirement blocks when we have groups, else the old body + single button.
  function noticeBody(n, btnHtml) {
    var isN = n.kind === "match_digest" && /^n:\d+$/.test(n.id || ""), g = isN ? groupsByNotif[n.id.slice(2)] : null;
    if (g && g.length) return groupsHtml(n.id.slice(2), g);
    var formatted = TPG.annFormat && TPG.annFormat.isAnnouncement(n);
    return (n.body ? "<div class='ann-body'>" + (formatted ? TPG.annFormat.html(n.body) : esc(n.body)) + "</div>" : "") +
      (isN ? "<button type='button' class='btn inbox-open' data-notif='" + n.id.slice(2) + "'>" + btnHtml + "</button>" : "");
  }

  function renderInbox() {
    var el = $("inbox");
    if (!inboxItems.length) { el.innerHTML = "<p class='empty-note'>" + esc(t("inboxEmpty")) + "</p>"; return; }
    el.innerHTML = inboxItems.map(function (n) {
      var kind = kindLab(n.kind);
      return "<div class='item" + (n.read_at ? "" : " unread") + "'><div class='t'>" +
        (kind ? "<span class='tag kind'>" + esc(kind) + "</span>" : "") +
        noticeTitle(n) + "</div>" +
        noticeBody(n, esc(t("viewListingsAgents"))) +
        "<small class='muted'>" + esc(whenTxt(n.created_at)) + "</small></div>";
    }).join("");
    [].forEach.call(el.querySelectorAll(".item"), function (item) {
      var body = item.querySelector(".ann-body");
      if (!body) return;
      var lh = parseFloat(window.getComputedStyle(body).lineHeight) || 21;
      if (body.scrollHeight <= lh * 12 + 4) return;
      body.classList.add("is-clamp");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "link inbox-more";
      btn.setAttribute("data-expand", "");
      btn.textContent = t("showMore");
      body.insertAdjacentElement("afterend", btn);
    });
  }
  function refreshInboxBadge() {
    return sb.rpc("my_inbox_unread").then(function (r) {
      if (r.error) return;
      var n = r.data;
      if (Array.isArray(n)) n = n[0] && (n[0].my_inbox_unread != null ? n[0].my_inbox_unread : n[0]);
      setBadge(n == null || n === "" ? 0 : +n);
    });
  }
  function loadInboxPanel() {
    return sb.rpc("my_inbox", { p_limit: 50 }).then(function (r) {
      if (r.error) { $("inbox").innerHTML = "<p class='msg'>" + esc(errText(r.error)) + "</p>"; return; }
      inboxItems = r.data || [];
      return loadGroups(inboxItems).then(function () { return afterInboxLoad(); });
    });
    function afterInboxLoad() {
      renderInbox();
      var unread = inboxItems.filter(function (n) { return !n.read_at; }).length;
      if (!unread) { setBadge(0); return; }
      return sb.rpc("mark_inbox_read").then(function (m) {
        if (m.error) return;
        inboxItems.forEach(function (n) { if (!n.read_at) n.read_at = new Date().toISOString(); });
        renderInbox();
        setBadge(0);
      });
    }
  }
  function placeInboxPanel() {
    var panel = $("inbox-panel"), btn = $("inbox-btn");
    if (window.innerWidth < 760) { panel.style.top = ""; panel.style.right = ""; return; }
    var r = btn.getBoundingClientRect();
    panel.style.top = Math.round(r.bottom + 6) + "px";
    panel.style.right = Math.round(Math.max(8, window.innerWidth - r.right)) + "px";
  }
  function closeInbox() {
    if (!inboxOpen) return;
    inboxOpen = false;
    $("inbox-panel").hidden = true;
    $("inbox-backdrop").hidden = true;
    $("inbox-btn").setAttribute("aria-expanded", "false");
  }
  function openInbox() {
    inboxOpen = true;
    $("inbox-backdrop").hidden = false;
    $("inbox-panel").hidden = false;
    $("inbox-btn").setAttribute("aria-expanded", "true");
    placeInboxPanel();
    loadInboxPanel();
    $("inbox-close").focus();
  }
  $("inbox").addEventListener("click", function (e) {
    var go = e.target.closest("[data-notif]");
    if (go) { closeInbox(); openTab("matches", null, null, go.getAttribute("data-notif"), null, go.getAttribute("data-req"), go.getAttribute("data-g")); return; }
    var item = e.target.closest(".item"); if (!item) return;
    var body = item.querySelector(".ann-body");
    var btn = item.querySelector("[data-expand]");
    if (!body || !btn) return;
    if (!(e.target === btn || e.target === body || body.contains(e.target))) return;
    var open = body.classList.contains("is-clamp");
    body.classList.toggle("is-clamp", !open);
    btn.textContent = open ? t("showLess") : t("showMore");
  });
  $("inbox-btn").addEventListener("click", function (e) { e.stopPropagation(); if (inboxOpen) closeInbox(); else openInbox(); });
  $("inbox-close").addEventListener("click", closeInbox);
  $("inbox-backdrop").addEventListener("click", closeInbox);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (loginPopupOpen) { dismissLoginPopup(); return; }
    closeInbox();
  });
  window.addEventListener("resize", function () { if (inboxOpen) placeInboxPanel(); });
  TPG.refreshInboxBadge = refreshInboxBadge;
  inboxTimer = setInterval(function () { if (!$("app").hidden) refreshInboxBadge(); }, 60000);

  // ---------- login unread popup (match alerts + announcements) ----------
  var loginPopupOpen = false, popupUser = "", popupShownIds = [];
  var POPUP_KEY = "tpg-login-popup-shown";
  /* kind labels come from kindLab() */
  function unreadSetKey(user, ids) { return (user || "") + "::" + ids.slice().sort().join(","); }
  function alreadyShownPopup(user, ids) {
    try { return sessionStorage.getItem(POPUP_KEY) === unreadSetKey(user, ids); }
    catch (e) { return false; }
  }
  function rememberShownPopup(user, ids) {
    try { sessionStorage.setItem(POPUP_KEY, unreadSetKey(user, ids)); }
    catch (e) {}
  }
  function deepLinkNotifIds() {
    var route = (location.hash || "").slice(1).split("?");
    if (route[0] !== "matches") return [];
    var n = new URLSearchParams(route[1] || "").get("n") || "";
    return /^\d+(,\d+)*$/.test(n) ? n.split(",") : [];
  }
  function shouldSkipPopupForDeepLink(unread) {
    var ns = deepLinkNotifIds();
    if (!ns.length) return false;
    return unread.every(function (item) {
      return item.kind === "match_digest" && /^n:\d+$/.test(item.id || "") && ns.indexOf(item.id.slice(2)) >= 0;
    });
  }
  function markPopupItems(ids) {
    if (!ids || !ids.length) return Promise.resolve();
    return sb.rpc("mark_inbox_items_read", { p_ids: ids }).then(function (r) {
      if (r.error) return;
      refreshInboxBadge();
    });
  }
  function renderLoginPopup(items) {
    var el = $("login-popup-list");
    var n = items.length;
    $("login-popup-count").textContent = t("inboxUnreadN", { n: n });
    el.innerHTML = items.map(function (item) {
      var kind = kindLab(item.kind);
      return "<div class='item unread' data-inbox-id='" + esc(item.id || "") + "'><div class='t'>" +
        (kind ? "<span class='tag kind'>" + esc(kind) + "</span>" : "") +
        noticeTitle(item) + "</div>" +
        noticeBody(item, esc(t("viewListingsAgents"))) +
        "<small class='muted'>" + esc(whenTxt(item.created_at)) + "</small></div>";
    }).join("");
    [].forEach.call(el.querySelectorAll(".item"), function (item) {
      var body = item.querySelector(".ann-body");
      if (!body) return;
      var lh = parseFloat(window.getComputedStyle(body).lineHeight) || 21;
      if (body.scrollHeight <= lh * 12 + 4) return;
      body.classList.add("is-clamp");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "link inbox-more";
      btn.setAttribute("data-expand", "");
      btn.textContent = t("showMore");
      body.insertAdjacentElement("afterend", btn);
    });
  }
  function closeLoginPopup() {
    if (!loginPopupOpen) return;
    loginPopupOpen = false;
    $("login-popup").hidden = true;
    $("login-popup-backdrop").hidden = true;
  }
  function openLoginPopup(items) {
    popupShownIds = items.map(function (item) { return item.id; });
    loginPopupOpen = true;
    renderLoginPopup(items);
    $("login-popup-backdrop").hidden = false;
    $("login-popup").hidden = false;
    $("login-popup-gotit").focus();
  }
  function dismissLoginPopup() {
    rememberShownPopup(popupUser, popupShownIds);
    closeLoginPopup();
  }
  function acknowledgeLoginPopup() {
    var ids = popupShownIds.slice();
    rememberShownPopup(popupUser, ids);
    closeLoginPopup();
    markPopupItems(ids);
  }
  function maybeShowUnreadPopup(user) {
    popupUser = user || "";
    return sb.rpc("my_inbox", { p_limit: 50 }).then(function (r) {
      if (r.error) return;
      var unread = (r.data || []).filter(function (item) { return !item.read_at; });
      if (!unread.length) return;
      var ids = unread.map(function (item) { return item.id; });
      if (alreadyShownPopup(popupUser, ids)) return;
      if (shouldSkipPopupForDeepLink(unread)) { rememberShownPopup(popupUser, ids); return; }
      return loadGroups(unread).then(function () { openLoginPopup(unread); });
    });
  }
  $("login-popup-gotit").addEventListener("click", acknowledgeLoginPopup);
  $("login-popup-close").addEventListener("click", dismissLoginPopup);
  $("login-popup-backdrop").addEventListener("click", dismissLoginPopup);
  $("login-popup-list").addEventListener("click", function (e) {
    var go = e.target.closest("[data-notif]");
    if (go) {
      var nid = go.getAttribute("data-notif");
      var itemId = "n:" + nid;
      rememberShownPopup(popupUser, popupShownIds);
      closeLoginPopup();
      markPopupItems([itemId]);
      openTab("matches", null, null, nid, null, go.getAttribute("data-req"), go.getAttribute("data-g"));
      return;
    }
    var item = e.target.closest(".item"); if (!item) return;
    var body = item.querySelector(".ann-body");
    var btn = item.querySelector("[data-expand]");
    if (!body || !btn) return;
    if (!(e.target === btn || e.target === body || body.contains(e.target))) return;
    var open = body.classList.contains("is-clamp");
    body.classList.toggle("is-clamp", !open);
    btn.textContent = open ? t("showLess") : t("showMore");
  });

  var popupShownItems = [];
  var _openLoginPopup = openLoginPopup;
  openLoginPopup = function (items) { popupShownItems = items || []; _openLoginPopup(items); };
  document.addEventListener("tpg-langchange", function () {
    var who = $("who"), acc = TPG.access;
    if (who && acc) who.textContent = (acc.full_name || acc.email) + " · " + roleLab(acc.role);
    if ($("a-save")) $("a-save").textContent = editingAgent ? t("save") : t("add");
    if (agents && agents.length) renderAgents();
    if (inboxItems && inboxItems.length && $("inbox") && $("inbox-panel") && !$("inbox-panel").hidden) renderInbox();
    if (loginPopupOpen && popupShownItems.length) renderLoginPopup(popupShownItems);
    if ($("inbox-btn")) {
      var raw = $("inbox-badge") && !$("inbox-badge").hidden ? $("inbox-badge").textContent : "0";
      var n = raw === "99+" ? 99 : parseInt(raw, 10);
      setBadge(isFinite(n) ? n : 0);
    }
  });

  // ---------- boot ----------
  sb.auth.onAuthStateChange(function (ev, session) { if (ev === "SIGNED_IN" && session) setTimeout(enter, 0); });
  sb.auth.getSession().then(function (r) { if (r.data.session) enter(); else show("login"); });
})();
