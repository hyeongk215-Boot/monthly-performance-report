// 공통 유틸 함수 모음 (자금집행 docs/js/common.js 구조를 재사용 + 기간 집계 헬퍼 추가)

// ===== Supabase 클라이언트 =====
window.getSupabaseClient = function () {
  var cfg = window.APP_CONFIG;
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
  if (!window._supabaseClient) {
    window._supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }
  return window._supabaseClient;
};

window.MIN_YEARMONTH = "2024-01";

window.generateYearMonths = function (back, forward) {
  back = back == null ? 36 : back;
  forward = forward == null ? 1 : forward;
  var now = new Date();
  var list = [];
  for (var i = -back; i <= forward; i++) {
    var d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    var ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    if (ym < window.MIN_YEARMONTH) continue;
    list.push(ym);
  }
  return list.reverse();
};

window.defaultYearMonth = function () {
  var now = new Date();
  var d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  var ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  return ym < window.MIN_YEARMONTH ? window.MIN_YEARMONTH : ym;
};

// ===== 법인 라벨 =====
function findByKo(list, koValue) {
  for (var i = 0; i < list.length; i++) {
    if (list[i].ko === koValue) return list[i];
  }
  return null;
}
// ko값은 DB에 그대로 저장되는 키라서 바꿀 수 없습니다. 화면 표기만 다르게 하고 싶으면
// config.js 항목에 koLabel을 넣습니다 (예: DB는 "충칭", 본사 양식 표기는 "중경").
function pickLabel(item, lang) {
  lang = lang || getLang();
  if (lang === "ko" && item.koLabel) return item.koLabel;
  return item[lang] || item.koLabel || item.ko;
}
window.corpLabel = function (koValue, lang) {
  var item = findByKo(window.APP_CONFIG.CORPORATIONS, koValue);
  if (!item) return koValue;
  return pickLabel(item, lang);
};
window.officeLabel = function (koValue, lang) {
  var item = findByKo(window.APP_CONFIG.OFFICES, koValue);
  if (!item) return koValue;
  return pickLabel(item, lang);
};

