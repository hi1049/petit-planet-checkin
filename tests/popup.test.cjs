"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { setImmediate: tick } = require("node:timers/promises");
const vm = require("node:vm");

// Run the popup scripts without a real Chrome profile, network or clipboard.
class Element {
  children = [];
  dataset = {};
  parentElement = {};
  classList = { toggle() {} };
  listeners = {};
  get childElementCount() { return this.children.length; }
  append(...nodes) { this.children.push(...nodes); }
  add(node) { this.append(node); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this[key] = value; }
  removeAttribute(key) { delete this[key]; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  find(name) {
    if (this.className === name) return this;
    for (const child of this.children) {
      const match = child.find(name);
      if (match) return match;
    }
  }
}

const repository = "https://github.com/hi1049/petit-planet-checkin";
async function popup({ waitForMarket, writeText, release = null, crop = "고추" } = {}) {
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const saved = { language: "ko-kr" };
  const version = JSON.parse(readFileSync(join(__dirname, "..", "manifest.json"), "utf8")).version;
  get("github-link").href = repository;
  get("update-link").hidden = true;
  let releaseChecks = 0;
  const requests = [];
  const timers = new Set();
  const context = vm.createContext({
    document: { getElementById: get, createElement: () => new Element(), documentElement: {}, body: new Element() },
    Option: Element,
    navigator: { clipboard: { writeText } },
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
    chrome: {
      i18n: { getUILanguage: () => "ko-kr" },
      storage: {
        local: { get: async () => saved, set: async values => Object.assign(saved, values) },
        session: { get: async () => ({}), set: async () => {} },
        onChanged: { addListener() {} },
      },
      runtime: {
        getManifest: () => ({ version }),
        async sendMessage(msg) {
          if (msg.type === "getRelease") {
            releaseChecks++;
            return release;
          }
          if (msg.type === "getStatus") return { status: "success", messageKey: "alreadyDone" };
          requests.push(structuredClone(msg));
          if (msg.type === "getMarket") {
            await waitForMarket;
            return { status: "ok", ownUid: "10", resetAt: Date.now() + 3_600_000,
              items: [{ id: "31", name: crop, price: 15 }] };
          }
          const next = msg.excludedByCrop["31"].includes("111");
          return { status: "ok", items: [{ id: "31", status: "ok", price: next ? 19 : 24,
            uid: next ? "222" : "111", code: next ? "0006" : "0005" }] };
        },
      },
    },
  });
  for (const file of ["i18n.js", "popup.js"]) {
    vm.runInContext(readFileSync(join(__dirname, "..", file), "utf8"), context, { filename: file });
  }
  await tick();
  const select = async language => {
    const selector = get("language-select");
    selector.value = language;
    await selector.listeners.change();
    await tick();
  };
  return { get, select, requests, timers, version, get releaseChecks() { return releaseChecks; },
    find: name => get("market-items").find(name) };
}

test("changing languages translates the current offer without new requests or timers", async () => {
  const codes = [];
  const { get, select, requests, timers, find } = await popup({ writeText: code => codes.push(code) });
  const initialTimers = [...timers];
  for (const [language, name] of Object.entries({
    "en-us": "Pepper", "ja-jp": "トウガラシ", "zh-cn": "辣椒", "zh-tw": "辣椒", "ko-kr": "고추",
  })) {
    await select(language);
    assert.equal(find("crop-name").textContent, name);
    assert.match(find("crop-quote").find("crop-price").textContent, /^15/);
    assert.match(find("offer-button").find("crop-price").textContent, /^24/);
    assert.equal(find("offer-uid").textContent, "UID 111");
    await find("offer-button").listeners.click();
    assert.equal(codes.at(-1), "0005");
    assert.deepEqual(requests.map(r => r.type), ["getMarket", "getMarketOffers"]);
    assert.deepEqual([...timers], initialTimers);
  }
  get("market-offer-refresh").listeners.click();
  await tick();
  await select("en-us");
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[2].excludedByCrop["31"], ["111"]);
  assert.equal(find("offer-uid").textContent, "UID 222");
  assert.equal(find("offer-button").find("crop-price").textContent, "19 coins");
  await find("offer-button").listeners.click();
  assert.equal(codes.at(-1), "0006");
});

