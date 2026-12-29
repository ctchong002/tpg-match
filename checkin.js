(function () {
  var TPG = window.TPG;
  var panel = document.getElementById("meeting-checkin");
  var token = null, version = 0, refreshTimer, notice = "";
  var testMode = false, noticeIsResult = false;
  var activeScanner = null, decoderPromise;
  var tokenPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  function t(key, vars) { return window.TPG_I18N ? TPG_I18N.tx(key, vars) : key; }
  function loc() { return (window.TPGSettings && TPGSettings.lang && TPGSettings.lang() === "zh") ? "zh-MY" : "en-MY"; }
  var dateTime, checkinTime, dateOnly;
  function refreshFormats() {
    dateTime = new Intl.DateTimeFormat(loc(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur" });
    checkinTime = new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" });
    dateOnly = new Intl.DateTimeFormat(loc(), { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" });
  }
  refreshFormats();

  function element(tag, text, style) {
    var node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (style) node.className = style;
    return node;
  }

  function action(label, fn) {
    var button = element("button", label, "btn sm");
    button.type = "button";
    button.addEventListener("click", fn);
    return button;
  }

  function showSummary(data) {
    var summary = data.summary;
    var metrics = [
      [t("teamMeetings"), data.team_total],
      [t("myExpected"), summary.total],
      [t("attended"), summary.attended],
      [t("absent"), summary.missed],
      [t("attendanceRate"), summary.percent == null ? "—" : summary.percent + "%"]
    ];
    var heading = element("h3", t("myAttendance"));
    var absence = element("p", (loc() === "zh-MY" ? "本年度缺席 " : "Annual absences ") + summary.missed + "/10", "item");
    var limit = Number(summary.missed);
    if (limit >= 8) absence.append(" · " + (loc() === "zh-MY"
      ? (limit > 10 ? "超出上限" : limit === 10 ? "已达上限" : "接近上限")
      : (limit > 10 ? "Above limit" : limit === 10 ? "Limit reached" : "Approaching limit")));
    var grid = element("dl", null, "attendance-metrics");
    metrics.forEach(function (metric) {
      var card = element("div", null, "item");
      card.append(element("dt", metric[0]), element("dd", metric[1]));
      grid.appendChild(card);
    });
    panel.append(heading, absence, grid, element("p",
      t("attendanceNote"), "muted"));

    panel.appendChild(element("h3", t("recentMeetings")));
    if (!data.history.length) {
      panel.appendChild(element("p", t("noCheckinHistory"), "muted"));
      return;
    }
    var history = element("ul", null, "attendance-history");
    data.history.forEach(function (row) {
      var item = element("li", null, "item");
      var labels = {present:t("attended"),late:t("late"),absent:t("absent"),
        excused:loc() === "zh-MY" ? "请假" : "Excused",
        review:loc() === "zh-MY" ? "待核对" : "Pending review",open:t("checkinOpen")};
      var state = (labels[row.final_status] || t("checkinOpen")) +
        (row.checked_in_at ? " · " + dateTime.format(new Date(row.checked_in_at)) : "");
      item.append(element("strong", row.title), element("div",
        dateOnly.format(new Date(row.meeting_day + "T00:00:00+08:00")) + " · " + state, "muted"));
      history.appendChild(item);
    });
    panel.appendChild(history);
  }

  function checkinURL(value) {
    var url = new URL(location.pathname, location.origin);
    url.hash = "meeting?checkin=" + encodeURIComponent(value);
    return url.href;
  }

  function loadDecoder() {
    if (!decoderPromise) {
      decoderPromise = new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = "./meeting-qr-reader.js?v=1.4.0";
        script.onload = function () {
          if (typeof window.jsQR === "function") resolve(window.jsQR);
          else reject(new Error(t("qrUnavailable")));
        };
        script.onerror = function () { reject(new Error(t("qrUnavailable"))); };
        document.head.appendChild(script);
      }).catch(function (error) {
        decoderPromise = null;
        throw error;
      });
    }
    return decoderPromise;
  }

  function stopScanner() {
    if (!activeScanner) return;
    var scanner = activeScanner;
    activeScanner = null;
    cancelAnimationFrame(scanner.frame);
    scanner.feedback.textContent = "";
    if (scanner.stream) scanner.stream.getTracks().forEach(function (track) { track.stop(); });
    scanner.video.srcObject = null;
    scanner.camera.remove();
    scanner.button.disabled = false;
  }

  function readCheckinToken(raw) {
    try {
      var url = new URL(raw);
      var home = new URL("./", location.href);
      if (url.origin !== home.origin || url.username || url.password ||
          (url.pathname !== home.pathname && url.pathname !== home.pathname + "index.html") ||
          !url.hash.startsWith("#meeting?")) return null;
      var value = new URLSearchParams(url.hash.slice("#meeting?".length)).get("checkin");
      return value === "weekly" || tokenPattern.test(value || "") ? value : null;
    } catch (_) {
      return null;
    }
  }

  async function openScanner(button, container, feedback) {
    if (activeScanner) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      feedback.textContent = t("cameraUnavail");
      return;
    }

    var camera = element("div", null, "checkin-camera");
    var video = element("video");
    video.autoplay = video.muted = video.playsInline = true;
    video.setAttribute("aria-label", t("scanQr"));
    var cancel = action(t("closeCamera"), function () {
      stopScanner();
      button.focus();
    });
    camera.append(video, cancel);
    container.appendChild(camera);
    button.disabled = true;
    cancel.focus();
    feedback.textContent = t("openingCamera");
    var scanner = { button: button, camera: camera, video: video, feedback: feedback, stream: null, frame: 0 };
    activeScanner = scanner;

    try {
      var stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" } }
      });
      if (activeScanner !== scanner) {
        stream.getTracks().forEach(function (track) { track.stop(); });
        return;
      }
      scanner.stream = stream;
      video.srcObject = stream;
      var ready = await Promise.all([loadDecoder(), video.play()]);
      if (activeScanner !== scanner) return;

      var decode = ready[0];
      var canvas = document.createElement("canvas");
      var context = canvas.getContext("2d", { willReadFrequently: true });
      var previous = -150;
      feedback.textContent = t("pointCamera");
      function scanFrame(now) {
        if (activeScanner !== scanner) return;
        if (video.readyState >= 2 && video.videoWidth && now - previous >= 150) {
          previous = now;
          var scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
          var width = Math.round(video.videoWidth * scale);
          var height = Math.round(video.videoHeight * scale);
          if (canvas.width !== width) canvas.width = width;
          if (canvas.height !== height) canvas.height = height;
          context.drawImage(video, 0, 0, width, height);
          var pixels = context.getImageData(0, 0, width, height);
          var code = decode(pixels.data, width, height, { inversionAttempts: "dontInvert" });
          if (code) {
            var scannedToken = readCheckinToken(code.data);
            if (scannedToken) {
              stopScanner();
              token = scannedToken;
              load();
              return;
            }
            feedback.textContent = t("useTpgQr");
          }
        }
        scanner.frame = requestAnimationFrame(scanFrame);
      }
      scanner.frame = requestAnimationFrame(scanFrame);
    } catch (error) {
      if (activeScanner !== scanner) return;
      stopScanner();
      feedback.textContent = error.name === "NotAllowedError" ? t("cameraBlocked") : t("scannerFail");
      button.focus();
    }
  }

  function showScanner() {
    var container = element("div", null, "item checkin-scan");
    var feedback = element("p", "", "msg");
    feedback.setAttribute("role", "status");
    var button = action(t("scanQr"), function () { openScanner(button, container, feedback); });
    container.append(button, element("p", t("scanAtEntrance"), "muted"), feedback);
    panel.appendChild(container);
    return button;
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && activeScanner) stopScanner();
  });
  window.addEventListener("pagehide", stopScanner);

  function makeQR(link) {
    var qr = new window.TPGMeetingQR(-1, 0); // QR error correction level M.
    qr.addData(link);
    qr.make();
    var count = qr.getModuleCount(), margin = 4, size = 6;
    var canvas = element("canvas", null, "attendance-qr");
    canvas.width = canvas.height = (count + margin * 2) * size;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", t("scanQr"));
    var context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000";
    for (var row = 0; row < count; row++) {
      for (var col = 0; col < count; col++) {
        if (qr.isDark(row, col)) context.fillRect((col + margin) * size, (row + margin) * size, size, size);
      }
    }
    return canvas;
  }

  function attendanceReview(host, current) {
    var chinese = loc() === "zh-MY";
    var label = function (zh, en) { return chinese ? zh : en; };
    var statuses = { present: label("出席", "Present"), late: label("迟到", "Late"),
      absent: label("缺席", "Absent"), excused: label("请假", "Excused") };
    var feedback = element("p", "", "msg");
    feedback.setAttribute("role", "status");
    var reports = element("div"), calendar = element("div");
    var selectedDay = null, filter = "exceptions", busy = false;
    host.append(element("h3", label("出勤核对", "Attendance review")), feedback, reports, calendar);

    async function call(method, fields) {
      var response = await TPG.sb.rpc("manage_attendance", Object.assign({p_action: method}, fields));
      if (response.error) throw response.error;
      return response.data;
    }
    async function perform(task) {
      if (busy || current !== version) return;
      busy = true;
      feedback.textContent = "";
      try { await task(); }
      catch (error) { feedback.textContent = error.message || t("attendanceLoadFail"); }
      finally { busy = false; }
    }
    async function copy(value) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(value);
          feedback.textContent = label("已复制", "Copied");
          return;
        } catch (_) {}
      }
      var area = element("textarea");
      area.readOnly = true;
      area.rows = 6;
      area.value = value;
      feedback.replaceChildren(element("span", label("长按选中的内容来复制", "Copy the selected text")), area);
      area.focus();
      area.select();
    }
    function statusText(status) { return statuses[status] || status; }
    function rowsFor(report) {
      return report.rows.filter(function (row) {
        return filter === "all" || (filter === "exceptions" ? row.status !== "present" : row.status === filter);
      });
    }
    function spreadsheet(report) {
      var header = [label("日期","Date"),label("姓名","Name"),label("状态","Status"),
        label("签到时间","Check-in"),label("待核对 RM","RM to review"),label("本年度缺席","Annual absences")];
      var rows = rowsFor(report).map(function (row) {
        return [report.day,row.name,statusText(row.status),row.at ? checkinTime.format(new Date(row.at)) : "",row.fine,row.annual];
      });
      return [header].concat(rows);
    }
    function sheetCell(value) {
      var field = String(value).replace(/[\t\r\n]/g," ");
      return typeof value === "string" && /^\s*[=+@-]/.test(field) ? "'" + field : field;
    }
    function renderCalendar(cancelled) {
      var holiday = element("input");
      holiday.type = "date";
      holiday.min = "2027-01-01";
      holiday.setAttribute("aria-label",label("停会日期","Cancelled meeting date"));
      var reason = element("input");
      reason.placeholder = label("停会原因","Cancellation reason");
      reason.setAttribute("aria-label",reason.placeholder);
      calendar.replaceChildren(element("h3",label("停会日期","Meeting cancellations")),holiday,reason,
        action(label("标为停会","Cancel meeting"),function () {
          perform(async function () {
            if (!holiday.value || !reason.value.trim()) throw Error(label("请选择日期并填写原因","Enter a date and a reason"));
            if (!window.confirm(label("确认这天停会？","Cancel the meeting on " + holiday.value + "?"))) return;
            await call("cancel",{p_day:holiday.value,p_note:reason.value});
            if (selectedDay === holiday.value) selectedDay = null;
            await refresh();
          });
        }));
      var today = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
      cancelled.forEach(function (item) {
        var line = element("p",item.day + " · " + (item.reason || ""));
        if (item.day >= today) line.append(" ",action(label("恢复会议","Restore meeting"),function () {
          perform(async function () { await call("restore",{p_day:item.day}); await refresh(); });
        }));
        calendar.appendChild(line);
      });
    }
    function renderReport(data) {
      reports.replaceChildren();
      if (!data.report) {
        reports.appendChild(element("p",label("会议结束后，名单会在这里显示。","The list will appear after the meeting closes."),"muted"));
        return;
      }
      var report = data.report;
      var dateSelect = element("select");
      dateSelect.setAttribute("aria-label",label("会议日期","Meeting date"));
      data.dates.forEach(function (day) { dateSelect.appendChild(new Option(day,day)); });
      dateSelect.value = report.day;
      dateSelect.onchange = function () {
        perform(async function () { selectedDay = dateSelect.value; await refresh(); });
      };
      var counts = function (status) { return report.rows.filter(function (row) { return row.status === status; }).length; };
      reports.append(dateSelect,element("p",[
        report.confirmed ? label("已确认","Confirmed") : label("待核对","Pending review"),
        statusText("late") + " " + counts("late"),statusText("absent") + " " + counts("absent"),
        statusText("excused") + " " + counts("excused"),"RM " + report.rows.reduce(function (sum,row) { return sum+row.fine; },0)
      ].join(" · ")));
      var statusFilter = element("select");
      statusFilter.setAttribute("aria-label",label("状态筛选","Status filter"));
      statusFilter.append(new Option(label("异常名单","Exceptions"),"exceptions"),new Option(label("全部成员","All members"),"all"));
      Object.keys(statuses).forEach(function (status) { statusFilter.appendChild(new Option(statusText(status),status)); });
      statusFilter.value = filter;
      statusFilter.onchange = function () { filter = statusFilter.value; renderReport(data); };
      reports.appendChild(statusFilter);
      ["late","absent"].forEach(function (status) {
        reports.appendChild(action(label("复制"+statusText(status)+"名单","Copy "+statusText(status)+" list"),function () {
          var selected = report.rows.filter(function (row) { return row.status === status; });
          copy([report.day + " · " + statusText(status)].concat(selected.map(function (row) {
            return row.name + (status === "absent" ? " · " + row.annual + "/10" :
              row.at ? " · " + checkinTime.format(new Date(row.at)) : "");
          })).join("\n"));
        }));
      });
      reports.append(action(label("复制到 Excel","Copy for Excel"),function () {
        copy(spreadsheet(report).map(function (row) { return row.map(sheetCell).join("\t"); }).join("\n"));
      }),action(t("downloadCsv"),function () {
        var csv = spreadsheet(report).map(function (row) {
          return row.map(function (cell) { return '"' + sheetCell(cell).replaceAll('"','""') + '"'; }).join(",");
        }).join("\r\n");
        var file = element("a");
        file.href = URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
        file.download = "TPG-Attendance-" + report.day + ".csv";
        file.click();
        setTimeout(function () { URL.revokeObjectURL(file.href); },1000);
      }));
      var list = element("ul",null,"attendance-history");
      rowsFor(report).forEach(function (row) {
        var line = element("li",null,"item");
        line.append(element("strong",row.name),element("div",statusText(row.status) +
          (row.at ? " · " + checkinTime.format(new Date(row.at)) : "") +
          " · RM " + row.fine + " · " + label("年度缺席","Annual absences") + " " + row.annual + "/10","muted"));
        if (row.note) line.appendChild(element("div",row.note,"muted"));
        if (!report.confirmed) {
          var edit = element("details"), status = element("select"), note = element("input");
          Object.keys(statuses).forEach(function (key) { status.appendChild(new Option(statusText(key),key)); });
          status.value = row.status;
          status.setAttribute("aria-label",label("更正状态","Corrected status"));
          note.placeholder = label("更正原因","Reason for correction");
          note.setAttribute("aria-label",note.placeholder);
          edit.append(element("summary",label("更正","Adjust")),status,note,action(label("保存","Save"),function () {
            perform(async function () {
              await call("adjust",{p_day:report.day,p_email:row.email,p_status:status.value,p_note:note.value});
              selectedDay = report.day;
              await refresh();
            });
          }));
          line.appendChild(edit);
        }
        list.appendChild(line);
      });
      reports.appendChild(list);
      if (!report.confirmed && Array.isArray(data.addable) && data.addable.length) {
        var addBox = element("details", null, "item");
        var who = element("select"), addStatus = element("select"), addNote = element("input");
        who.appendChild(new Option(label("选择成员","Choose a member"), ""));
        data.addable.forEach(function (member) {
          who.appendChild(new Option(member.name, member.email));
        });
        who.setAttribute("aria-label", label("加入名单的成员","Member to add"));
        Object.keys(statuses).forEach(function (key) { addStatus.appendChild(new Option(statusText(key), key)); });
        addStatus.value = "present";
        addStatus.setAttribute("aria-label", label("更正状态","Corrected status"));
        addNote.placeholder = label("更正原因","Reason for correction");
        addNote.setAttribute("aria-label", addNote.placeholder);
        addBox.append(element("summary", label("加入未在名单上的成员","Add a member missing from the roster")),
          who, addStatus, addNote, action(label("加入并保存","Add and save"), function () {
            perform(async function () {
              if (!who.value || !addNote.value.trim()) throw Error(label("请选择成员并填写原因","Choose a member and enter a reason"));
              await call("adjust", {p_day: report.day, p_email: who.value, p_status: addStatus.value, p_note: addNote.value});
              selectedDay = report.day;
              await refresh();
            });
          }));
        reports.appendChild(addBox);
      }
      if (!report.confirmed) reports.appendChild(action(label("确认并通知缺席成员","Confirm and notify absent members"),function () {
        perform(async function () {
          if (!window.confirm(label("确认名单并向缺席成员发送站内信？","Confirm this report and notify absent members in the app?"))) return;
          await call("confirm",{p_day:report.day});
          selectedDay = report.day;
          await refresh();
        });
      }));
    }
    async function refresh() {
      var data = await call("read",{p_day:selectedDay});
      if (current !== version) return;
      renderReport(data);
      renderCalendar(data.cancelled);
    }
    perform(refresh);
  }

  function testModeLabel() {
    return element("p", t("checkinTestMode"), "item checkin-test-mode");
  }

  function showTestCheckins(current) {
    var host = element("section", null, "item attendance-host checkin-test-list");
    var feedback = element("p", "", "msg");
    feedback.setAttribute("role", "status");
    host.append(element("h3", t("testCheckinList")), feedback);
    panel.appendChild(host);
    TPG.sb.rpc("admin_test_checkins").then(function (response) {
      if (current !== version) return;
      if (response.error) throw response.error;
      var rows = (response.data && response.data.rows) || [];
      if (!rows.length) {
        host.appendChild(element("p", t("noTestCheckins"), "muted"));
        return;
      }
      var list = element("ul", null, "attendance-history");
      rows.forEach(function (row) {
        var item = element("li", null, "item");
        var when = dateTime.format(new Date(row.at)) + " " + checkinTime.format(new Date(row.at));
        item.append(element("strong", row.name || ""), element("div", when + " · " +
          (row.first_of_day ? t("firstCheckinOfDay") : t("repeatCheckinOfDay")), "muted"));
        list.appendChild(item);
      });
      host.appendChild(list);
    }).catch(function () {
      if (current === version) feedback.textContent = t("attendanceLoadFail");
    });
  }

  function showAdmin(current) {
    var host = element("section", null, "item attendance-host");
    var door = element("details");
    var qr = makeQR(checkinURL("weekly"));
    var file = element("a", t("downloadDoorQr"), "btn sm");
    file.download = "TPG-Tuesday-Check-in-QR.png";
    file.href = qr.toDataURL("image/png");
    door.append(element("summary", t("permanentDoorQr")), qr, file);
    host.appendChild(door);
    panel.appendChild(host);

    host.appendChild(action(t("refreshAttendance"), load));
    if (testMode) host.appendChild(testModeLabel());
    attendanceReview(host, current);
    showTestCheckins(current);
  }

  async function submitScannedCode(current, feedback) {
    if (!token) return;
    feedback.textContent = t("checkingIn");
    try {
      var response = token === "weekly"
        ? await TPG.sb.rpc("submit_weekly_checkin")
        : await TPG.sb.rpc("submit_meeting_checkin", { p_token: token });
      if (current !== version) return;
      if (response.error) throw response.error;
      token = null;
      var result = response.data;
      noticeIsResult = true;
      if (result && result.test_mode) testMode = true;
      if (result.status === "checked_in" || result.status === "already_checked_in") {
        var firstScan = new Date(result.at);
        var greeting = result.late ? t("youAreLate") : t("welcomeMeeting");
        notice = checkinTime.format(firstScan) + " · " + greeting;
      } else {
        notice = result.status === "closed" ? t("checkinClosed") : t("checkinUnavail");
      }
      if (result && result.test_mode) notice = notice + " · " + t("checkinTestMode");
    } catch (_) {
      if (current !== version) return;
      token = null;
      notice = t("checkinFail");
    }
    feedback.textContent = notice;
  }

  async function load() {
    var current = ++version;
    clearTimeout(refreshTimer);
    stopScanner();
    panel.replaceChildren();
    var feedback = element("p", notice, "msg");
    feedback.setAttribute("role", "status");
    panel.appendChild(feedback);
    var testBanner = element("div");
    panel.appendChild(testBanner);
    var scanButton = showScanner();
    scanButton.disabled = Boolean(token);
    await submitScannedCode(current, feedback);
    if (current !== version) return;
    if (!activeScanner) scanButton.disabled = false;
    try {
      var response = await TPG.sb.rpc("my_meeting_attendance");
      if (current !== version) return;
      if (response.error) throw response.error;
      testMode = Boolean(response.data && response.data.test_mode);
      if (testMode && noticeIsResult && notice && notice.indexOf(t("checkinTestMode")) < 0) {
        notice = notice + " · " + t("checkinTestMode");
        feedback.textContent = notice;
      }
      if (testMode) testBanner.appendChild(testModeLabel());
      showSummary(response.data);
      if (TPG.access && ["owner", "admin"].includes(TPG.access.role)) showAdmin(current);
      var expires = response.data.host_session?.closes_at || response.data.history[0]?.closes_at;
      var remaining = Date.parse(expires) - Date.now();
      if (remaining > 0) refreshTimer = setTimeout(function () {
        if (!panel.querySelector("button:disabled")) load();
      }, remaining + 250);
    } catch (_) {
      if (current === version) {
        feedback.textContent = notice ? t("attendancePlusFail", { notice: notice }) : t("attendanceLoadFail");
        panel.appendChild(action(t("retryAttendance"), load));
      }
    }
  }

  document.addEventListener("tpg-langchange", function () {
    refreshFormats();
    if (panel && !panel.hidden && document.getElementById("pane-meeting") && !document.getElementById("pane-meeting").hidden) {
      load();
    }
  });
  TPG.checkin = {
    load: load,
    useToken: function (value) {
      token = value === "weekly" || tokenPattern.test(value || "") ? value : null;
    },
    clear: function () {
      ++version;
      clearTimeout(refreshTimer);
      stopScanner();
      token = null;
      notice = "";
      noticeIsResult = false;
      panel.replaceChildren();
    }
  };
})();