// ===== 숫자 표기 (본사 제출 양식 기준) =====
// 금액    : 소수점 2자리 #,##0.00, 음수는 빨강 괄호 "(1,234.00)", 셀은 오른쪽 정렬.
// 비율(%) : 소수점 2자리, 음수는 빨강, 셀은 가운데 정렬.
// 인원수  : 금액이 아니므로 소수점 없이 정수(fmtCount).
// 반환값에 <span class="neg">가 섞일 수 있으므로 innerHTML로 넣어야 합니다
// (textContent로 넣으면 태그가 글자 그대로 보입니다).
// 엑셀 출력은 app-admin.js가 셀 값을 원시 숫자로 되돌리고 같은 서식을
// mso-number-format으로 입히므로, 받는 쪽에서 합계·수식을 그대로 쓸 수 있습니다.
window.fmtMoney = function (n) {
  var num = Number(n);
  if (n === null || n === undefined || n === "" || isNaN(num)) return t("noData");
  var text = Math.abs(num).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // 반올림해서 0.00이 되는 음수는 괄호를 씌우지 않습니다("(0.00)"은 손실처럼 보입니다).
  return num < 0 && Number(text.replace(/,/g, "")) > 0 ? '<span class="neg">(' + text + ')</span>' : text;
};
window.fmtPercent = function (n) {
  var num = Number(n);
  if (n === null || n === undefined || n === "" || isNaN(num)) return t("noData");
  var text = Math.abs(num).toFixed(2) + "%";
  return Number(text.slice(0, -1)) > 0 && num < 0 ? '<span class="neg">-' + text + "</span>" : text;
};
// 인원수처럼 소수점이 의미 없는 값. 금액 서식(2자리)을 쓰면 "4.00명"처럼 보입니다.
window.fmtCount = function (n) {
  var num = Number(n);
  if (n === null || n === undefined || n === "" || isNaN(num)) return t("noData");
  var rounded = Math.round(num);
  var text = Math.abs(rounded).toLocaleString("en-US");
  return rounded < 0 ? '<span class="neg">(' + text + ')</span>' : text;
};
// 차트 라벨/툴팁용. ECharts·Chart.js는 HTML 태그를 해석하지 않으므로 태그 없는 값을 씁니다.
window.fmtMoneyPlain = function (n) {
  var num = Number(n);
  if (n === null || n === undefined || n === "" || isNaN(num)) return t("noData");
  return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// ===== 세션 컨텍스트 =====
window.saveContext = function (ctx) {
  sessionStorage.setItem("perfContext", JSON.stringify(ctx));
};
window.loadContext = function () {
  var raw = sessionStorage.getItem("perfContext");
  return raw ? JSON.parse(raw) : null;
};
window.clearContext = function () {
  sessionStorage.removeItem("perfContext");
};

window.downloadWorkbook = function (wb, filename) {
  XLSX.writeFile(wb, filename);
};

// ===== 재무지표 분석(insights.html) 열람 권한 =====
// 이 화면은 본사 전용입니다. 관리자(system_admin)와 본사 회계(finance) 접근키만 열람할 수 있고,
// 지점 접근키(branch_*)는 메뉴 자체가 보이지 않습니다. 서버의 get_ga_breakdown()에도 같은
// 검사가 들어 있어서, 주소를 직접 입력해도 데이터는 내려가지 않습니다.
window.INSIGHTS_ROLES = ["system_admin", "finance"];
window.canViewInsights = function (ctx) {
  ctx = ctx || window.loadContext();
  return !!(ctx && window.INSIGHTS_ROLES.indexOf(ctx.role) !== -1);
};
document.addEventListener("DOMContentLoaded", function () {
  if (window.canViewInsights()) return;
  document.querySelectorAll('[data-nav="insights"]').forEach(function (el) {
    el.style.display = "none";
  });
});

// ===== 기간(월/분기/연) 집계 헬퍼 =====
// "YYYY-MM" -> 분기 라벨 "YYYY-Qn" 또는 연 라벨 "YYYY"
window.periodLabel = function (yearmonth, unit) {
  if (unit === "month") return yearmonth;
  var parts = yearmonth.split("-");
  var year = parts[0], month = Number(parts[1]);
  if (unit === "quarter") return year + "-Q" + Math.ceil(month / 3);
  return year; // "year"
};

// 흐름지표(매출/영업이익/순이익 등): 같은 기간에 속한 월들의 값을 합산
window.aggregateFlowSeries = function (series, unit, valueKeys) {
  if (unit === "month") return series;
  var groups = {};
  var order = [];
  series.forEach(function (row) {
    var label = window.periodLabel(row.yearmonth, unit);
    if (!groups[label]) {
      groups[label] = { yearmonth: label };
      valueKeys.forEach(function (k) { groups[label][k] = 0; });
      order.push(label);
    }
    valueKeys.forEach(function (k) { groups[label][k] += Number(row[k]) || 0; });
  });
  return order.map(function (label) { return groups[label]; });
};

// 저량지표(부채비율/유동비율/잔액 등): 같은 기간의 마지막(가장 최근) 월 값만 사용
window.aggregateStockSeries = function (series, unit, valueKeys) {
  if (unit === "month") return series;
  var groups = {};
  var order = [];
  series.forEach(function (row) {
    var label = window.periodLabel(row.yearmonth, unit);
    if (!groups[label]) order.push(label);
    groups[label] = { yearmonth: label };
    valueKeys.forEach(function (k) { groups[label][k] = row[k]; });
  });
  return order.map(function (label) { return groups[label]; });
};

// ===== 테마(라이트/다크) 토글 =====
// 깜빡임을 막기 위해 <head>의 인라인 스크립트가 data-theme를 먼저 설정하고, 여기서는
// 사이드바의 #themeToggle 버튼에 아이콘과 클릭 동작만 붙입니다.
(function () {
  var MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';

  window.isDarkTheme = function () {
    return document.documentElement.getAttribute("data-theme") === "dark";
  };
  window.applyTheme = function (dark) {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    localStorage.setItem("erpTheme", dark ? "dark" : "light");
    var btn = document.getElementById("themeToggle");
    if (btn) btn.innerHTML = dark ? SUN : MOON;
    document.dispatchEvent(new CustomEvent("themechange", { detail: { dark: dark } }));
  };

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    btn.innerHTML = window.isDarkTheme() ? SUN : MOON;
    btn.addEventListener("click", function () { window.applyTheme(!window.isDarkTheme()); });
  });
})();

