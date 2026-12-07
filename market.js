"use strict";

(() => {
  const homeUrl = "https://sg-act-public-api.hoyoverse.com/event/hyg_wet_market/shop/home";

  // The API can serialize integer fields as either JSON numbers or decimal strings.
  function readNumber(value) {
    if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value)) value = Number(value);
    return Number.isFinite(value) ? value : null;
  }

  function timestamp(seconds) {
    const value = readNumber(seconds);
    return value !== null && value > 0 ? value * 1000 : null;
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
      if (trends) {
        const multiplier = readNumber(crop.price_multiplier);
        items.push({ name, change: multiplier === null ? null : multiplier - 100 });
      } else {
        const price = readNumber(crop.price);
        if (price === null || price < 0) return { status: "error" };
        items.push({ name, price });
      }
    }
    return { status: trends ? "trends" : "ok", items, resetAt };
  }

  // The event returns localized business errors. Distinguish an explicit role prompt
  // from an unknown server error without guessing a retcode shared by other events.
  function needsRole(message) {
    if (typeof message !== "string") return false;
    return /(?:select|choose|link|bind|no|couldn.t find|cannot find)\b[^.\n]{0,45}\b(?:character|role)|(?:character|role)\b[^.\n]{0,35}\b(?:not (?:found|selected|linked)|required)|캐릭터.{0,24}(?:선택|연동|없|찾을 수 없)|キャラクター.{0,24}(?:選択|連携|見つかりません|いません)|(?:选择|選擇|绑定|綁定|没有|沒有|暂无|暫無).{0,14}角色|角色.{0,14}(?:不存在|未绑定|未綁定)/i.test(message);
  }

  async function get(language) {
    try {
      const url = new URL(homeUrl);
      url.searchParams.set("game_biz", "hyg_global");
      url.searchParams.set("lang", globalThis.PlanetI18n.resolveLanguage(language));
      const requestedAt = Date.now();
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
      return marketState(result.data, requestedAt);
    } catch {
      return { status: "error" };
    }
  }

  globalThis.PlanetMarket = Object.freeze({ get });
})();
