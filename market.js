"use strict";

(() => {
  const apiBase = "https://sg-act-public-api.hoyoverse.com/event/hyg_wet_market/";

  // The API can serialize integer fields as either JSON numbers or decimal strings.
  function readNumber(value) {
    if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value)) value = Number(value);
    return Number.isFinite(value) ? value : null;
  }

  function timestamp(seconds) {
    const value = readNumber(seconds);
    return value !== null && value > 0 ? value * 1000 : null;
  }

  function positiveId(value) {
    if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
    return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  }

  function marketState(data, requestedAt) {
    if (!data || !Array.isArray(data.crops)) return { status: "error" };
    const countdown = data.crop_countdown || {};
    const start = timestamp(countdown.refresh_start_time);
    const end = timestamp(countdown.refresh_end_time);
    const remaining = readNumber(countdown.remain_seconds);
    const now = Date.now();
    if (start !== null && now < start) return { status: "empty", resetAt: start };
    if (end !== null && end <= now) return { status: "empty" };

    // The page counts down from remain_seconds. refresh_end_time also limits the crop period.
    let resetAt = end;
    if (remaining !== null) {
      const next = requestedAt + remaining * 1000;
      if (next <= now) return { status: "empty" };
      resetAt = end === null ? next : Math.min(next, end);
    }
    if (!data.crops.length) return { status: "empty", resetAt };
    if (data.crop_price_from_muip != null && typeof data.crop_price_from_muip !== "boolean") {
      return { status: "error" };
    }
    const trends = data.crop_price_from_muip === true;
    const items = [];
    for (const crop of data.crops) {
      const name = typeof crop?.name === "string" ? crop.name.trim() : "";
      if (!name) return { status: "error" };
      const item = { name };
      const id = positiveId(crop.item_id);
      if (id) item.id = id;
      if (trends) {
        const multiplier = readNumber(crop.price_multiplier);
        item.change = multiplier === null ? null : multiplier - 100;
      } else {
        const price = readNumber(crop.price);
        if (price === null || price < 0) return { status: "error" };
        item.price = price;
      }
      items.push(item);
    }
    const result = { status: trends ? "trends" : "ok", items, resetAt };
    const ownUid = positiveId(data.player?.uid);
    if (ownUid) result.ownUid = ownUid;
    return result;
  }

  // The event returns localized business errors. Distinguish an explicit role prompt
  // from an unknown server error without guessing a retcode shared by other events.
  function needsRole(message) {
    if (typeof message !== "string") return false;
    return /(?:select|choose|link|bind|no|couldn.t find|cannot find)\b[^.\n]{0,45}\b(?:character|role)|(?:character|role)\b[^.\n]{0,35}\b(?:not (?:found|selected|linked)|required)|캐릭터.{0,24}(?:선택|연동|없|찾을 수 없)|キャラクター.{0,24}(?:選択|連携|見つかりません|いません)|(?:选择|選擇|绑定|綁定|没有|沒有|暂无|暫無).{0,14}角色|角色.{0,14}(?:不存在|未绑定|未綁定)/i.test(message);
  }

  async function request(path, language, params = {}) {
    try {
      const url = new URL(path, apiBase);
      url.searchParams.set("game_biz", "hyg_global");
      url.searchParams.set("lang", globalThis.PlanetI18n.resolveLanguage(language));
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
      const response = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 401) return { status: "login" };
      if (!response.ok) return { status: "error" };
      const result = await response.json();
      if (result?.retcode === -100) return { status: "login" };
      if (result?.retcode !== 0) {
        return { status: needsRole(result?.message) ? "role" : "error" };
      }
      return { status: "ok", data: result.data };
    } catch {
      return { status: "error" };
    }
  }

  async function get(language) {
    const requestedAt = Date.now();
    const result = await request("shop/home", language);
    return result.status === "ok" ? marketState(result.data, requestedAt) : result;
  }

  async function bestOffer(language, id, playerUid, ownPosts, excluded) {
    const result = await request("market/list", language, { type: "Crop", filter_item_id: id });
    if (result.status !== "ok") return { id, status: result.status };
    if (!Array.isArray(result.data?.entries)) return { id, status: "error" };

    let best = null;
    let alreadySeen = false;
    // The official page paginates this batch locally. Compare every returned row once.
    for (const entry of result.data.entries) {
      if (entry?.stale_period || positiveId(entry?.item?.item_id) !== id) continue;
      const publisher = positiveId(entry.publisher?.uid);
      if (!publisher || publisher === playerUid) continue;
      const publishId = positiveId(entry.publish_id);
      if (ownPosts.size && (!publishId || ownPosts.has(publishId))) continue;

      const price = readNumber(entry.item.price);
      const code = typeof entry.visit_code === "string" ? entry.visit_code.trim() : "";
      if (entry.with_visit_code === false || !code || !Number.isSafeInteger(price) || price < 0) continue;
      if (excluded.has(publisher)) {
        alreadySeen = true;
        continue;
      }
      if (!best || price > best.price) best = { id, status: "ok", uid: publisher, price, code };
    }
    return best || { id, status: alreadySeen ? "exhausted" : "empty" };
  }

  async function getOffers(language, itemIds, ownUid, excludedByCrop) {
    if (!Array.isArray(itemIds) || !itemIds.length || itemIds.length > 20) return { status: "error" };
    const ids = [...new Set(itemIds.map(positiveId))];
    if (ids.includes(null)) return { status: "error" };

    const playerUid = positiveId(ownUid);
    const ownPosts = new Set();
    if (!playerUid) {
      // Without a player UID, the official My Posts list identifies this character's listings.
      const result = await request("market/my_posts", language);
      if (result.status !== "ok") return result;
      if (!Array.isArray(result.data?.posts)) return { status: "error" };
      for (const post of result.data.posts) {
        if (typeof post?.type !== "string" || post.type.toLowerCase() !== "crop" || post.stale_period) continue;
        const publishId = positiveId(post.publish_id);
        if (!publishId) return { status: "error" };
        ownPosts.add(publishId);
      }
    }

    const items = await Promise.all(ids.map((id) => {
      const previous = excludedByCrop?.[id];
      const excluded = new Set(Array.isArray(previous) ? previous.map(positiveId) : []);
      return bestOffer(language, id, playerUid, ownPosts, excluded);
    }));
    // Preserve per-crop failures so a sign-in prompt is not lost to a network error.
    const status = items[0].status;
    if (["error", "login", "role"].includes(status) && items.every((item) => item.status === status)) {
      return { status };
    }
    return { status: "ok", items };
  }

  globalThis.PlanetMarket = Object.freeze({ get, getOffers });
})();
