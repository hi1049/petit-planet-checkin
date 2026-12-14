"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { setImmediate: tick } = require("node:timers/promises");
const vm = require("node:vm");

const MINUTE = 60_000;
const NOON = Date.parse("2026-12-13T12:00:00+09:00");
const workerFile = name => readFileSync(join(__dirname, "..", name), "utf8");
const scripts = new Map(["background.js", "i18n.js", "market.js", "release.js"].map(name =>
  [name, new vm.Script(workerFile(name), { filename: name })]));
const success = data => ({ retcode: 0, data });
const info = signed => success({ is_sign: signed });
const challenge = success({ gt_result: { is_risk: true } });

function gate() {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  return { wait, release };
}

// Each call starts a new service worker. Only Chrome storage and the alarm
// survive a restart. All fetches consume local fixtures and record the endpoint.
function startWorker({ stored = {}, now = NOON, scheduledTime, failFirstAlarmRead, onBadge,
  version = "1.6.0", replies = [] } = {}) {
  const events = new EventEmitter();
  const event = name => ({ addListener: fn => events.on(name, fn) });
  const noop = async () => {};
  const state = {
    now, scheduledTime, storage: structuredClone(stored), requests: [], calls: [],
    notifications: new Map(), notificationsCreated: 0,
  };
  const local = {
    async get(keys) {
      const requested = typeof keys === "string" ? [keys] : keys;
      return structuredClone(Object.fromEntries(requested.map(key => [key, state.storage[key]])));
    },
    async set(values) { Object.assign(state.storage, structuredClone(values)); },
  };
  const chrome = {
    runtime: {
      id: "unit-test", getURL: String, onInstalled: event("install"),
      getManifest: () => ({ version }),
      onStartup: event("startup"), onMessage: event("message"),
    },
    i18n: { getUILanguage: () => "en-US" },
    storage: { local, onChanged: event("storage") },
    alarms: {
      onAlarm: event("alarm"),
      async get() {
        if (failFirstAlarmRead) {
          failFirstAlarmRead = false;
          throw new Error("Could not read alarm");
        }
        return state.scheduledTime === undefined ? undefined : { scheduledTime: state.scheduledTime };
      },
      async create(name, options) { state.scheduledTime = options.when; },
    },
    action: { setBadgeText: onBadge || noop, setBadgeBackgroundColor: noop, setTitle: noop },
    notifications: {
      onClicked: event("notificationClick"),
      async create(id, options) {
        state.notificationsCreated++;
        state.notifications.set(id, { ...options });
      },
      async update(id, options) {
        const notice = state.notifications.get(id);
        if (notice) Object.assign(notice, options);
        return Boolean(notice);
      },
      async clear(id) { return state.notifications.delete(id); },
    },
    tabs: { create: noop },
  };
  const context = vm.createContext({
    chrome, URL, AbortSignal,
    Date: class extends Date { static now() { return state.now; } },
    importScripts(...names) { for (const name of names) scripts.get(name).runInContext(context); },
    async fetch(url, options) {
      state.calls.push({ url: new URL(url), options });
      const endpoint = new URL(url).pathname.split("/").at(-1);
      state.requests.push(endpoint);
      assert.ok(replies.length, "Unexpected request to " + endpoint);
      const next = replies.shift();
      const body = typeof next === "function" ? await next() : next;
      const status = body.httpStatus ?? 200;
      return { ok: status >= 200 && status < 300, status, json: async () => body };
    },
  });
  scripts.get("background.js").runInContext(context);
  state.message = (type, fields = {}) => new Promise(resolve => {
    events.emit("message", { type, ...fields }, { id: chrome.runtime.id }, resolve);
  });
  state.fireAlarm = () => events.emit("alarm", { name: "planet-check" });
  return state;
}

test("a failed initial alarm read still allows check-in and schedules the next day", async () => {
  const worker = startWorker({ failFirstAlarmRead: true, replies: [info(false), success({}), info(true)] });
  const result = await worker.message("checkNow");
  assert.equal(result.status, "success");
  assert.deepEqual(worker.requests, ["info", "sign", "info"]);
  assert.equal(result.nextCheckAt, Date.parse("2026-12-14T01:01:00+09:00"));
  assert.equal(result.nextCheckAt, worker.scheduledTime);
});

test("a restart with an overdue retry replaces a leftover next-day alarm", async () => {
  const worker = startWorker({ stored: { nextCheckAt: NOON - MINUTE }, scheduledTime: NOON + 600 * MINUTE });
  await tick();
  assert.ok(worker.scheduledTime >= NOON && worker.scheduledTime <= NOON + MINUTE);
});

