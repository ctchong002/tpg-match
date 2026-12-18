(function () {
  var TPG = window.TPG, sb = TPG.sb;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("meeting-form"), results = $("meeting-results"), filters = $("meeting-filters");
  var bucket = sb.storage.from("meeting-hub-posters");
  var formats = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  function t(key, vars) { return window.TPG_I18N ? TPG_I18N.tx(key, vars) : key; }
  var statusLabels = {};
  var section = "checkin", rows = [], minutes = [], generation = 0, listingSearch = 0, saving = false;
  var posterURLs = new Set();
  var awardTypes = [];
  function refreshLabs() {
    $("meeting-tabs").querySelector("[data-section=trips]").textContent = tripText("Incentive Trips", "旅游奖励");
    statusLabels = { unconfirmed: t("statusUnconfirmed"), available: t("statusAvailable"), closed: t("statusClosed") };
    awardTypes = [["Top 5", t("awardTop5")], ["Rookie", t("awardRookie")], ["Project Performance", t("awardProject")]];
  }
  refreshLabs();
  var posterDialog = $("meeting-poster-dialog");

  function monthLabel(month) {
    var loc = (window.TPGSettings && TPGSettings.lang && TPGSettings.lang() === "zh") ? "zh-CN" : "en-MY";
    return new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(month + "-01T00:00:00Z"));
  }

  function staff() {
    return TPG.access && ["owner", "admin", "editor"].includes(TPG.access.role) && TPG.access.status === "active";
  }

  function el(tag, content, className) {
    var node = document.createElement(tag);
    if (content != null) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function button(text, fn) {
    var node = el("button", text, "btn sm");
    node.type = "button";
    node.addEventListener("click", fn);
    return node;
  }

  function message(text) { $("meeting-message").textContent = text; }
  function today() { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kuala_Lumpur" }); }

  function field(label, name, type, options) {
    var wrapper = el("label", label), input = el(type === "textarea" || type === "select" ? type : "input");
    input.name = name;
    if (input.tagName === "INPUT") input.type = type;
    if (options) options.forEach(function (choice) { input.add(new Option(choice[1], choice[0])); });
    wrapper.appendChild(input);
    return wrapper;
  }

  function value(name) { return form.elements[name].value.trim(); }

  function clearPosters() {
    if (posterDialog.open) posterDialog.close();
    posterDialog.querySelector("img").removeAttribute("src");
    posterURLs.forEach(function (url) { URL.revokeObjectURL(url); });
    posterURLs.clear();
  }

  function tripText(en, zh) { return document.documentElement.lang.toLowerCase().startsWith("zh") ? zh : en; }

  function renderTrips() {
    var trips = [
      [4, "Hanoi", "河内", 158000, 1580000],
      [3, "Seoul & Jeju", "首尔＋济州", 268000, 2680000],
      [2, "Northern Xinjiang", "北疆", 368000, 3680000],
      [1, "Central Europe", "中欧", 468000, 4680000]
    ];
    var table = el("table", null, "meeting-trip-table");
    var headers = table.createTHead().insertRow();
    var body = table.createTBody();
    var gallery = el("section", null, "meeting-trip-grid");
    var money = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
    ["Tier", tripText("Destination", "目的地"), tripText("Personal Sales", "个人目标"), tripText("Group Direct Line", "直线团队")].forEach(function (text) {
      var cell = el("th", text);
      cell.scope = "col";
      headers.appendChild(cell);
    });
    trips.forEach(function (trip) {
      var name = tripText(trip[1], trip[2]);
      var row = body.insertRow();
      [trip[0], name, "RM" + money.format(trip[3]), "RM" + money.format(trip[4])].forEach(function (text) {
        row.insertCell().textContent = text;
      });
      var card = el("article", null, "item meeting-entry");
      card.appendChild(el("h4", name, "t"));
      gallery.appendChild(card);
      appendPoster(card, name, function () {
        return sb.rpc("meeting_incentive_poster", { p_year: 2027, p_tier: trip[0] }).then(function (response) {
          if (response.error || !response.data) throw new Error("Poster unavailable");
          var bytes = Uint8Array.from(atob(response.data), function (c) { return c.charCodeAt(0); });
          return new Blob([bytes], { type: "image/webp" });
        });
      });
    });
    results.append(el("h3", tripText("TRR 2027 Incentive Trip", "TRR 2027 旅游奖励"), "t"), table, gallery);
  }

  function appendPoster(card, title, getImage) {
    var loadNote = el("p", t("loadingPoster"), "muted");
    card.appendChild(loadNote);
    function loadPoster() {
      loadNote.textContent = t("loadingPoster");
      getImage().then(function (blob) {
        if (!card.isConnected) return;
        var url = URL.createObjectURL(blob);
        posterURLs.add(url);
        var trigger = el("button", null, "meeting-poster-trigger");
        trigger.type = "button";
        trigger.setAttribute("aria-label", t("enlarge", { title: title }));
        var thumbnail = el("img", null, "meeting-poster");
        thumbnail.alt = title;
        thumbnail.src = url;
        trigger.appendChild(thumbnail);
        trigger.addEventListener("click", function () {
          $("meeting-poster-title").textContent = title;
          var large = posterDialog.querySelector("img");
          large.alt = title;
          large.src = url;
          posterDialog.showModal();
        });
        loadNote.replaceWith(trigger);
      }).catch(function () {
        if (card.isConnected) loadNote.replaceChildren(button(t("retryPoster"), loadPoster));
      });
    }
    loadPoster();
  }

  function makeFilters() {
    filters.replaceChildren();
    if (section === "stock") {
      filters.append(field(t("searchListingRec"), "search", "search"), field(t("status"), "status", "select",
        [["", t("allActiveUnconf")], ["available", t("statusAvailable")], ["unconfirmed", t("unconfirmed")], ["closed", t("statusClosed")]]));
    } else {
      var months = Array.from(new Set(rows.map(function (r) { return r.event_date.slice(0, 7); })));
      var choices = months.map(function (m) { return [m, monthLabel(m)]; });
      if (section !== "awards" || !choices.length) choices.unshift(["", t("allMonths")]);
      filters.appendChild(field(t("month"), "month", "select", choices));
      if (section === "awards" && months.length) filters.querySelector("select").value = months[0];
    }
  }

  function openListing(row) { TPG.openMeetingListing(row.listing_category, row.listing_id); }

  function render() {
    clearPosters();
    results.replaceChildren();
    if (section === "trips") return renderTrips();
    if (section === "stock" && TPG.featured) TPG.featured.render(results, render);
    if (section === "minutes") {
      results.appendChild(button(tripText("2027 Incentive Trips", "2027 旅游奖励"), function () {
        $("meeting-tabs").querySelector("[data-section=trips]").click();
      }));
    }
    var search = (filters.querySelector("[name='search']")?.value || "").toLowerCase().trim();
    var status = filters.querySelector("[name='status']")?.value;
    var month = filters.querySelector("[name='month']")?.value;
    var visible = rows.filter(function (r) {
      if (section === "stock") {
        return (!search || (r.title + " " + r.body).toLowerCase().includes(search))
          && (status ? r.stock_status === status : r.stock_status !== "closed");
      }
      return !month || r.event_date.startsWith(month);
    });
    results.classList.toggle("meeting-awards-grid", section === "awards" && visible.length > 0);
    if (section === "awards") {
      var order = awardTypes.map(function (type) { return type[0]; });
      visible.sort(function (a, b) { return order.indexOf(a.award_type) - order.indexOf(b.award_type); });
    }
    if (!visible.length) results.appendChild(el("p", t("noEntries"), "muted"));
    visible.forEach(function (row) {
      var card = el("article", null, "item meeting-entry");
      var title = section === "awards"
        ? (awardTypes.find(function (type) { return type[0] === row.award_type; }) || [null, row.award_type])[1]
        : row.title;
      card.append(el("h3", title, "t"), el("p", section === "awards" ? monthLabel(row.event_date.slice(0, 7)) : row.event_date, "muted"));
      if (row.body) card.appendChild(el("p", row.body, "meeting-copy"));
      if (row.kind === "stock") {
        var bits = [statusLabels[row.stock_status]];
        if (row.meeting_price) bits.push(t("meetingPrice", { p: row.meeting_price }));
        if (row.checked_on) bits.push(t("lastChecked", { d: row.checked_on }));
        card.append(el("p", bits.join(" · "), "muted"), button(t("openListing"), function () { openListing(row); }));
        if (staff()) {
          var statusField = field(t("updateStatus"), "new-status", "select", Object.entries(statusLabels));
          statusField.querySelector("select").value = row.stock_status;
          var saveStatus = button(t("saveStatus"), async function () {
            saveStatus.disabled = true;
            var response = await sb.from("meeting_hub_entries").update({
              stock_status: statusField.querySelector("select").value, checked_on: today()
            }).eq("id", row.id).select("id").single();
            saveStatus.disabled = false;
            if (response.error) message(t("statusSaveFail"));
            else load();
          });
          var statusTools = el("div", null, "meeting-fields");
          statusTools.append(statusField, saveStatus);
          card.appendChild(statusTools);
        }
      } else if (row.kind === "minutes") {
        (row.stocks || []).forEach(function (stock) {
          card.appendChild(button("Solid Good Deal · " + stock.title, function () { openListing(stock); }));
        });
      } else {
        appendPoster(card, row.title, function () {
          return bucket.download(row.poster_path).then(function (response) {
            if (response.error) throw response.error;
            return response.data;
          });
        });
      }
      results.appendChild(card);
    });
  }

  async function findListings() {
    var current = ++listingSearch;
    var cat = value("listing_category"), target = form.elements.listing_id;
    var query = value("listing_search").toLowerCase();
    target.replaceChildren(new Option(t("loadingListings"), ""));
    try {
      var data = await TPG.getData(cat);
      if (current !== listingSearch) return;
      var catalog = data.FDATA || data.RES;
      var words = query.split(/\s+/);
      var choices = [];
      catalog.L.some(function (row, index) {
        var area = catalog.areas[data.FDATA ? row.a : row[17]];
        if (Array.isArray(area)) area = area.filter(Boolean).join(" ");
        var heading = data.FDATA ? [area, row.loc].filter(Boolean).join(" · ") : (row[18] || area || "Residential");
        var details = data.FDATA ? [row.t, row.bu ? row.bu + " sf BU" : "", row.amp ? row.amp + "A" : ""]
          : [catalog.types[row[2]], row[14] ? t("saleLbl") + " RM" + row[14] : "", row[15] ? t("rentLbl") + " RM" + row[15] : ""];
        var label = [heading].concat(details.filter(Boolean)).join(" · ");
        if (words.every(function (word) { return label.toLowerCase().includes(word); })) {
          choices.push(new Option(label + " · #" + data.listingIds[index], data.listingIds[index]));
        }
        return choices.length >= 30;
      });
      target.replaceChildren(new Option(choices.length ? t("selectListing") : t("noListingsFound"), ""), ...choices);
    } catch (_) {
      if (current === listingSearch) target.replaceChildren(new Option(t("listingsLoadFail"), ""));
    }
  }

  function makeForm() {
    ++listingSearch;
    form.replaceChildren();
    if (!staff()) return;
    var title = field(t("fieldTitle"), "title", "text");
    title.querySelector("input").required = true;
    title.querySelector("input").maxLength = 160;
    var date = field(section === "awards" ? t("awardMonth") : t("meetingDate"), "event_date", section === "awards" ? "month" : "date");
    date.querySelector("input").value = section === "awards" ? today().slice(0, 7) : today();
    date.querySelector("input").required = true;
    form.append(title, date);
    if (section !== "awards") {
      var body = field(section === "stock" ? t("whyRecommend") : t("decisionsFollow"), "body", "textarea");
      body.querySelector("textarea").maxLength = 12000;
      const requireBody = body.querySelector("textarea");
      requireBody.required = true;
      form.appendChild(body);
    }
    if (section === "stock") {
      var search = field(t("findExisting"), "listing_search", "search");
      var picker = field(t("listing"), "listing_id", "select", [["", t("searchToSelect")]]);
      picker.querySelector("select").required = true;
      var category = field(t("listingCategory"), "listing_category", "select", [["industry", t("tabIndustry")], ["residential", t("tabResidential")]]);
      function resetPicker() {
        ++listingSearch;
        form.elements.listing_id.replaceChildren(new Option(t("searchToSelect"), ""));
      }
      search.querySelector("input").addEventListener("input", resetPicker);
      category.querySelector("select").addEventListener("change", resetPicker);
      var price = field(t("priceAtMeeting"), "meeting_price", "text");
      price.querySelector("input").maxLength = 100;
      form.append(category, search, button(t("findListings"), findListings), picker, price,
        field(t("linkWeekly"), "meeting_id", "select", [["", t("selectLater")]].concat(minutes.map(function (m) {
          return [m.id, m.event_date + " · " + m.title];
        }))));
    } else if (section === "awards") {
      var poster = field(t("posterFile"), "poster", "file");
      poster.querySelector("input").accept = Object.keys(formats).join(",");
      poster.querySelector("input").required = true;
      form.append(field(t("award"), "award_type", "select", awardTypes), poster, field(t("sourceNote"), "award_note", "text"));
    }
    var publish = el("button", t("publish"), "btn");
    publish.type = "submit";
    form.appendChild(publish);
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (saving || !staff()) return;
    var current = generation;
    var row = { kind: section, title: value("title"), event_date: value("event_date"), body: "" };
    if (section !== "awards") {
      row.body = value("body");
      if (!row.body) return message(t("enterBody"));
    }
    if (section === "stock") {
      row.meeting_id = value("meeting_id") || null;
      row.meeting_price = value("meeting_price") || null;
      row.listing_category = value("listing_category");
      row.listing_id = value("listing_id");
      row.stock_status = "unconfirmed";
    }
    var image;
    if (section === "awards") {
      row.event_date += "-01";
      row.award_type = value("award_type");
      row.body = value("award_note");
      image = form.elements.poster.files[0];
      if (!image || !(image.type in formats) || image.size > 5242880) return message(t("chooseImage"));
    }
    saving = true;
    var publish = form.querySelector("[type='submit']");
    publish.disabled = true;
    var uploaded = false, published = false;
    try {
      if (image) {
        var user = await sb.auth.getUser();
        if (user.error || !user.data.user) throw new Error(t("accessExpired"));
        row.poster_path = user.data.user.id + "/" + crypto.randomUUID() + "." + formats[image.type];
        var upload = await bucket.upload(row.poster_path, image, { contentType: image.type, upsert: false });
        if (upload.error) throw upload.error;
        uploaded = true;
      }
      var response = await sb.from("meeting_hub_entries").insert(row);
      if (response.error) throw response.error;
      published = true;
      if (current === generation) {
        $("meeting-editor").open = false;
        await load();
        message(t("published"));
      }
    } catch (error) {
      if (uploaded && !published && error.code) await bucket.remove([row.poster_path]);
      if (current === generation) message(error.code === "23505"
        ? t("awardExists") : t("publishFail"));
    } finally {
      saving = false;
      publish.disabled = false;
    }
  });

  async function load() {
    var current = ++generation;
    clearPosters();
    rows = [];
    minutes = [];
    results.replaceChildren();
    results.classList.remove("meeting-awards-grid");
    filters.replaceChildren();
    $("meeting-editor").hidden = true;
    $("meeting-checkin").hidden = section !== "checkin";
    if (section === "checkin") {
      message("");
      TPG.checkin.load();
      return;
    }
    TPG.checkin.clear();
    if (section === "trips") { message(""); render(); return; }
    message(t("loading"));
    var query = sb.from("meeting_hub_entries").select("*").eq("kind", section).order("event_date", { ascending: false }).order("created_at", { ascending: false });
    var extra = section === "stock" && staff()
      ? sb.from("meeting_hub_entries").select("id,title,event_date").eq("kind", "minutes").order("event_date", { ascending: false })
      : section === "minutes"
        ? sb.from("meeting_hub_entries").select("title,meeting_id,listing_category,listing_id").eq("kind", "stock").not("meeting_id", "is", null)
        : Promise.resolve({ data: [] });
    var responses = await Promise.all([query.limit(500), Promise.resolve(extra)]);
    if (current !== generation) return;
    if (responses.some(function (r) { return r.error; })) return message(t("meetingUnavailable"));
    rows = responses[0].data || [];
    if (section === "stock") minutes = responses[1].data || [];
    if (section === "minutes") {
      var byMeeting = new Map();
      (responses[1].data || []).forEach(function (stock) {
        if (!byMeeting.has(stock.meeting_id)) byMeeting.set(stock.meeting_id, []);
        byMeeting.get(stock.meeting_id).push(stock);
      });
      rows.forEach(function (row) { row.stocks = byMeeting.get(row.id); });
    }
    makeFilters();
    makeForm();
    $("meeting-editor").hidden = !staff();
    message("");
    if (section === "stock" && TPG.featured) await TPG.featured.load();
    if (current !== generation) return;
    render();
  }

  $("meeting-tabs").addEventListener("click", function (event) {
    var item = event.target.closest("[data-section]");
    if (!item || item.dataset.section === section) return;
    section = item.dataset.section;
    Array.from($("meeting-tabs").children).forEach(function (node) { node.classList.toggle("on", node === item); });
    $("meeting-editor").open = false;
    load();
  });
  filters.addEventListener("input", render);
  TPG.loadMeetingHub = function (token) {
    if (token) {
      section = "checkin";
      TPG.checkin.useToken(token);
      Array.from($("meeting-tabs").children).forEach(function (node) {
        node.classList.toggle("on", node.dataset.section === section);
      });
    }
    load();
  };
  document.addEventListener("tpg-langchange", function () {
    refreshLabs();
    if ($("app") && !$("app").hidden && $("pane-meeting") && !$("pane-meeting").hidden) {
      if (section === "checkin") return;
      if (section !== "trips") { makeFilters(); makeForm(); }
      render();
    }
  });
  TPG.clearMeetingHub = function () {
    ++generation;
    ++listingSearch;
    TPG.checkin.clear();
    if (TPG.featured) TPG.featured.clear();
    rows = [];
    minutes = [];
    clearPosters();
    form.replaceChildren();
    filters.replaceChildren();
    results.replaceChildren();
    $("meeting-editor").open = false;
    message("");
  };
})();
