// TPG Pillar's AI portal core: auth, access check, cached incremental listing sync.
(function () {
  var C = window.TPG_CONFIG;
  var sb = window.supabase.createClient(C.url, C.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" }
  });
  var TPG = window.TPG = { sb: sb, access: null, data: {} };

  // ---------- tiny IndexedDB cache (per device; wiped on logout / inactive) ----------
  var DBN = "tpg-match-cache";
  function idb() { return new Promise(function (res, rej) { var r = indexedDB.open(DBN, 1);
    r.onupgradeneeded = function () { r.result.createObjectStore("kv"); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function kvGet(k) { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(undefined); }; }); }).catch(function () { return undefined; }); }
  function kvSet(k, v) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = res; }); }).catch(function () {}); }
  TPG.clearCache = function () { TPG.data = {}; return new Promise(function (res) { var r = indexedDB.deleteDatabase(DBN); r.onsuccess = r.onerror = r.onblocked = function () { res(); }; }); };

  TPG.checkAccess = function () {
    return sb.rpc("my_access").then(function (r) {
      if (r.error) throw r.error;
      var access = (r.data && r.data[0]) || null;
      if (!access || access.status !== "active") { TPG.access = access; return access; }
      // Official REN is maintained by admins; never infer it from a user signature.
      return sb.from("allowlist").select("phone,ren,pea").eq("email", access.email).maybeSingle().then(function (row) {
        access.ren = !row.error && row.data ? (row.data.ren || row.data.pea || "") : "";
        if (!row.error && row.data && row.data.phone) access.phone = row.data.phone;
        TPG.access = access;
        return access;
      }).catch(function () { access.ren = ""; TPG.access = access; return access; });
    });
  };

  // The directory is fetched after login and kept in memory only.
  var teamDirectory, teamRequest;
  function contactPhone(value) {
    var phone = String(value || "").replace(/\D/g, "");
    if (/^01\d{8,9}$/.test(phone)) phone = "6" + phone;
    return /^601\d{8,9}$/.test(phone) ? phone : "";
  }
  function contactName(value) {
    return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  }
  TPG.loadTeamContacts = function () {
    if (teamRequest) return teamRequest;
    teamRequest = sb.rpc("listing_team_directory").then(function (reply) {
      if (reply.error) throw reply.error;
      var phones = new Set(), names = new Map();
      (reply.data || []).forEach(function (row) {
        var phone = contactPhone(row.phone), name = contactName(row.name);
        if (phone) phones.add(phone);
        if (name && phone) names.set(name, names.has(name) && names.get(name) !== phone ? null : phone);
      });
      teamDirectory = { phones: phones, names: names };
    }).catch(function () { teamRequest = null; });
    return teamRequest;
  };
  TPG.listingContacts = function (contacts, resolve) {
    var team = [], others = [];
    contacts.forEach(function (entry) {
      var agent = resolve ? resolve(entry) : entry;
      if (!agent) return;
      var name = agent[0] || "", phone = String(agent[1] || "").trim();
      var memberPhone = teamDirectory && (phone ? (teamDirectory.phones.has(contactPhone(phone)) && contactPhone(phone)) : teamDirectory.names.get(contactName(name)));
      var contact = { entry: entry, name: name, phone: memberPhone || phone, member: !!memberPhone };
      (contact.member ? team : others).push(contact);
    });
    // CT 15 Dec 2026: team members first, then within each group by the agent's latest post (entry[1]), newest first.
    // Industry entry[1] = YYMMDD of the agent's latest post; residential entry[1] = day number. Entries without a date keep their order.
    var latest = function (c) { var e = c.entry, d = Array.isArray(e) ? e[1] : (e && typeof e === "object" ? e[1] : null); return d == null || d === "" ? null : d; };
    var byLatest = function (a, b) { var x = latest(a), y = latest(b); if (x == null || y == null) return 0; return x < y ? 1 : x > y ? -1 : 0; };
    team = team.map(function (c, i) { return [c, i]; }).sort(function (a, b) { return byLatest(a[0], b[0]) || a[1] - b[1]; }).map(function (p) { return p[0]; });
    others = others.map(function (c, i) { return [c, i]; }).sort(function (a, b) { return byLatest(a[0], b[0]) || a[1] - b[1]; }).map(function (p) { return p[0]; });
    return team.concat(others);
  };

  // ---------- incremental sync ----------
  function syncCategory(cat, progress) {
    var key = "cat:" + cat;
    return Promise.all([kvGet(key), sb.from("listing_catalogs").select("lookups,version,updated_at").eq("category", cat).single()])
      .then(function (a) {
        var cache = a[0], cr = a[1];
        if (cr.error) throw cr.error;
        if (!cache || !cache.rows) cache = { rows: {}, since: null, afterId: 0 };
        var full = !cache.since;
        function page(since, afterId, n) {
          return sb.rpc("listing_sync", { p_category: cat, p_since: since, p_after_id: afterId, p_limit: 1000 }).then(function (r) {
            if (r.error) throw r.error;
            var rows = r.data || [];
            rows.forEach(function (x) {
              if (x.deleted) delete cache.rows[x.id];
              else cache.rows[x.id] = { id: x.id, rec: x.rec, original_text: x.original_text };
              if (!cache.maxTs || x.updated_at > cache.maxTs || (x.updated_at === cache.maxTs && x.id > cache.maxId)) { cache.maxTs = x.updated_at; cache.maxId = x.id; }
            });
            n += rows.length; progress && progress(cat, n);
            if (rows.length === 1000) {
              var last = rows[rows.length - 1];
              return full ? page(null, last.id, n) : page(last.updated_at, last.id, n);
            }
          });
        }
        return page(cache.since, cache.afterId, 0).then(function () {
          if (cache.maxTs) { cache.since = cache.maxTs; cache.afterId = cache.maxId; }
          return kvSet(key, cache).then(function () { return { lookups: cr.data.lookups, version: cr.data.version, rows: cache.rows }; });
        });
      });
  }

  // returns compiled data in the exact shape the original search pages use
  TPG.getData = function (cat, progress) {
    if (TPG.data[cat]) return TPG.data[cat];
    var p = syncCategory(cat, progress).then(function (d) {
      var rows = Object.keys(d.rows).map(function (k) { return d.rows[k]; }).sort(function (a, b) { return a.id - b.id; });
      var result = cat === "industry" ? { FDATA: TPGCompile.compileIndustry(d.lookups, rows) } : TPGCompile.compileResidential(d.lookups, rows);
      result.listingIds = rows.map(function (row) { return String(row.id); });
      return result;
    });
    p.catch(function () { delete TPG.data[cat]; });
    return (TPG.data[cat] = p);
  };

  TPG.agentTexts = {};
  TPG.getAgentTexts = function (id) {
    id = String(id || "");
    if (!id) return Promise.resolve([]);
    if (TPG.agentTexts[id]) return TPG.agentTexts[id];
    var p = sb.rpc("listing_agent_texts_get", { p_id: Number(id) }).then(function (r) {
      if (r.error) throw r.error;
      var d = r.data;
      return Array.isArray(d) ? d : [];
    });
    TPG.agentTexts[id] = p;
    p.catch(function () { delete TPG.agentTexts[id]; });
    return p;
  };

  TPG.signOut = function () { return TPG.clearCache().then(function () { return sb.auth.signOut(); }).then(function () { location.reload(); }); };
})();