test("a restart after POST checks the server before attempting another submission", async () => {
  const confirming = gate();
  const interrupted = startWorker({
    replies: [info(false), success({}), () => { confirming.release(); return new Promise(() => {}); }],
  });
  interrupted.fireAlarm();
  await confirming.wait;
  const restarted = startWorker({ stored: interrupted.storage, replies: [info(true)] });
  assert.equal((await restarted.message("getStatus")).status, "success");
  assert.deepEqual(interrupted.requests, ["info", "sign", "info"]);
  assert.deepEqual(restarted.requests, ["info"]);
});

test("a verification hold survives a worker restart and a temporary access error", async () => {
  const first = startWorker({ replies: [info(false), challenge] });
  assert.equal((await first.message("checkNow")).messageKey, "verify");
  const resumed = startWorker({
    stored: first.storage, now: first.scheduledTime, replies: [{ httpStatus: 403 }, info(false), info(true)],
  });
  assert.equal((await resumed.message("getStatus")).messageKey, "forbidden");
  resumed.now = resumed.scheduledTime;
  assert.equal((await resumed.message("getStatus")).messageKey, "verify");
  resumed.now = resumed.scheduledTime;
  assert.equal((await resumed.message("getStatus")).status, "success");
  assert.deepEqual(resumed.requests, ["info", "info", "info"]);
  assert.ok(!resumed.storage.hold);
});

test("manual checks arriving after the automatic hold decision share one submission", async () => {
  const first = startWorker({ replies: [info(false), challenge] });
  await first.message("checkNow");
  const showingHold = gate();
  const continueDisplay = gate();
  const worker = startWorker({
    stored: first.storage, now: first.scheduledTime,
    onBadge: () => { showingHold.release(); return continueDisplay.wait; },
    replies: [info(false), info(false), success({}), info(true)],
  });
  const automatic = worker.message("getStatus");
  await showingHold.wait;
  const manual = Promise.all([worker.message("checkNow"), worker.message("checkNow")]);
  continueDisplay.release();
  assert.equal((await automatic).messageKey, "verify");
  assert.deepEqual((await manual).map(r => r.status), ["success", "success"]);
  assert.deepEqual(worker.requests, ["info", "info", "sign", "info"]);
});

test("a same-day action change updates the existing notification", async () => {
  const worker = startWorker({
    replies: [{ retcode: 11223, message: "Example role error" }, info(false), challenge],
  });
  await worker.message("checkNow");
  const result = await worker.message("checkNow");
  assert.equal(result.messageKey, "verify");
  assert.equal(worker.notificationsCreated, 1);
  assert.equal(worker.notifications.size, 1);
  const [notice] = worker.notifications.values();
  assert.ok(notice.message.includes(result.message));
  assert.ok(!notice.message.includes("Example role error"));
});

test("the previous day's success and a late server confirmation both wait for the new check", async () => {
  const reset = Date.parse("2026-12-13T01:00:00+09:00");
  const scheduled = reset + MINUTE;
  const stored = { state: { status: "success", messageKey: "done", checkedAt: reset - 1000 }, nextCheckAt: scheduled };
  const worker = startWorker({ stored, now: reset + 1000 });
  assert.equal((await worker.message("getStatus")).status, "idle");
  assert.deepEqual(worker.requests, []);

  const late = startWorker({
    now: reset - 1000,
    replies: [info(false), success({}), () => { late.now = reset + 1000; return info(true); }, info(true)],
  });
  assert.equal((await late.message("checkNow")).status, "idle");
  assert.equal(late.scheduledTime, scheduled);
  late.now = scheduled;
  assert.equal((await late.message("getStatus")).status, "success");
  assert.deepEqual(late.requests, ["info", "sign", "info", "info"]);
});

test("opening the login page advances a late retry and preserves a sooner retry", async () => {
  for (const remaining of [5 * MINUTE, 20_000]) {
    const stored = { state: { status: "login", messageKey: "loginRequired", checkedAt: NOON }, nextCheckAt: NOON + remaining };
    const worker = startWorker({ stored });
    assert.equal((await worker.message("openPage")).ok, true);
    assert.equal(worker.scheduledTime, NOON + Math.min(remaining, MINUTE));
    assert.equal(worker.storage.nextCheckAt, worker.scheduledTime);
    const restarted = startWorker({ stored: worker.storage, now: NOON + 1000 });
    const popup = await restarted.message("getStatus");
    assert.equal(popup.nextCheckAt, worker.scheduledTime);
    assert.equal(restarted.scheduledTime, popup.nextCheckAt);
  }
});

