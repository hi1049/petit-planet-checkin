"use strict";

const { languages, resolveLanguage, getLanguage, t, stateMessage, cropName } = PlanetI18n;
const game = document.getElementById("game");
const heading = document.getElementById("heading");
const selector = document.getElementById("language-select");
const title = document.getElementById("status-title");
const message = document.getElementById("status-message");
const lastChecked = document.getElementById("last-checked");
const checkedAt = document.getElementById("checked-at");
const nextCheck = document.getElementById("next-check");
const nextCheckAt = document.getElementById("next-check-at");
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
const offerRefresh = document.getElementById("market-offer-refresh");
const offerStatus = document.getElementById("market-offer-status");
const offerCode = document.getElementById("market-offer-code");
const githubLink = document.getElementById("github-link");
const installedVersion = document.getElementById("installed-version");
const updateLink = document.getElementById("update-link");
const updateLabel = document.getElementById("update-label");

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
let releaseInfo;
let languageVersion = 0;
let pendingWrites = 0;
let languageWrite = Promise.resolve();
let state = null;
let phase = "loading";
let statusTimer;
let marketView = { status: "loading", rows: [] };
let marketRequest = 0;
let marketTimer;
let marketPoll;
let offerContext;
const MARKET_POLL_MS = 15 * 60 * 1000;
const FIRST_RETRY_MS = 15 * 1000;
let marketRetryMs = FIRST_RETRY_MS;

function renderCountdown(remaining) {
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
  marketReset.textContent = t(language, "marketRemaining", { time });
}

function updateMarketCountdown(resetAt) {
  const remaining = resetAt - Date.now();
  if (remaining <= 0) {
    loadMarket();
    return;
  }
  renderCountdown(remaining);
  marketTimer = setTimeout(() => updateMarketCountdown(resetAt), remaining % 1000 || 1000);
}

function priceText(price) {
  return t(language, price === 1 ? "marketCoin" : "marketCoins", {
    price: new Intl.NumberFormat(language).format(price),
  });
}

function clearManualCode() {
  offerCode.value = "";
  offerCode.hidden = true;
}

function offersAreCurrent(context) {
  if (!context || context !== offerContext || context.request !== marketRequest) return false;
  if (Date.now() < context.expiresAt) return true;
  // Timers can fire late after the PC wakes up. Only current listings may be copied.
  loadMarket();
  return false;
}

// The popup usually closes while the player tries a visit in the game. Only
// remember attempted UIDs for this character and market period, never the code.
async function readVisitHistory(market) {
  if (!market?.ownUid || !Array.isArray(market.items)) return {};
  try {
    const keys = market.items.map(crop => "marketVisits." + crop.id);
    return await chrome.storage.session.get(keys);
  } catch {
    return {};
  }
}

async function rememberVisit(context, cell, uid) {
  cell.attempted.add(uid);
  if (!context.ownUid) return;
  try {
    await chrome.storage.session.set({
      ["marketVisits." + cell.id]: {
        owner: context.ownUid, until: context.resetAt, uids: [...cell.attempted],
      },
    });
  } catch {
    // The in-memory set still works for the current popup.
  }
}

function renderOfferStatus() {
  const feedback = offerContext?.feedback;
  offerStatus.textContent = feedback ? t(language, feedback.key, { name: feedback.cell?.name }) : "";
}

async function copyOffer(context, cell, offer) {
  if (cell.offer !== offer || !offersAreCurrent(context)) return;
  const click = ++context.copyVersion;
  clearManualCode();
  void rememberVisit(context, cell, offer.uid);
  let copied = false;
  try {
    await navigator.clipboard.writeText(offer.code);
    copied = true;
  } catch {
    // A read-only selection also works when clipboard access is blocked.
  }
  if (click !== context.copyVersion || cell.offer !== offer || !offersAreCurrent(context)) return;
  context.feedback = { key: copied ? "offerCopied" : "offerCopyError", cell };
  renderOfferStatus();
  if (!copied) {
    offerCode.value = offer.code;
    offerCode.hidden = false;
    offerCode.focus();
    offerCode.select();
  }
}

