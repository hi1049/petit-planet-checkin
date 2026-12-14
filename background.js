"use strict";

importScripts("i18n.js", "market.js", "release.js");
const { getLanguage, t, stateMessage } = PlanetI18n;
const ACT_ID = "e202611201450041";
const API = "https://sg-act-public-api.hoyolab.com/event/luna/hyg/os/";
const PAGE = "https://act.hoyolab.com/planet/mx-community/signin/index.html" +
  "?hyl_presentation_style=fullscreen&hyl_auth_required=true&utm_source=hoyolab&utm_medium=tools" +
  "&bbs_theme=light&bbs_theme_device=1#/pages/index?act_id=" + ACT_ID + "&biz=planet";
const ALARM = "planet-check";
const NOTICE = "planet-attendance-help";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const EVENT_OFFSET = 8 * 60 * MINUTE;
let inFlight;
let displayQueue = Promise.resolve();
let scheduleQueue = Promise.resolve();

// The event day changes at midnight UTC+8. Allow a minute for the server rollover.
function eventDay(time) {
  return Math.floor((time + EVENT_OFFSET) / DAY);
}

function nextDailyCheck(time) {
  return (Math.floor((time + EVENT_OFFSET - MINUTE) / DAY) + 1) * DAY - EVENT_OFFSET + MINUTE;
}

function statusForPopup(state, nextCheckAt) {
  const dayEndsAt = (eventDay(state.checkedAt) + 1) * DAY - EVENT_OFFSET;
  if (dayEndsAt <= Date.now()) {
    return { status: "idle", messageKey: "newDay", checkedAt: state.checkedAt, nextCheckAt };
  }
  return { ...state, nextCheckAt, dayEndsAt };
}

class CheckIssue extends Error {
  constructor(status, messageKey, { code, detail, detailLanguage, pauseSubmissions = false } = {}) {
    super(messageKey);
    this.state = { status, messageKey };
    if (code !== undefined) this.state.params = { code };
    if (detail) Object.assign(this.state, { detail, detailLanguage });
    this.pauseSubmissions = pauseSubmissions;
  }
}

async function request(path, language) {
  const submit = path === "sign";
  const url = new URL(path, API);
  url.searchParams.set("lang", language);
  const options = {
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    headers: { "x-rpc-signgame": "hyg", "x-rpc-lang": language },
  };
  if (submit) {
    options.method = "POST";
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify({ act_id: ACT_ID });
  } else {
    url.searchParams.set("act_id", ACT_ID);
  }
  const response = await fetch(url, options);
  if (response.status === 401) throw new CheckIssue("login", "loginRequired");
  if (response.status === 403) throw new CheckIssue("action", "forbidden");
  if (!response.ok) throw new CheckIssue("error", "httpError", { code: response.status });
  const result = await response.json();
  if (!Number.isInteger(result?.retcode)) throw new Error("Unexpected response");
  if (result.retcode === -100 || result.retcode === 10001) throw new CheckIssue("login", "loginRequired");
  if (result.data?.gt_result?.is_risk || result.data?.is_risk) {
    throw new CheckIssue("action", "verify", { pauseSubmissions: submit });
  }
  // A concurrent check-in, including one from the official page, can return -5003.
  // Always confirm it with /info just like a successful submission.
  if (result.retcode === 0 || (submit && result.retcode === -5003)) return result.data;
  if (result.retcode === -1 || result.retcode === -1000500) {
    throw new CheckIssue("error", "systemError");
  }
  const detail = typeof result.message === "string" ? result.message.trim().slice(0, 160) : "";
  throw new CheckIssue("action", "businessError", { code: result.retcode, detail, detailLanguage: language });
}

async function isCheckedIn(language) {
  const data = await request("info", language);
  if (typeof data?.is_sign !== "boolean") throw new Error("Missing attendance status");
  return data.is_sign;
}

async function checkAttendance(hold, startedAt, attempt, language) {
  if (await isCheckedIn(language)) {
    return { status: "success", messageKey: "alreadyDone" };
  }
  if (!attempt.manual && hold?.day === eventDay(startedAt)) {
    attempt.held = true;
    throw new CheckIssue("action", "verify", { pauseSubmissions: true });
  }
  await request("sign", language);
  if (await isCheckedIn(language)) return { status: "success", messageKey: "done" };
  throw new CheckIssue("error", "unconfirmed");
}

