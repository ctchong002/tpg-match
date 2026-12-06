(function () {
  var TPG = window.TPG;
  var panel = document.getElementById("meeting-checkin");
  var token = null, version = 0, refreshTimer, notice = "";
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
    var grid = element("dl", null, "attendance-metrics");
    metrics.forEach(function (metric) {
      var card = element("div", null, "item");
      card.append(element("dt", metric[0]), element("dd", metric[1]));
      grid.appendChild(card);
    });
    panel.append(heading, grid, element("p",
      t("attendanceNote"), "muted"));

    panel.appendChild(element("h3", t("recentMeetings")));
    if (!data.history.length) {
      panel.appendChild(element("p", t("noCheckinHistory"), "muted"));
      return;
    }
    var history = element("ul", null, "attendance-history");
    data.history.forEach(function (row) {
      var item = element("li", null, "item");
      var state = row.checked_in_at ? t("attended") + " · " + dateTime.format(new Date(row.checked_in_at))
        : Date.parse(row.closes_at) <= Date.now() ? t("absent") : t("checkinOpen");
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

  function downloadReport(report) {
    var rows = [
      [t("reportMeetingDate"), report.day], [t("expectedAccounts"), report.expected],
      [t("late"), report.late], [t("absent"), report.absent], [t("totalRmReview"), report.total_rm], [],
      [t("colName"), t("colAccount"), t("colStatus"), t("colCheckinTime"), t("colAmount")]
    ];
    report.exceptions.forEach(function (row) {
      rows.push([row.name, row.email, row.status,
        row.checked_in_at ? checkinTime.format(new Date(row.checked_in_at)) : "", row.fine]);
    });
    var csv = rows.map(function (row) {
      return row.map(function (value) {
        var field = String(value);
        if (typeof value === "string" && (/^\s*[=+@-]/.test(field) || /^[\t\r\n]/.test(field))) field = "'" + field;
        return '"' + field.replaceAll('"', '""') + '"';
      }).join(",");
    }).join("\r\n");
    var url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    var link = element("a");
    link.href = url;
    link.download = "TPG-Check-in-" + report.day + ".csv";
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function showAdmin(current) {
    var host = element("section", null, "item attendance-host");
    var door = element("details");
    var qr = makeQR(checkinURL("weekly"));
    var file = element("a", t("downloadDoorQr"), "btn sm");
    file.download = "TPG-Tuesday-Check-in-QR.png";
    file.href = qr.toDataURL("image/png");
    door.append(element("summary", t("permanentDoorQr")), qr, file);
    host.append(door, element("h3", t("tuesdayReport")));
    var content = element("div");
    var feedback = element("p", "", "msg");
    feedback.setAttribute("role", "status");
    host.append(feedback, content);
    panel.appendChild(host);

    async function showReport(day) {
      feedback.textContent = t("loading");
      try {
        var response = await TPG.sb.rpc("weekly_checkin_report", { p_day: day });
        if (current !== version) return;
        if (response.error) throw response.error;
        var data = response.data;
        var report = data.report;
        content.replaceChildren();
        feedback.textContent = "";
        if (!report) {
          content.appendChild(element("p", t("reportAfter"), "muted"));
          return;
        }
        var label = element("label", t("meetingDateLbl") + " ");
        var dates = element("select");
        data.dates.forEach(function (day) {
          var option = element("option", dateOnly.format(new Date(day + "T00:00:00+08:00")));
          option.value = day;
          dates.appendChild(option);
        });
        dates.value = report.day;
        dates.addEventListener("change", function () {
          dates.disabled = true;
          showReport(dates.value).finally(function () { dates.disabled = false; });
        });
        label.appendChild(dates);
        content.append(label, element("p", report.expected + " expected accounts · " +
          report.late + " late · " + report.absent + " absent · RM " + report.total_rm + " to review"));
        var list = element("ul", null, "attendance-history");
        report.exceptions.forEach(function (row) {
          var time = row.checked_in_at ? " · " + checkinTime.format(new Date(row.checked_in_at)) : "";
          list.appendChild(element("li", row.name + " · " + row.status + time + " · RM " + row.fine));
        });
        content.append(list, action(t("downloadCsv"), function () { downloadReport(report); }));
      } catch (_) {
        if (current === version) feedback.textContent = t("attendanceLoadFail");
      }
    }
    host.appendChild(action(t("refreshAttendance"), load));
    showReport(null);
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
      if (result.status === "checked_in" || result.status === "already_checked_in") {
        var firstScan = new Date(result.at);
        var greeting = result.late ? t("youAreLate") : t("welcomeMeeting");
        notice = checkinTime.format(firstScan) + " · " + greeting;
      } else {
        notice = result.status === "closed" ? t("checkinClosed") : t("checkinUnavail");
      }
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
    var scanButton = showScanner();
    scanButton.disabled = Boolean(token);
    await submitScannedCode(current, feedback);
    if (current !== version) return;
    if (!activeScanner) scanButton.disabled = false;
    try {
      var response = await TPG.sb.rpc("my_meeting_attendance");
      if (current !== version) return;
      if (response.error) throw response.error;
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
      panel.replaceChildren();
    }
  };
})();