function renderOffer(context, cell, offer = { status: "error" }) {
  cell.offer = offer;
  const available = offer?.status === "ok" && Number.isFinite(offer.price) && offer.price >= 0
    && /^[1-9]\d*$/.test(offer.uid)
    && typeof offer.code === "string" && offer.code.trim().length > 0;
  cell.status = offer?.status === "ok" && !available ? "error" : (offer?.status || "error");
  cell.uid = available ? String(offer.uid) : null;
  const tile = document.createElement(available ? "button" : "div");
  const label = document.createElement("span");
  label.className = "offer-label";
  label.textContent = t(language, "offerLabel", { name: cell.name });
  const value = document.createElement("span");
  if (available) {
    const price = priceText(offer.price);
    tile.type = "button";
    tile.className = "offer-button";
    const tooltip = document.createElement("span");
    tooltip.className = "offer-uid";
    tooltip.setAttribute("aria-hidden", "true");
    tooltip.textContent = "UID " + cell.uid;
    tooltip.dataset.hint = t(language, "offerHint");
    let description = t(language, "offerCopy", { name: cell.name, price });
    value.className = "crop-price";
    value.textContent = price;
    const amount = document.createElement("span");
    amount.className = "offer-amount";
    amount.append(value);
    if (Number.isFinite(cell.personalPrice) && offer.price !== cell.personalPrice) {
      const formatter = new Intl.NumberFormat(language, { signDisplay: "always" });
      const delta = formatter.format(offer.price - cell.personalPrice);
      const comparison = document.createElement("span");
      comparison.className = "offer-delta";
      comparison.classList.toggle("lower", offer.price < cell.personalPrice);
      comparison.textContent = delta;
      amount.append(comparison);
      description += " " + t(language, "offerDelta", { delta });
    }
    tile.setAttribute("aria-label", tooltip.textContent + " · " + description);
    tile.append(label, amount, tooltip);
    tile.addEventListener("click", () => copyOffer(context, cell, offer));
  } else {
    tile.className = "offer-placeholder";
    value.className = "offer-state";
    const key = { loading: "offerLoading", empty: "offerEmpty", exhausted: "offerExhausted" }[offer?.status] || "offerError";
    value.textContent = t(language, key);
    tile.append(label, value);
  }
  cell.element.replaceChildren(tile);
}

function refreshOffers() {
  const context = offerContext;
  if (offerRefresh.disabled || !offersAreCurrent(context)) return;
  for (const cell of context.cells) {
    if (cell.uid) cell.excluded.add(cell.uid);
    for (const uid of cell.attempted) cell.excluded.add(uid);
  }
  loadOffers();
}

async function loadOffers(retryCells) {
  const context = offerContext;
  if (offerRefresh.disabled || !offersAreCurrent(context)) return;
  clearTimeout(context.retryTimer);
  const cells = retryCells || context.cells;
  offerRefresh.disabled = true;
  if (!retryCells) {
    context.retryMs = FIRST_RETRY_MS;
    context.copyVersion++;
    context.feedback = null;
    renderOfferStatus();
    clearManualCode();
  }
  for (const cell of cells) renderOffer(context, cell, { status: "loading" });
  const copyVersion = context.copyVersion;

  async function fetchCells(batch) {
    let result;
    try {
      result = await chrome.runtime.sendMessage({
        type: "getMarketOffers", language: context.requestLanguage,
        itemIds: batch.map((cell) => cell.id), ownUid: context.ownUid,
        excludedByCrop: Object.fromEntries(batch.map(cell => [cell.id, [...cell.excluded]])),
      });
    } catch {
      result = { status: "error" };
    }
    if (!offersAreCurrent(context)) return;
    const offers = new Map();
    if (result?.status === "ok" && Array.isArray(result.items)) {
      for (const item of result.items) if (item?.id != null) offers.set(String(item.id), item);
    }
    for (const cell of batch) {
      const offer = result?.status === "ok" ? offers.get(cell.id) : result;
      renderOffer(context, cell, offer);
    }
  }
  // The fallback batch needs just one My Posts lookup when the player UID is missing.
  if (context.ownUid && cells.length <= 20) {
    await Promise.all(cells.map((cell) => fetchCells([cell])));
  } else {
    await fetchCells(cells);
  }
  if (!offersAreCurrent(context)) return;
  offerRefresh.disabled = false;
  const access = context.cells.find((cell) => cell.status === "login" || cell.status === "role");
  if (access && copyVersion === context.copyVersion && offerCode.hidden) {
    context.feedback = { key: marketMessages[access.status] };
    renderOfferStatus();
  }
  const failed = cells.filter((cell) => cell.status === "error");
  if (failed.length && Date.now() + context.retryMs < context.expiresAt) {
    context.retryTimer = setTimeout(() => {
      if (offersAreCurrent(context)) loadOffers(failed);
    }, context.retryMs);
    context.retryMs = Math.min(context.retryMs * 2, MARKET_POLL_MS);
  }
}