test("the best current public price stays paired with its exact Star Code", async () => {
  const crop = { item_id: "31", name: "Wheat", price: 9 };
  const listing = {
    item: { ...crop, price: 24 }, publisher: { uid: 543 }, visit_code: "00042",
  };
  const worker = startWorker({ replies: [
    success({ crops: [crop], player: { uid: 123 } }),
    success({ entries: [
      { ...listing, stale_period: true },
      { ...listing, with_visit_code: false },
      { ...listing, publisher: { uid: 123 } },
      { ...listing, item: { item_id: 32, price: 25 } },
      { ...listing, item: { ...crop, price: 10 }, visit_code: "00012" },
      { ...listing, item: { ...crop, price: "19" }, visit_code: "00016" },
    ] }),
  ] });
  const market = await worker.message("getMarket");
  const result = await worker.message("getMarketOffers", {
    itemIds: market.items.map(item => item.id), ownUid: market.ownUid,
  });
  assert.equal(result.items[0].uid, "543");
  assert.equal(result.items[0].price, 19);
  assert.equal(result.items[0].code, "00016");
  assert.deepEqual(worker.requests, ["home", "list"]);
});

test("manual refresh rotates distinct publishers, first at the same price, then at the best remaining price", async () => {
  const offer = (uid, price, code) => ({
    publisher: { uid }, item: { item_id: 31, price }, visit_code: code,
  });
  const list = success({ entries: [
    offer(101, 24, "0001"), offer("101", 24, "0002"), offer(102, 23, "0003"),
    offer(103, 24, "0004"), offer(104, 25, ""), { ...offer(105, 26, "0006"), stale_period: true },
  ] });
  const worker = startWorker({ replies: [list, list, list, list, success({ entries: [offer(106, 24, "0007")] })] });
  const seen = [];
  async function refresh() {
    const response = await worker.message("getMarketOffers", {
      itemIds: [31], ownUid: "500", excludedByCrop: { 31: seen },
    });
    return response.items[0];
  }
  for (const expected of [["101", 24, "0001"], ["103", 24, "0004"], ["102", 23, "0003"]]) {
    const result = await refresh();
    assert.deepEqual([result.uid, result.price, result.code], expected);
    seen.push(result.uid);
  }
  const none = await refresh();
  assert.equal(none.status, "exhausted");
  assert.equal(none.code, undefined);
  const next = await refresh();
  assert.deepEqual([next.uid, next.price, next.code], ["106", 24, "0007"]);
  assert.deepEqual(worker.requests, Array(5).fill("list"));
});

test("a skipped publisher is excluded only for the specified crop, even when checking my posts", async () => {
  const crop = item_id => success({ entries: [{
    publisher: { uid: 111 }, item: { item_id, price: 22 }, visit_code: "00101",
  }] });
  const worker = startWorker({ replies: [success({ posts: [] }), crop(31), crop(32)] });
  const result = await worker.message("getMarketOffers", {
    itemIds: [31, 32], excludedByCrop: { 31: [111] },
  });
  assert.equal(result.items[0].status, "exhausted");
  assert.equal(result.items[1].uid, "111");
  assert.equal(result.items[1].code, "00101");
});

test("mixed failures keep sign-in guidance and isolate the crop that can retry", async () => {
  const worker = startWorker({ replies: [
    success({ posts: [] }), { retcode: -100 }, { httpStatus: 503 },
  ] });
  const result = await worker.message("getMarketOffers", { itemIds: [31, 32] });
  assert.deepEqual(Array.from(result.items, item => [item.id, item.status]), [["31", "login"], ["32", "error"]]);
  assert.deepEqual(worker.requests, ["my_posts", "list", "list"]);
});

const release = tag_name => ({ tag_name, draft: false, prerelease: false });

test("only a higher numeric GitHub version prompts an upgrade, always to this repository", async () => {
  for (const [tag, version, newer] of [
    ["v1.10.0", "1.10.0", true], ["1.6.0.1", "1.6.0.1", true], ["v.2.0", "2.0", true],
    ["v1.3.0", "1.3.0", false], ["v1.5.99", "1.5.99", false],
  ]) {
    const worker = startWorker({ replies: [{ ...release(tag), html_url: "https://example.com/" }] });
    const result = await worker.message("getRelease");
    assert.deepEqual({ ...result }, {
      version, newer, url: "https://github.com/hi1049/petit-planet-checkin/releases/" + (newer ? "tag/" + tag : "latest"),
    });
    const [{ url, options }] = worker.calls;
    assert.equal(url.href, "https://api.github.com/repos/hi1049/petit-planet-checkin/releases/latest");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.body, undefined);
    assert.deepEqual(Object.keys(options.headers), ["Accept"]);
  }
});

test("same versions, invalid tags, drafts and preview releases are not advertised", async () => {
  for (const response of [
    ...["v1.6", "v1.6.0", "1.6.0.0", "v2.0.0-beta.2", "v2.99999", "v2.00", "v2/../oops",
      "v0.0", "1.6.0.0.1", null].map(release),
    { ...release("v2"), draft: true }, { ...release("v2"), prerelease: true }, {},
  ]) {
    const worker = startWorker({ replies: [response] });
    assert.equal(await worker.message("getRelease"), null);
    assert.deepEqual(worker.requests, ["latest"]);
  }
});

