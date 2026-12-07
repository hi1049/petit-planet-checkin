"use strict";

const { languages, resolveLanguage, getLanguage, t, stateMessage } = PlanetI18n;
const game = document.getElementById("game");
const heading = document.getElementById("heading");
const selector = document.getElementById("language-select");
const title = document.getElementById("status-title");
const message = document.getElementById("status-message");
const lastChecked = document.getElementById("last-checked");
const checkedAt = document.getElementById("checked-at");
const checkButton = document.getElementById("check-now");
const pageButton = document.getElementById("open-page");
const pageError = document.getElementById("page-error");
const saveError = document.getElementById("save-error");
const marketCard = document.getElementById("market-card");
const marketTitle = document.getElementById("market-title");
const marketLink = document.getElementById("market-link");
const marketLinkLabel = document.getElementById("market-link-label");
const marketMessage = document.getElementById("market-status");
const marketItems = document.getElementById("market-items");
const marketReset = document.getElementById("market-reset");
const marketRetry = document.getElementById("market-retry");

const marketMessages = {
  loading: "marketLoading",
  ok: "",
  trends: "marketTrends",
  login: "marketLogin",
  role: "marketRole",
  empty: "marketEmpty",
  error: "marketError",
};

for (const [code, name] of Object.entries(languages)) {
  const option = new Option(name, code);
  option.lang = code;
  selector.add(option);
}

let language = resolveLanguage(chrome.i18n.getUILanguage());
let languageVersion = 0;
let pendingWrites = 0;
let languageWrite = Promise.resolve();
let state = null;
let phase = "loading";
let marketLanguage;
let marketRequest = 0;
let marketTimer;
let marketPoll;
const MARKET_POLL_MS = 15 * 60 * 1000;

function updateMarketCountdown(resetAt) {
  const remaining = resetAt - Date.now();
  if (remaining <= 0) {
    loadMarket();
    return;
  }
  const seconds = Math.ceil(remaining / 1000);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
  marketReset.textContent = t(language, "marketRemaining", { time });
  marketTimer = setTimeout(() => updateMarketCountdown(resetAt), remaining % 1000 || 1000);
}

function renderMarket(result) {
  const resetAt = Number.isFinite(result?.resetAt) ? result.resetAt : null;
  let status = Object.hasOwn(marketMessages, result?.status) ? result.status : "error";
  if (resetAt !== null && resetAt <= Date.now()) status = "error";

  marketItems.replaceChildren();
  if (status === "ok" || status === "trends") {
    const isTrend = status === "trends";
    const formatter = new Intl.NumberFormat(language, isTrend
      ? { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 2 }
      : {});
    for (const crop of Array.isArray(result.items) ? result.items : []) {
      if (typeof crop?.name !== "string" || !crop.name.trim()) continue;
      if (!isTrend && (!Number.isFinite(crop.price) || crop.price < 0)) continue;

      const row = document.createElement("li");
      row.className = "market-row";
      const name = document.createElement("span");
      name.className = "crop-name";
      name.textContent = crop.name;
      const value = document.createElement("span");
      if (isTrend) {
        value.className = "crop-trend";
        value.textContent = Number.isFinite(crop.change) ? formatter.format(crop.change / 100) : "—";
      } else {
        value.className = "crop-price";
        value.textContent = t(language, crop.price === 1 ? "marketCoin" : "marketCoins", { price: formatter.format(crop.price) });
      }
      row.append(name, value);
      marketItems.append(row);
    }
    if (!marketItems.childElementCount) status = "empty";
  }

  marketCard.dataset.status = status;
  marketTitle.textContent = t(language, "marketTitle");
  marketLink.href = "https://act.hoyoverse.com/planet/event/e20261204market-r3pqf8/?lang=" + language;
  marketLinkLabel.textContent = t(language, "marketLink");
  marketItems.hidden = !marketItems.childElementCount;
  marketMessage.hidden = status === "ok";
  marketMessage.textContent = t(language, marketMessages[status]);
  marketRetry.textContent = t(language, "marketRetry");
  marketRetry.hidden = ["loading", "ok", "trends"].includes(status);
  marketReset.hidden = true;
  if (["ok", "trends", "empty"].includes(status) && resetAt !== null) {
    const reset = new Date(resetAt);
    if (Number.isFinite(reset.getTime())) {
      const time = reset.toLocaleString(language, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      marketReset.title = t(language, "marketReset", { time });
      marketReset.hidden = false;
      updateMarketCountdown(resetAt);
      if (resetAt - Date.now() > MARKET_POLL_MS) {
        marketPoll = setTimeout(() => loadMarket(true), MARKET_POLL_MS);
      }
    }
  } else if (status === "ok" || status === "trends") {
    // Keep an open popup current even if this response includes no reset time.
    marketPoll = setTimeout(() => loadMarket(true), MARKET_POLL_MS);
  }
}

async function loadMarket(keepVisible = false) {
  const request = ++marketRequest;
  marketLanguage = language;
  clearTimeout(marketPoll);
  if (!keepVisible) {
    clearTimeout(marketTimer);
    renderMarket({ status: "loading" });
  }
  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: "getMarket", language });
  } catch {
    result = { status: "error" };
  }
  if (request === marketRequest) {
    clearTimeout(marketTimer);
    renderMarket(result);
  }
}