test("crop names translate from every market language without replacing the offer", async () => {
  const crops = [
    { "ko-kr": "감자", "en-us": "Potato", "ja-jp": "ジャガイモ", "zh-cn": "土豆", "zh-tw": "馬鈴薯" },
    { "ko-kr": "딸기", "en-us": "Strawberry", "ja-jp": "イチゴ", "zh-cn": "草莓", "zh-tw": "草莓" },
    { "ko-kr": "풍성한 딸기", "en-us": "Plump Strawberry", "ja-jp": "大きなイチゴ", "zh-cn": "丰硕草莓", "zh-tw": "豐碩草莓" },
    { "ko-kr": "토마토", "en-us": "Tomato", "ja-jp": "トマト", "zh-cn": "番茄", "zh-tw": "番茄" },
    { "ko-kr": "당근", "en-us": "Carrot", "ja-jp": "ニンジン", "zh-cn": "胡萝卜", "zh-tw": "胡蘿蔔" },
  ];
  for (const names of crops) {
    for (const crop of new Set(Object.values(names))) {
      const codes = [];
      const { get, select, find, requests } = await popup({ crop, writeText: code => codes.push(code) });
      for (const [language, name] of Object.entries(names)) {
        await select(language);
        assert.equal(find("crop-name").textContent, name);
        assert.match(find("crop-quote").find("crop-price").textContent, /^15/);
        assert.match(find("offer-button").find("crop-price").textContent, /^24/);
        assert.ok(find("offer-label").textContent.startsWith(name));
        assert.ok(find("offer-button")["aria-label"].includes(name));
        assert.equal(find("offer-uid").textContent, "UID 111");
        await find("offer-button").listeners.click();
        assert.equal(codes.at(-1), "0005");
        assert.ok(get("market-offer-status").textContent.includes(name));
      }
      assert.deepEqual(requests.map(r => r.type), ["getMarket", "getMarketOffers"]);
    }
  }
});

test("a pending market response and clipboard operation use the latest display language", async () => {
  let releaseMarket, releaseCopy;
  const { get, select, requests, find } = await popup({
    waitForMarket: new Promise(resolve => { releaseMarket = resolve; }),
    writeText: () => new Promise(resolve => { releaseCopy = resolve; }),
  });
  await select("ja-jp");
  assert.equal(requests.length, 1);
  releaseMarket();
  await tick();
  assert.equal(find("crop-name").textContent, "トウガラシ");
  const copying = find("offer-button").listeners.click();
  await select("en-us");
  releaseCopy();
  await copying;
  assert.equal(get("market-offer-status").textContent, "Pepper · Star Code copied.");
  assert.deepEqual(requests.map(r => r.language), ["ko-kr", "ko-kr"]);
});

test("release information is localized without refetching or delaying the market", async () => {
  let finish;
  const ui = await popup({ release: new Promise(resolve => { finish = resolve; }) });
  assert.equal(ui.get("installed-version").textContent, "v" + ui.version);
  assert.equal(ui.get("update-link").hidden, true);
  assert.equal(ui.find("offer-uid").textContent, "UID 111");
  await ui.select("en-us");
  const url = repository + "/releases/tag/v1.10.0";
  finish({ version: "1.10.0", newer: true, url });
  await tick();
  assert.equal(ui.get("update-link").hidden, false);
  assert.equal(ui.get("update-link").href, url);
  assert.match(ui.get("update-label").textContent, /Update.*1\.10\.0/i);
  await ui.select("ko-kr");
  assert.match(ui.get("update-label").textContent, /업데이트/);
  assert.equal(ui.releaseChecks, 1);
  assert.equal(ui.requests.length, 2);
});

test("a pre-publication result never labels an older version as latest in any language", async () => {
  const older = { version: "1.3.0", newer: false, url: repository + "/releases/latest" };
  const ui = await popup({ release: older });
  for (const locale of ["ko-kr", "en-us", "ja-jp", "zh-cn", "zh-tw"]) {
    await ui.select(locale);
    assert.equal(ui.get("update-link").hidden, false);
    assert.equal(ui.get("update-link").href, repository + "/releases/latest");
    assert.match(ui.get("update-label").textContent, /GitHub/);
    assert.doesNotMatch(ui.get("update-label").textContent, /1\.3\.0|업데이트/);
  }
  assert.equal(ui.releaseChecks, 1);
  for (const release of [null, { ...older, url: "https://example.com/releases/v1.3.0" }]) {
    const ignored = await popup({ release });
    assert.equal(ignored.get("update-link").hidden, true);
    assert.equal(ignored.get("installed-version").textContent, "v" + ignored.version);
  }
});