// ===== ERP 공통 접근키 세션 (5개 저장소의 common.js에 같은 내용이 들어 있습니다) =====
// 대시보드와 모듈은 같은 도메인이라 sessionStorage를 공유합니다. 탭/브라우저를 닫으면 사라집니다.
//   dashboardContext : 대시보드 로그인 키 (일반 접근키 칸에 자동 입력)
//   erpAdminSession  : 관리자 권한으로 서버 확인을 통과한 키만 저장 (관리자 접근키 칸에 자동 입력)
// 마지막 조작 후 IDLE_MINUTES 분이 지나면 전부 지우고 대시보드로 보냅니다.
(function () {
  var IDLE_MINUTES = 60;
  var DASHBOARD_URL = "https://hyeongk215-boot.github.io/monthly-management-system/";
  var ACTIVITY_KEY = "erpLastActivity";
  var ADMIN_KEY = "erpAdminSession";
  var SESSION_KEYS = ["dashboardContext", ADMIN_KEY, "acctContext", "bgtContext", "fundContext", "perfContext"];

  function readJson(name) {
    try { return JSON.parse(sessionStorage.getItem(name)); } catch (e) { return null; }
  }
  function hasSession() {
    return SESSION_KEYS.some(function (k) { return sessionStorage.getItem(k) !== null; });
  }
  function clearSession() {
    SESSION_KEYS.forEach(function (k) { sessionStorage.removeItem(k); });
    sessionStorage.removeItem(ACTIVITY_KEY);
  }
  function isAdminRole(role) { return role === "system_admin" || role === "finance"; }

  // 잠금 시간이 지났으면 키를 지우고 대시보드로 이동합니다. 잠갔으면 true.
  function lockIfIdle() {
    if (!hasSession()) return false;
    var last = Number(sessionStorage.getItem(ACTIVITY_KEY));
    if (!last || Date.now() - last < IDLE_MINUTES * 60 * 1000) return false;
    clearSession();
    window.location.replace(DASHBOARD_URL);
    return true;
  }
  function touch() {
    // 절전 후 첫 클릭이 만료된 세션을 되살리지 않도록 만료 여부를 먼저 확인합니다.
    if (!lockIfIdle()) sessionStorage.setItem(ACTIVITY_KEY, String(Date.now()));
  }

  window.erpSession = { clear: clearSession };

  // 화면별 스크립트가 세션을 읽기 전에 먼저 검사합니다(common.js가 먼저 로드됨).
  touch();
  ["pointerdown", "keydown", "wheel"].forEach(function (type) {
    document.addEventListener(type, touch, { capture: true, passive: true });
  });
  setInterval(lockIfIdle, 30 * 1000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) lockIfIdle(); });

  // 로그아웃/잠금 뒤 "뒤로 가기"로 이전 화면이 메모리에서 되살아나는 것을 막습니다.
  var hadSession = false;
  window.addEventListener("pagehide", function () { hadSession = hadSession || hasSession(); });
  document.addEventListener("DOMContentLoaded", function () { hadSession = hasSession(); });
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && hadSession && !hasSession()) window.location.reload();
  });

  document.addEventListener("DOMContentLoaded", function () {
    var dash = readJson("dashboardContext");
    var dashKey = (dash && dash.accessKey) || "";

    var accessInput = document.getElementById("accessKey");
    if (accessInput && dashKey) accessInput.value = dashKey;

    var adminInput = document.getElementById("adminKey");
    if (!adminInput) return;
    var admin = readJson(ADMIN_KEY);
    if (admin && admin.accessKey) adminInput.value = admin.accessKey;
    else if (dashKey && dash.info && isAdminRole(dash.info.role)) adminInput.value = dashKey;

    // 직접 입력한 키는 서버가 관리자 권한으로 확인한 경우에만 세션에 저장합니다.
    adminInput.addEventListener("change", function () {
      var key = adminInput.value;
      var client = window.getSupabaseClient();
      if (!key || !client) return;
      client.rpc("verify_access_key", { p_key: key }).then(function (res) {
        var info = !res.error && res.data && res.data[0];
        if (info && isAdminRole(info.role)) {
          sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ accessKey: key }));
        }
      }, function () { /* 저장만 건너뜁니다. 화면 조회 자체의 오류는 각 화면이 안내합니다. */ });
    });
  });
})();
