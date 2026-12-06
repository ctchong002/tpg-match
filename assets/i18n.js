/* TPG portal i18n (fixed UI text only). Listing wording, area names, agent names and original posts are never translated. */
(function (root) {
  var STR = {
    en: {
      settings: "Settings",
      settingsLead: "Your choices are saved to this account. You can change them any time.",
      close: "Close",
      logout: "Log Out",
      inbox: "Inbox",
      listingType: "Listing type",

      tabIndustry: "Industry",
      tabCommercial: "Commercial",
      tabLand: "Land",
      tabResidential: "Residential",
      tabProjects: "Projects",
      tabMatches: "My Matches",
      tabMeeting: "Meeting Hub",
      tabAnnounce: "Announcements",
      tabAnnounceShort: "Announce",
      tabAgents: "Agents",

      secLang: "Language",
      langZh: "中文",
      langEn: "English",
      langHint: "Buttons, labels and menus change language. Listing wording, area names and the original post stay as written.",

      secAlerts: "Match alerts",
      alertsOn: "Receive email alerts",
      alertsOnYes: "On",
      alertsOnNo: "Off",
      alertsFreq: "How often",
      alertsDaily: "Daily",
      alertsWeekly: "Weekly",
      alertsType: "Which deals",
      alertsRent: "Rent",
      alertsSale: "Sale",
      alertsBoth: "Both",
      alertsHintOn: "Today, the system can send at most one email per person per day (Malaysia time), when there are new matches. Daily keeps that. Weekly holds new matches and sends once on Monday. Turning this off stops the email; matches still appear in My Matches.",
      alertsHintOff: "Email alerts are off. New matches will still appear in My Matches.",
      alertsHintWeekly: "Weekly: pending matches are held and emailed once on Monday (Malaysia time).",

      secWaApp: "WhatsApp app",
      waAppLabel: "Open listings with",
      waUnset: "Not chosen yet",
      waAuto: "Auto",
      waApp: "WhatsApp",
      waBiz: "WhatsApp Business",
      waAppHint: "Asked once the first time you tap WhatsApp. You can change it here. On iPhone, Business copies the number so you can paste it in WhatsApp Business.",

      secSign: "WhatsApp signature",
      signName: "Your name",
      signRen: "REN number",
      signExtra: "Optional line",
      signExtraPh: "e.g. The Roof Realty",
      signPreview: "Message preview",
      signHint: "This is added at the end of the pre-filled WhatsApp message when you contact another agent.",

      secSort: "Default sort",
      sortNew: "Latest repost date",
      sortPa: "Price: low to high",
      sortPd: "Price: high to low",
      sortHint: "Used when you first open Industry, Commercial, Land or Residential. You can still change the sort on that page.",

      secFont: "Font size",
      fontStd: "Standard",
      fontLg: "Large",
      fontXl: "Extra large",
      fontHint: "Makes menus, buttons and cards easier to read on a phone.",

      save: "Save",
      saved: "Saved",
      saveFailed: "Could not save. Please try again.",

      searchPh: "Search area / project",
      filters: "Filters",
      all: "All",
      buy: "Buy",
      rent: "Rent",
      sale: "Sale",
      rentSale: "Rent & Sale",
      newest: "Newest",
      found: "listings found",
      latestRepost: "Latest Repost Date",
      firstPosted: "First posted",
      viewOriginal: "View original",
      landArea: "sf Land Area",
      floorLoad: "Floor Load",
      ceiling: "Ceiling",
      power: "Power",
      builtup: "Built-up",
      saleLbl: "Sale",
      rentLbl: "Rent",
      newBadge: "NEW",
      typDetached: "Detached",
      typSemi: "Semi-D",
      typTerrace: "Terrace",
      typCluster: "Cluster",
      typWarehouse: "Warehouse",
      typFactory: "Factory",
      typOther: "Other",
      typUnknown: "Unspecified",
      typDetachedF: "Detached factory",
      typSemiF: "Semi-D factory",
      typTerraceF: "Terrace factory",
      typClusterF: "Cluster factory",
      typWh: "Warehouse",
      typFac: "Factory",
      typOth: "Other",
      typUns: "Unspecified",
      freehold: "Freehold",
      leasehold: "Leasehold",
      light: "Light industry",
      medium: "Medium industry",
      heavy: "Heavy industry",
      listings: "listings",
      updated: "Updated",
      comingSoon: "Coming soon",
      comingSoonZh: "即将推出"
    },
    zh: {
      settings: "设定",
      settingsLead: "这些选择会记在你的账号里，随时可以再改。",
      close: "关闭",
      logout: "登出",
      inbox: "收件箱",
      listingType: "盘源类型",

      tabIndustry: "工业",
      tabCommercial: "商业",
      tabLand: "土地",
      tabResidential: "住宅",
      tabProjects: "新盘",
      tabMatches: "我的配对",
      tabMeeting: "会议中心",
      tabAnnounce: "公告",
      tabAnnounceShort: "公告",
      tabAgents: "成员",

      secLang: "语言",
      langZh: "中文",
      langEn: "English",
      langHint: "按钮、标签和选单会换成中文。盘源原文、地区名称和经纪人写的内容保持原样，不会翻译。",

      secAlerts: "配对提醒",
      alertsOn: "接收电邮提醒",
      alertsOnYes: "开",
      alertsOnNo: "关",
      alertsFreq: "频率",
      alertsDaily: "每天",
      alertsWeekly: "每周",
      alertsType: "类型",
      alertsRent: "出租",
      alertsSale: "出售",
      alertsBoth: "全部",
      alertsHintOn: "现在系统是每人每天最多一封配对电邮（马来西亚时间），有新配对才会寄。选「每天」就是维持这样。选「每周」会先收着，星期一一次寄出。关掉后不再寄电邮，配对仍会出现在「我的配对」。",
      alertsHintOff: "电邮提醒已关闭。新配对仍会出现在「我的配对」。",
      alertsHintWeekly: "每周：新配对会先收着，星期一（马来西亚时间）一次寄出。",

      secWaApp: "WhatsApp 应用",
      waAppLabel: "用哪个应用打开",
      waUnset: "尚未选择",
      waAuto: "自动",
      waApp: "WhatsApp",
      waBiz: "WhatsApp Business",
      waAppHint: "第一次按 WhatsApp 时会问一次，之后可以在这里改。iPhone 选 Business 时会复制号码，方便你到 WhatsApp Business 贴上。",

      secSign: "WhatsApp 署名",
      signName: "你的姓名",
      signRen: "REN 号码",
      signExtra: "附加一行（可选）",
      signExtraPh: "例如 The Roof Realty",
      signPreview: "讯息预览",
      signHint: "联络其他经纪人时，这段会加在预填 WhatsApp 讯息的最后。",

      secSort: "默认排序",
      sortNew: "最新重发日期",
      sortPa: "价格从低到高",
      sortPd: "价格从高到低",
      sortHint: "打开工业、商业、土地或住宅时先用这个排序。页面上还是可以再改。",

      secFont: "字体大小",
      fontStd: "标准",
      fontLg: "大",
      fontXl: "特大",
      fontHint: "选单、按钮和卡片会变大，在外面用手机看比较清楚。",

      save: "保存",
      saved: "已保存",
      saveFailed: "没有存到，请再试一次。",

      searchPh: "搜索地区 / 项目",
      filters: "筛选",
      all: "全部",
      buy: "买",
      rent: "租",
      sale: "卖",
      rentSale: "租售",
      newest: "最新重发",
      found: "个盘",
      latestRepost: "最近重发日期",
      firstPosted: "首发",
      viewOriginal: "看原文",
      landArea: "平方尺土地面积",
      floorLoad: "楼面荷载",
      ceiling: "楼高",
      power: "电量",
      builtup: "建筑面积",
      saleLbl: "卖",
      rentLbl: "租",
      newBadge: "新",
      typDetached: "独立",
      typSemi: "半独立",
      typTerrace: "排屋",
      typCluster: "组屋",
      typWarehouse: "仓库",
      typFactory: "厂房",
      typOther: "其他",
      typUnknown: "未注明",
      typDetachedF: "独立厂房",
      typSemiF: "半独立厂房",
      typTerraceF: "排屋厂房",
      typClusterF: "组屋厂房",
      typWh: "仓库",
      typFac: "厂房",
      typOth: "其他",
      typUns: "未注明",
      freehold: "永久地权",
      leasehold: "租地权",
      light: "轻工业",
      medium: "中工业",
      heavy: "重工业",
      listings: "个盘",
      updated: "更新",
      comingSoon: "即将推出",
      comingSoonZh: "即将推出"
    }
  };

  function t(lang, key) {
    lang = lang === "zh" ? "zh" : "en";
    return (STR[lang] && STR[lang][key]) || (STR.en && STR.en[key]) || key;
  }

  function applyAttrs(doc, lang) {
    if (!doc) return;
    doc.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(lang, key);
    });
    doc.querySelectorAll("[data-i18n-html]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-html");
      if (key) el.innerHTML = t(lang, key);
    });
    doc.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-placeholder");
      if (key) el.setAttribute("placeholder", t(lang, key));
    });
    doc.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-aria");
      if (key) el.setAttribute("aria-label", t(lang, key));
    });
    var sel = doc.querySelectorAll("option[data-i18n]");
    sel.forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(lang, key);
    });
  }

  root.TPG_I18N = { STR: STR, t: t, applyAttrs: applyAttrs };
})(typeof window !== "undefined" ? window : this);