// Versions through 1.0.1 cached Korean display text instead of message keys.
function readStoredState(state) {
  if (!state || state.messageKey) return state;
  const { status, checkedAt, message = "" } = state;
  const oldMessages = {
    "오늘 출석을 완료했습니다.": "done",
    "공식 출석 페이지에서 추가 인증을 완료해 주세요.": "verify",
    "HoYoLAB이 요청을 제한했습니다. 공식 출석 페이지에서 확인해 주세요.": "forbidden",
    "HoYoLAB 서버가 일시적으로 응답하지 않습니다. 잠시 후 다시 확인합니다.": "systemError",
    "출석 요청 후 서버에서 완료를 확인하지 못했습니다. 잠시 후 다시 확인합니다.": "unconfirmed",
  };
  const fallback = { success: "alreadyDone", login: "loginRequired", action: "actionRequired", error: "networkError" };
  const code = message.match(status === "action" ? /\((-?\d+)\)$/ : /HTTP (\d{3})/);
  if (code) return { status, checkedAt, messageKey: status === "action" ? "businessError" : "httpError", params: { code: code[1] } };
  const messageKey = Object.hasOwn(oldMessages, message) ? oldMessages[message] : fallback[status];
  return { status, checkedAt, messageKey };
}

function schedule(when) {
  // The repeating interval is a fallback if the worker stops mid-check.
  return chrome.alarms.create(ALARM, { when: Math.max(Date.now() + 1000, when), periodInMinutes: 15 });
}

async function restoreAlarm() {
  const [alarm, { nextCheckAt }] = await Promise.all([
    chrome.alarms.get(ALARM), chrome.storage.local.get("nextCheckAt"),
  ]);
  if (!Number.isFinite(nextCheckAt)) {
    if (!alarm) await schedule(Date.now() + MINUTE);
    return;
  }
  if (alarm?.scheduledTime === nextCheckAt) return;
  if (nextCheckAt <= Date.now() && alarm?.scheduledTime <= Date.now() + 1000) return;
  await schedule(nextCheckAt);
}

// Opening the login page can advance a retry while an automatic check finishes.
// Keep the stored time and the Chrome alarm in the same order.
function updateSchedule(task) {
  const pending = scheduleQueue.then(task);
  scheduleQueue = pending.catch(() => {});
  return pending;
}

async function saveSchedule(values) {
  await chrome.storage.local.set(values);
  try {
    await schedule(values.nextCheckAt);
  } catch {
    // A scheduling error must not discard a confirmed check-in.
    await restoreAlarm().catch(() => {});
  }
}

async function showStatus(previousStatus, languageOnly) {
  const [{ state: stored, notifiedDays = {} }, language] = await Promise.all([
    chrome.storage.local.get(["state", "notifiedDays"]), getLanguage(),
  ]);
  const state = readStoredState(stored);
  if (!state) return;
  const description = stateMessage(language, state);
  const badges = {
    idle: ["", "#585575"],
    success: ["✓", "#32735D"], login: ["IN", "#905215"],
    action: ["!", "#905215"], error: ["?", "#A23D3D"],
  };
  const [text, color] = badges[state.status];
  await Promise.all([
    chrome.action.setBadgeText({ text }),
    chrome.action.setBadgeBackgroundColor({ color }),
    chrome.action.setTitle({ title: t(language, "game") + " · " + description }),
  ]);
  if (state.status !== "login" && state.status !== "action") {
    await chrome.notifications.clear(NOTICE);
    return;
  }
  const title = t(language, state.status === "login" ? "loginNotice" : "actionNotice");
  const message = description + " " + t(language, "noticeHint");
  if (languageOnly) {
    await chrome.notifications.update(NOTICE, { title, message });
    return;
  }
  const day = eventDay(state.checkedAt);
  if (notifiedDays[state.status] === day) {
    if (previousStatus === state.status) await chrome.notifications.update(NOTICE, { title, message });
    else await chrome.notifications.clear(NOTICE);
    return;
  }
  await chrome.notifications.create(NOTICE, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon128.png"),
    title, message,
  });
  await chrome.storage.local.set({ notifiedDays: { ...notifiedDays, [state.status]: day } });
}

function refreshDisplay(previousStatus, languageOnly = false) {
  // Serialize a language change with any check that is also updating the notification.
  displayQueue = displayQueue.then(() => showStatus(previousStatus, languageOnly)).catch(() => {});
  return displayQueue;
}