test("release queries share a request, survive a restart and expire after six hours", async () => {
  const worker = startWorker({ replies: [release("v1.7.0")] });
  const pair = await Promise.all([worker.message("getRelease"), worker.message("getRelease")]);
  assert.deepEqual(pair.map(info => info.version), ["1.7.0", "1.7.0"]);
  assert.deepEqual(worker.requests, ["latest"]);
  const installed = startWorker({ stored: worker.storage, version: "1.7.0", replies: [release("v1.7.0")] });
  assert.equal(await installed.message("getRelease"), null);
  const resumed = startWorker({ stored: worker.storage, now: NOON + 359 * MINUTE, replies: [release("v1.8")] });
  assert.equal((await resumed.message("getRelease")).version, "1.7.0");
  assert.deepEqual(resumed.requests, []);
  resumed.now += MINUTE;
  assert.equal((await resumed.message("getRelease")).version, "1.8");
  assert.deepEqual(resumed.requests, ["latest"]);
});

test("a cached pre-publication tag is rechecked after one minute, including across worker restarts", async () => {
  const stored = { releaseCheck: { installed: "1.6.0", checkedAt: NOON, tag: "v1.3.0" } };
  const worker = startWorker({ stored, now: NOON + MINUTE - 1, replies: [release("v1.6.0")] });
  const prior = await worker.message("getRelease");
  assert.equal(prior.newer, false);
  assert.equal(prior.url, "https://github.com/hi1049/petit-planet-checkin/releases/latest");
  assert.deepEqual(worker.requests, []);
  worker.now++;
  assert.equal(await worker.message("getRelease"), null);
  assert.deepEqual(worker.requests, ["latest"]);
  assert.equal(worker.storage.releaseCheck.tag, "v1.6.0");
  const resumed = startWorker({ stored: worker.storage, now: NOON + 10 * MINUTE });
  assert.equal(await resumed.message("getRelease"), null);
  assert.deepEqual(resumed.requests, []);
});

test("a newer release supersedes an older cached tag without changing the installed version", async () => {
  const stored = { releaseCheck: { installed: "1.6.0", checkedAt: NOON, tag: "v1.3.0" } };
  const worker = startWorker({ stored, now: NOON + 14 * MINUTE, replies: [release("v1.6.1")] });
  const result = await worker.message("getRelease");
  assert.equal(result.newer, true);
  assert.equal(result.version, "1.6.1");
  assert.equal(result.url, "https://github.com/hi1049/petit-planet-checkin/releases/tag/v1.6.1");
});

test("a GitHub outage doesn't block check-in and the next popup can retry after 15 minutes", async () => {
  for (const failed of [{ httpStatus: 404 }, { httpStatus: 429 }, () => { throw Error("offline"); }]) {
    const worker = startWorker({ replies: [failed, info(true), release("v1.7.0")] });
    assert.equal(await worker.message("getRelease"), null);
    assert.equal((await worker.message("checkNow")).status, "success");
    worker.now += 14 * MINUTE;
    assert.equal(await worker.message("getRelease"), null);
    assert.deepEqual(worker.requests, ["latest", "info"]);
    worker.now += MINUTE;
    assert.equal((await worker.message("getRelease")).newer, true);
  }
});

test("global check-in sends just the event ID and the market follows the active character and countdown", async () => {
  for (const [i, region] of ["us", "eu", "asia", "cht"].entries()) {
    const uid = String(110001 + i);
    const seconds = 1800 + i * 3600;
    const worker = startWorker({ replies: [info(false), success({}), info(true), success({
      player: { uid, region: "prod_official_" + region }, crop_countdown: { remain_seconds: seconds },
      crops: [{ item_id: 31, name: "Wheat", price: 10 + i }],
    })] });
    const result = await worker.message("checkNow");
    assert.equal(result.status, "success");
    const market = await worker.message("getMarket", { language: "ko-kr" });
    assert.deepEqual(worker.requests, ["info", "sign", "info", "home"]);
    const [, sign, , home] = worker.calls;
    assert.equal(sign.url.pathname, "/event/luna/hyg/os/sign");
    assert.deepEqual(JSON.parse(sign.options.body), { act_id: "e202611201450041" });
    assert.equal(home.url.searchParams.get("game_biz"), "hyg_global");
    assert.equal(home.url.searchParams.has("region"), false);
    assert.equal(market.ownUid, uid);
    assert.equal(market.resetAt, NOON + seconds * 1000);
    assert.equal(market.items[0].price, 10 + i);
  }
});
