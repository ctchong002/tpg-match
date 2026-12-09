// /demand-preview/ ONLY: fake Supabase client with SAMPLE demands (made-up agents, no real data, no login, nothing saved).
// find_team_demand_fine is answered here with the same rules as the SQL function app.find_team_demand_fine (tpg_027).
(function () {
  var today = new Date(Date.now() + 8 * 36e5); today = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  function daysAgo(n) { return new Date(today - n * 864e5).toISOString().slice(0, 10); }
  function D(o) { return Object.assign({ fine_types: [], storeys: [], lmc: false, zonings: [], price_min: null, price_max: null, built_up_min: null, built_up_max: null,
    land_min: null, land_max: null, power_min: null, bedrooms_min: null, tenure: null, source: "portal", meeting_date: null, note: null, agent_phone: "60123456789" }, o); }
  var DEMANDS = [
    D({ agent_name: "Sample Agent A 示例", kind: "WTB", category: "residential", property_types: ["Landed"], fine_types: ["terrace", "semi-d"], storeys: [2], areas: ["Johor Jaya", "Taman Molek"], price_min: 500000, price_max: 650000, source: "meeting", meeting_date: daysAgo(0), note: "EXAMPLE – cash buyer, wants renovated" }),
    D({ agent_name: "Sample Agent B 示例", kind: "WTB", category: "residential", property_types: ["Landed"], fine_types: ["terrace"], areas: ["Taman Molek"], price_max: 700000, source: "meeting", meeting_date: daysAgo(7), note: "EXAMPLE – first-time buyer, LPPSA" }),
    D({ agent_name: "Sample Agent C 示例", kind: "WTB", category: "residential", property_types: ["Landed"], areas: ["Taman Molek", "Mount Austin"], price_max: 900000, refreshed_at: new Date(today - 3 * 864e5).toISOString() }),
    D({ agent_name: "Sample Agent D 示例", kind: "WTB", category: "residential", property_types: ["Landed"], fine_types: ["cluster"], storeys: [2], areas: ["Taman Molek"], price_max: 800000, source: "meeting", meeting_date: daysAgo(14) }),
    D({ agent_name: "Sample Agent E 示例", kind: "WTB", category: "residential", property_types: ["Highrise"], fine_types: ["apartment"], lmc: true, areas: ["Bukit Indah"], price_max: 300000, source: "meeting", meeting_date: daysAgo(2), note: "EXAMPLE – own stay" }),
    D({ agent_name: "Sample Agent F 示例", kind: "WTR", category: "industry", property_types: ["Industry"], fine_types: ["semi-d"], zonings: ["L"], areas: ["Senai"], price_max: 15000, built_up_min: 8000, built_up_max: 15000, power_min: 200, source: "meeting", meeting_date: daysAgo(0), note: "EXAMPLE – food packaging, move in Feb" }),
    D({ agent_name: "Sample Agent G 示例", kind: "WTR", category: "industry", property_types: ["Industry"], areas: ["Senai"], price_max: 20000, refreshed_at: new Date(today - 5 * 864e5).toISOString() }),
    D({ agent_name: "Sample Agent H 示例", kind: "WTB", category: "industry", property_types: ["Commercial", "Business Takeover"], fine_types: ["shoplot"], areas: ["Mount Austin"], price_max: 1500000, source: "meeting", meeting_date: daysAgo(5) }),
    D({ agent_name: "Sample Agent I 示例", kind: "WTB", category: "industry", property_types: ["Land"], areas: ["Senai"], price_max: 5000000, land_min: 43560, source: "meeting", meeting_date: daysAgo(1) }),
    D({ agent_name: "Sample Agent J 示例 (expired)", kind: "WTB", category: "residential", property_types: ["Landed"], areas: ["Taman Molek"], source: "meeting", meeting_date: daysAgo(35) })
  ];
  var AREAS = { residential: ["Bukit Indah", "Johor Jaya", "Mount Austin", "Taman Molek"], industry: ["Mount Austin", "Senai", "Senai Airport City"] };
  function low(s) { return String(s || "").trim().replace(/\s+/g, " ").toLowerCase(); }
  function find(a) {   // mirror of app.find_team_demand_fine
    var fine = a.p_fine ? low(a.p_fine) : null, com = a.p_top === "commercial" && fine ? (fine === "takeover" ? "Business Takeover" : "Commercial") : null;
    return DEMANDS.filter(function (r) {
      if (r.source === "meeting") { var age = Math.round((today - Date.parse(r.meeting_date)) / 864e5); if (age > 30) return false; r.days_ago = age; }
      if (r.kind !== a.p_kind || !(a.p_price > 0)) return false;
      var ty = r.property_types;
      var topOk = a.p_top === "residential" ? r.category === "residential" && (!a.p_group || ty.indexOf(a.p_group) >= 0)
        : a.p_top === "industry" ? r.category === "industry" && ty.indexOf("Industry") >= 0
        : a.p_top === "commercial" ? r.category === "industry" && (com ? ty.indexOf(com) >= 0 : ty.indexOf("Commercial") >= 0 || ty.indexOf("Business Takeover") >= 0)
        : a.p_top === "land" ? r.category === "industry" && ty.indexOf("Land") >= 0 : false;
      if (!topOk) return false;
      if (r.fine_types.length && r.fine_types.indexOf(fine) < 0) return false;
      if (r.storeys.length && r.storeys.indexOf(a.p_storey) < 0) return false;
      if (r.lmc && !a.p_lmc) return false;
      if (r.zonings.length && r.zonings.indexOf(a.p_zoning) < 0) return false;
      if (!r.areas.some(function (x) { return low(x) === low(a.p_area); })) return false;
      if (r.price_min != null && r.price_min > a.p_price) return false;
      if (r.price_max != null && r.price_max < a.p_price) return false;
      return true;
    }).map(function (r) {
      return Object.assign({}, r, { picked: (r.fine_types.length > 0) + (r.storeys.length > 0) + (r.lmc ? 1 : 0) + (r.zonings.length > 0) });
    }).sort(function (x, y) { return (y.picked - x.picked) || ((y.source === "meeting") - (x.source === "meeting")) || ((x.days_ago || 0) - (y.days_ago || 0)); });
  }
  function Q() {}
  ["select", "order", "limit", "in", "single", "maybeSingle", "neq", "gte", "gt", "lt", "lte", "is", "range", "not", "or", "ilike", "match", "contains", "filter", "eq", "insert", "update", "delete", "upsert"].forEach(function (m) { Q.prototype[m] = function () { return this; }; });
  Q.prototype.then = function (f, g) { return Promise.resolve({ data: [], error: null }).then(f, g); };
  window.supabase = { createClient: function () { return {
    auth: { getSession: function () { return Promise.resolve({ data: { session: { user: { id: "preview" } } } }); }, onAuthStateChange: function () {}, signOut: function () { return Promise.resolve(); } },
    from: function () { return new Q(); },
    storage: { from: function () { var r = function () { return Promise.resolve({ data: null, error: null }); };
      return { upload: r, remove: r, list: r, createSignedUrl: r, createSignedUrls: r, download: r, getPublicUrl: function () { return { data: { publicUrl: "" } }; } }; } },
    channel: function () { return { on: function () { return this; }, subscribe: function () { return this; } }; },
    removeChannel: function () {},
    rpc: function (n, a) {
      var d = null;
      if (n === "my_access") d = [{ email: "preview@invalid.test", role: "agent", status: "active", full_name: "Preview 试用" }];
      else if (n === "match_to_demand_enabled") d = true;
      else if (n === "find_team_demand_fine") d = find(a);
      else if (n === "match_options") d = { types: [], areas: (AREAS[a.p_category] || []).map(function (v) { return { v: v, n: 1 }; }), fine: [], storeys: [], lmc: [] };
      else if (n === "my_matches" || n === "my_inbox") d = [];
      else if (n === "my_inbox_unread") d = 0;
      return Promise.resolve({ data: d, error: null });
    } }; } };
  // open My Matches > Match mode straight away and show the sample banner
  document.addEventListener("DOMContentLoaded", function () {
    var bar = document.createElement("div");
    bar.id = "preview-banner";
    bar.textContent = "试用版 SAMPLE PREVIEW · 假资料 fake demands · 不会保存 nothing is saved";
    bar.style.cssText = "position:sticky;top:0;z-index:9999;text-align:center;font:600 12.5px/1.4 system-ui,sans-serif;padding:6px 10px;color:#1e1e1f;background:linear-gradient(135deg,#F3D5A5,#E0B784)";
    document.body.prepend(bar);
    var tries = 0, iv = setInterval(function () {
      var app = document.getElementById("app"), btn = document.querySelector("#tabs-apps button[data-tab=matches]");
      ["login-popup", "login-popup-backdrop"].forEach(function (id) { var e = document.getElementById(id); if (e) e.hidden = true; });
      if ((app && !app.hidden && btn) || ++tries > 100) { clearInterval(iv); if (btn) btn.click();
        setTimeout(function () { var m = document.getElementById("demand-match-mode"); if (m) m.click(); }, 300); }
    }, 100);
  });
})();