async function performCheck(attempt) {
  const [{ hold, state: previous }, language] = await Promise.all([
    chrome.storage.local.get(["hold", "state"]), getLanguage(),
  ]);
  const startedAt = Date.now();
  let result;
  let nextHold = null;
  try {
    result = await checkAttendance(hold, startedAt, attempt, language);
  } catch (error) {
    result = error instanceof CheckIssue
      ? error.state
      : { status: "error", messageKey: "networkError" };
    if (error instanceof CheckIssue && error.pauseSubmissions) {
      nextHold = { day: eventDay(startedAt) };
    } else if (result.status !== "login" && hold?.day === eventDay(startedAt)) {
      nextHold = hold;
    }
  }
  const checkedAt = Date.now();
  // A reply crossing the daily reset may describe the previous day.
  const state = eventDay(startedAt) === eventDay(checkedAt)
    ? { ...result, checkedAt }
    : { status: "idle", messageKey: "newDay", checkedAt };
  const retryMinutes = { login: 5, error: 15, action: 30 };
  let nextCheckAt = nextDailyCheck(startedAt);
  if (state.status in retryMinutes) {
    nextCheckAt = Math.min(nextCheckAt, state.checkedAt + retryMinutes[state.status] * MINUTE);
  }
  await updateSchedule(() => saveSchedule({ state, nextCheckAt, hold: nextHold }));
  // Chrome or the OS can disable notifications independently of check-in.
  await refreshDisplay(previous?.status);
  return statusForPopup(state, nextCheckAt);
}

function check(manual = false) {
  if (!inFlight) {
    const attempt = { manual, held: false };
    attempt.promise = performCheck(attempt).finally(() => { inFlight = undefined; });
    inFlight = attempt;
  } else if (manual) {
    if (inFlight.held) return inFlight.promise.then(() => check(true));
    inFlight.manual = true;
  }
  return inFlight.promise;
}

async function getStatus() {
  const { state, nextCheckAt } = await chrome.storage.local.get(["state", "nextCheckAt"]);
  if (inFlight) return inFlight.promise;
  if (!state || !Number.isFinite(state.checkedAt) || !Number.isFinite(nextCheckAt) ||
      Date.now() >= nextCheckAt || nextCheckAt > nextDailyCheck(Date.now())) return check();
  return statusForPopup(readStoredState(state), nextCheckAt);
}

async function openPage() {
  const url = new URL(PAGE);
  url.searchParams.set("lang", await getLanguage());
  await chrome.tabs.create({ url: url.href });
  await updateSchedule(async () => {
    const { state, nextCheckAt } = await chrome.storage.local.get(["state", "nextCheckAt"]);
    if (state?.status !== "login" && state?.status !== "action") return;
    const retryAt = Date.now() + MINUTE;
    if (!Number.isFinite(nextCheckAt) || retryAt < nextCheckAt) {
      await saveSchedule({ nextCheckAt: retryAt });
    }
  });
  return { ok: true };
}

chrome.runtime.onInstalled.addListener(() => { void check(); });
chrome.runtime.onStartup.addListener(() => { void check(); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.language) void refreshDisplay(undefined, true);
});
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) void check(); });
chrome.notifications.onClicked.addListener(id => {
  if (id === NOTICE) void openPage().then(() => chrome.notifications.clear(id));
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message?.type === "getRelease") {
    PlanetRelease.get().then(respond, () => respond(null));
    return true;
  }
  if (message?.type === "getMarket" || message?.type === "getMarketOffers") {
    const language = PlanetI18n.resolveLanguage(message.language);
    const request = message.type === "getMarket"
      ? PlanetMarket.get(language)
      : PlanetMarket.getOffers(language, message.itemIds, message.ownUid, message.excludedByCrop);
    request.then(respond, () => respond({ status: "error" }));
    return true;
  }
  let task;
  switch (message?.type) {
    case "getStatus": task = getStatus(); break;
    case "checkNow": task = check(true); break;
    case "openPage": task = openPage(); break;
    default: return;
  }
  // Older, already-open extension pages consume the display string directly.
  if (message.type !== "openPage") {
    task = task.then(async state => ({ ...state, message: stateMessage(await getLanguage(), state) }));
  }
  task.then(respond, () => respond(message.type === "openPage" ? { ok: false } :
    { status: "error", messageKey: "unavailableMessage", checkedAt: Date.now() }));
  return true;
});
// A transient failure while resuming the worker must not block future checks.
void updateSchedule(restoreAlarm).catch(() => {});