// Rendering a new language must never start a fetch, clear the selection
// history or reschedule a retry. The market response owns those lifetimes.
function renderMarketText() {
  const { status, resetAt, rows } = marketView;
  const isTrend = status === "trends";
  const percent = isTrend && new Intl.NumberFormat(language, {
    style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 2,
  });
  for (const cell of rows) {
    const { crop } = cell;
    cell.name = cropName(language, crop.name);
    cell.nameElement.textContent = cell.name;
    cell.valueElement.textContent = isTrend
      ? (Number.isFinite(crop.change) ? percent.format(crop.change / 100) : "—")
      : priceText(crop.price);
    if (cell.offer) renderOffer(offerContext, cell, cell.offer);
  }
  offerRefresh.title = t(language, "offerRefresh");
  offerRefresh.setAttribute("aria-label", offerRefresh.title);
  offerCode.setAttribute("aria-label", t(language, "offerCodeLabel"));
  renderOfferStatus();
  marketTitle.textContent = t(language, "marketTitle");
  marketLink.href = "https://act.hoyoverse.com/planet/event/e20261204market-r3pqf8/?lang=" + language;
  marketLinkLabel.textContent = t(language, "marketLink");
  marketMessage.textContent = t(language, marketMessages[status]);
  marketRetry.textContent = t(language, "marketRetry");
  if (!marketReset.hidden && Number.isFinite(resetAt)) {
    const time = new Date(resetAt).toLocaleString(language, {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });
    marketReset.title = t(language, "marketReset", { time });
    renderCountdown(resetAt - Date.now());
  }
}

function renderMarket(result, history = {}, requestLanguage = language) {
  const resetAt = Number.isFinite(result?.resetAt) ? result.resetAt : null;
  let status = Object.hasOwn(marketMessages, result?.status) ? result.status : "error";
  if (resetAt !== null && resetAt <= Date.now()) status = "empty";

  clearTimeout(offerContext?.retryTimer);
  offerContext = null;
  offerRefresh.hidden = true;
  offerRefresh.disabled = false;
  clearManualCode();
  marketItems.replaceChildren();
  const rows = [];
  if (status === "ok" || status === "trends") {
    const isTrend = status === "trends";
    const cells = [];
    for (const crop of Array.isArray(result.items) ? result.items : []) {
      if (typeof crop?.name !== "string" || !crop.name.trim()) continue;
      if (!isTrend && (!Number.isFinite(crop.price) || crop.price < 0)) continue;

      const row = document.createElement("li");
      row.className = "market-row";
      const quote = document.createElement("div");
      quote.className = "crop-quote";
      const name = document.createElement("span");
      name.className = "crop-name";
      const value = document.createElement("span");
      value.className = isTrend ? "crop-trend" : "crop-price";
      quote.append(name, value);
      row.append(quote);
      const id = String(crop.id ?? "");
      const cell = { id, crop, nameElement: name, valueElement: value, personalPrice: isTrend ? null : crop.price };
      rows.push(cell);
      if (/^[1-9]\d*$/.test(id)) {
        cell.element = document.createElement("div");
        cell.element.className = "market-offer";
        row.append(cell.element);
        const previous = history["marketVisits." + id];
        const samePeriod = previous?.owner === result.ownUid && previous?.until > Date.now();
        cell.attempted = new Set(samePeriod && Array.isArray(previous.uids) ? previous.uids : []);
        cell.excluded = new Set();
        cells.push(cell);
      }
      marketItems.append(row);
    }
    if (cells.length) {
      const expiresAt = Math.min(resetAt ?? Infinity, Date.now() + MARKET_POLL_MS);
      offerContext = {
        cells, ownUid: result.ownUid, resetAt: resetAt ?? expiresAt, expiresAt,
        request: marketRequest, requestLanguage, copyVersion: 0, retryMs: FIRST_RETRY_MS,
      };
      offerRefresh.hidden = false;
    }
    if (!marketItems.childElementCount) status = "empty";
  }

  marketView = { status, resetAt, rows };
  marketCard.dataset.status = status;
  marketItems.hidden = !marketItems.childElementCount;
  marketMessage.hidden = status === "ok";
  marketRetry.hidden = ["loading", "ok", "trends"].includes(status);
  marketReset.hidden = true;
  if (status === "ok" || status === "trends") marketRetryMs = FIRST_RETRY_MS;
  if (["ok", "trends", "empty"].includes(status) && resetAt !== null && resetAt > Date.now()) {
    const reset = new Date(resetAt);
    if (Number.isFinite(reset.getTime())) {
      marketReset.hidden = false;
      updateMarketCountdown(resetAt);
      if (resetAt - Date.now() > MARKET_POLL_MS) {
        marketPoll = setTimeout(() => loadMarket(true), MARKET_POLL_MS);
      }
    }
  } else if (status === "ok" || status === "trends") {
    // Keep an open popup current even if this response includes no reset time.
    marketPoll = setTimeout(() => loadMarket(true), MARKET_POLL_MS);
  } else if (status === "empty" || status === "error") {
    // The server may still be publishing a new batch at the reset boundary.
    marketPoll = setTimeout(() => loadMarket(true), marketRetryMs);
    marketRetryMs = Math.min(marketRetryMs * 2, MARKET_POLL_MS);
  }
  renderMarketText();
  if (offerContext) loadOffers();
}

