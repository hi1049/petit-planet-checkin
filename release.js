"use strict";

(() => {
  const repository = "hi1049/petit-planet-checkin";
  const endpoint = "https://api.github.com/repos/" + repository + "/releases/latest";
  const checkInterval = 6 * 60 * 60_000;
  const retryInterval = 15 * 60_000;
  const publicationInterval = 60_000;
  let pending;

  // Chrome compares up to four numeric parts, padding missing parts with zero.
  function parseVersion(tag) {
    if (typeof tag !== "string") return null;
    const match = /^(?:v\.?)?(\d{1,5}(?:\.\d{1,5}){0,3})$/i.exec(tag);
    if (!match) return null;
    const parts = match[1].split(".");
    if (parts.some(part => Number(part) > 65535 || String(Number(part)) !== part)) return null;
    if (parts.every(part => part === "0")) return null;
    return { version: match[1], parts: parts.map(Number) };
  }

  function compareVersions(latest, current) {
    for (let i = 0; i < 4; i++) {
      const delta = (latest.parts[i] ?? 0) - (current.parts[i] ?? 0);
      if (delta !== 0) return delta;
    }
    return 0;
  }

  function cacheLifetime(tag, current) {
    const cached = parseVersion(tag);
    if (!cached) return retryInterval;
    // An unpacked build can be loaded just before its GitHub release.
    return compareVersions(cached, current) < 0 ? publicationInterval : checkInterval;
  }

  async function latestTag(current) {
    const installed = current.version;
    const { releaseCheck } = await chrome.storage.local.get("releaseCheck").catch(() => ({}));
    if (releaseCheck?.installed === installed && Number.isFinite(releaseCheck.checkedAt)) {
      const age = Date.now() - releaseCheck.checkedAt;
      if (age >= 0 && age < cacheLifetime(releaseCheck.tag, current)) return releaseCheck.tag;
    }

    let tag = null;
    try {
      // GitHub's public API allows CORS. Do not send cookies or request new host access.
      const response = await fetch(endpoint, {
        headers: { Accept: "application/vnd.github+json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const release = await response.json();
        if (release?.draft === false && release.prerelease === false && parseVersion(release.tag_name)) {
          tag = release.tag_name;
        }
      }
    } catch {
      // An offline popup should still show its version and repository link.
    }
    await chrome.storage.local.set({
      releaseCheck: { installed, checkedAt: Date.now(), tag },
    }).catch(() => {});
    return tag;
  }

  async function compare() {
    const current = parseVersion(chrome.runtime.getManifest().version);
    if (!current) return null;
    const tag = await latestTag(current);
    const latest = parseVersion(tag);
    if (!latest) return null;
    const delta = compareVersions(latest, current);
    if (delta === 0) return null;
    return {
      version: latest.version, newer: delta > 0,
      url: "https://github.com/" + repository + "/releases/" + (delta > 0 ? "tag/" + tag : "latest"),
    };
  }

  function get() {
    if (!pending) pending = compare().finally(() => { pending = undefined; });
    return pending;
  }

  globalThis.PlanetRelease = Object.freeze({ get });
})();
