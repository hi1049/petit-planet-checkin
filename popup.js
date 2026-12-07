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
  try {
    const stored = await getLanguage();
    if (version === languageVersion && !pendingWrites) {
      language = stored;
      render();
    }
  } catch {
    // Keep the current selection when the local preference is unavailable.
  }
}

selector.addEventListener("change", async () => {
  const choice = resolveLanguage(selector.value);
  const version = ++languageVersion;
  pendingWrites++;
  language = choice;
  saveError.hidden = true;
  render();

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