function render() {
  const tr = (key) => t(language, key);
  document.documentElement.lang = language;
  game.textContent = tr("game");
  heading.textContent = tr("heading");
  document.title = game.textContent + " · " + heading.textContent;
  selector.value = language;
  selector.setAttribute("aria-label", tr("languageLabel"));
  selector.title = tr("languageLabel");
  lastChecked.textContent = tr("lastChecked");
  checkButton.textContent = tr("checkNow");
  pageButton.textContent = tr(state?.status === "login" ? "loginButton" : "openPage");
  if (!pageError.hidden) pageError.textContent = tr("openError");
  if (!saveError.hidden) saveError.textContent = tr("saveError");

  if (phase === "ready") {
    document.body.dataset.status = state.status;
    title.textContent = tr(state.status + "Title");
    message.textContent = stateMessage(language, state);
  } else if (phase === "unavailable") {
    document.body.dataset.status = "error";
    title.textContent = tr("unavailableTitle");
    message.textContent = tr("unavailableMessage");
  } else {
    document.body.dataset.status = "pending";
    title.textContent = tr(phase);
    message.textContent = "";
  }

  checkedAt.removeAttribute("datetime");
  checkedAt.textContent = phase === "loading" ? "—" : tr("noCheck");
  if (Number.isFinite(state?.checkedAt)) {
    const date = new Date(state.checkedAt);
    if (Number.isFinite(date.getTime())) {
      checkedAt.dateTime = date.toISOString();
      checkedAt.textContent = date.toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
    }
  }
}

async function readLanguage() {
  const version = languageVersion;
  let stored = language;
  try {
    stored = await getLanguage();
  } catch {
    // Keep the current selection when the local preference is unavailable.
  }
  if (version === languageVersion && !pendingWrites) useLanguage(stored);
}

function useLanguage(next) {
  language = next;
  render();
  if (marketLanguage !== language) loadMarket();
}

selector.addEventListener("change", async () => {
  const choice = resolveLanguage(selector.value);
  const version = ++languageVersion;
  pendingWrites++;
  saveError.hidden = true;
  useLanguage(choice);

  // Preserve the order of rapid selections and let the UI update immediately.
  languageWrite = languageWrite.then(async () => {
    try {
      await chrome.storage.local.set({ language: choice });
    } catch {
      if (version === languageVersion) {
        saveError.hidden = false;
        render();
      }
    }
  });
  await languageWrite;
  pendingWrites--;
  if (!pendingWrites && saveError.hidden) readLanguage();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && Object.hasOwn(changes, "language") && !pendingWrites) {
    languageVersion++;
    readLanguage();
  }
});

async function refresh(type) {
  phase = type === "checkNow" ? "checking" : "loading";
  checkButton.disabled = true;
  render();
  try {
    if (type === "checkNow") await languageWrite;
    const result = await chrome.runtime.sendMessage({ type });
    if (!["idle", "success", "login", "action", "error"].includes(result?.status)) {
      throw new Error("Invalid check-in status");
    }
    state = result;
    phase = "ready";
  } catch {
    phase = "unavailable";
  } finally {
    render();
    checkButton.disabled = false;
  }
}

checkButton.addEventListener("click", () => refresh("checkNow"));
marketRetry.addEventListener("click", () => loadMarket());
pageButton.addEventListener("click", async () => {
  pageButton.disabled = true;
  pageError.hidden = true;
  try {
    await languageWrite;
    const result = await chrome.runtime.sendMessage({ type: "openPage" });
    if (result?.ok === false) throw new Error("Could not open page");
  } catch {
    pageError.hidden = false;
    render();
  } finally {
    pageButton.disabled = false;
  }
});

readLanguage();
refresh("getStatus");