async function loadMarket(keepVisible = false) {
  const request = ++marketRequest;
  const requestLanguage = language;
  clearTimeout(marketPoll);
  clearTimeout(offerContext?.retryTimer);
  if (!keepVisible) marketRetryMs = FIRST_RETRY_MS;
  if (!keepVisible || (offerContext && Date.now() >= offerContext.expiresAt)) {
    clearTimeout(marketTimer);
    renderMarket({ status: "loading" });
  }
  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: "getMarket", language: requestLanguage });
  } catch {
    result = { status: "error" };
  }
  const history = await readVisitHistory(result);
  if (request === marketRequest) {
    clearTimeout(marketTimer);
    renderMarket(result, history, requestLanguage);
  }
}

function displayTime(element, timestamp, fallback = "") {
  const date = new Date(timestamp);
  if (!Number.isFinite(timestamp) || !Number.isFinite(date.getTime())) {
    element.removeAttribute("datetime");
    element.textContent = fallback;
    return;
  }
  element.dateTime = date.toISOString();
  element.textContent = date.toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
}

function renderRelease() {
  installedVersion.title = t(language, "installedVersion");
  if (releaseInfo) {
    const key = releaseInfo.newer ? "updateAvailable" : "latestRelease";
    updateLabel.textContent = t(language, key, { version: releaseInfo.version });
  }
}

async function loadRelease() {
  try {
    installedVersion.textContent = "v" + chrome.runtime.getManifest().version;
    const release = await chrome.runtime.sendMessage({ type: "getRelease" });
    if (!release?.version || typeof release.newer !== "boolean" || typeof release.url !== "string" ||
        !release.url.startsWith(githubLink.href + "/releases/")) return;
    releaseInfo = release;
    updateLink.classList.toggle("newer", release.newer);
    updateLink.href = release.url;
    renderRelease();
    updateLink.hidden = false;
  } catch {
    // An unavailable release check should leave the repository link usable.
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
  renderRelease();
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

  displayTime(checkedAt, state?.checkedAt, phase === "loading" ? "—" : tr("noCheck"));
  const retry = ["login", "action", "error"].includes(state?.status);
  nextCheck.textContent = tr(retry ? "nextRetry" : "nextCheck");
  displayTime(nextCheckAt, state?.nextCheckAt);
  const hideSchedule = !nextCheckAt.textContent || phase !== "ready";
  nextCheck.hidden = hideSchedule;
  nextCheckAt.parentElement.hidden = hideSchedule;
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
  const changed = language !== next;
  language = next;
  render();
  if (changed) renderMarketText();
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
  if (area !== "local") return;
  if (Object.hasOwn(changes, "language") && !pendingWrites) {
    languageVersion++;
    readLanguage();
  }
  if ((changes.state || changes.nextCheckAt) && !checkButton.disabled) refresh("getStatus");
});

async function refresh(type) {
  clearTimeout(statusTimer);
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
    // Re-read at server midnight, even during the minute before the daily alarm.
    const due = Math.min(state.dayEndsAt ?? Infinity, state.nextCheckAt ?? Infinity);
    if (Number.isFinite(due)) {
      statusTimer = setTimeout(() => refresh("getStatus"), Math.max(1000, due - Date.now()));
    }
  } catch {
    phase = "unavailable";
  } finally {
    render();
    checkButton.disabled = false;
  }
}

checkButton.addEventListener("click", () => refresh("checkNow"));
marketRetry.addEventListener("click", () => loadMarket());
offerRefresh.addEventListener("click", refreshOffers);
offerCode.addEventListener("copy", (event) => {
  if (!offersAreCurrent(offerContext)) event.preventDefault();
});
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

readLanguage().then(() => loadMarket());
refresh("getStatus");
loadRelease();
