# Petit Planet Daily Check-In

[한국어](./README.md) · **English** · [日本語](./README.ja.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md)

This unofficial Chrome extension claims your daily Petit Planet reward using the HoYoLAB account signed in to your current Chrome profile. It checks in automatically while you’re signed in and sends a Chrome notification if you need to sign in again. [Official HoYoLAB check-in page](https://act.hoyolab.com/planet/mx-community/signin/index.html?lang=en-us#/pages/index?act_id=e202611201450041&biz=planet)

## Installation

Requires **Google Chrome 120 or later** on desktop.

1. On GitHub, choose **Code → Download ZIP**. Extract the ZIP to a folder you plan to keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`. You can load the files directly without installing dependencies or running a build.
4. The first check runs after installation. Open **Petit Planet Daily Check-In** from Chrome’s extensions menu to see the result, the last check, and the next scheduled check or retry in your local time.

To update, replace the files in the folder you originally selected. Then open `chrome://extensions` and click **Reload** on the extension’s card.

## Servers and updates

The extension targets the global **America, Asia, Europe, and TW/HK/MO** servers. Under the [official rules](https://webstatic.hoyoverse.com/admin/mi18n/hyg_global/m02091416191721/m02091416191721-en-us.json), one daily check-in per HoYoverse Account sends reward mail to all characters on that account. The Greenmarket uses the character selected on the official market page. To view another character, switch there and reopen the popup.

The bottom of the popup shows your installed version next to the [GitHub repository](https://github.com/hi1049/petit-planet-checkin). When a newer stable version is available, follow the update link to its release and download the ZIP. If the versions match, no notice appears. If your installed version is ahead, the popup links to GitHub’s latest release without showing the older version number.

When you open the popup, the extension checks GitHub’s public API. Chrome stores the installed version, release tag, and check time. The extension reuses the result for six hours, or just one minute if the public version is older than the installed version. If the check fails, it can retry after 15 minutes. No account cookies, UIDs, or Star Codes are sent to GitHub.

## Display language

Use the menu in the upper-right corner of the popup to choose **한국어, English, 日本語, 简体中文, or 繁體中文**. The status, buttons, and date format update immediately. Notifications and the official check-in page opened from the extension also use your selection. Chrome saves this preference in the current profile.

The extension initially uses Chrome’s display language and falls back to English if that language is unsupported. All display languages use the same check-in schedule.

Switching languages translates crop names and labels without refreshing the market. Your prices, the best offers, planet UIDs, and Star Codes stay the same. Select **↻** to look for other offers.

## Schedule and accounts

- **Automatic check-in.** The event day resets at midnight (UTC+8). The extension schedules its check one minute later, at **00:01 (UTC+8)**, or **01:01 in Korea**. If Chrome was closed, the extension checks the current event day when Chrome next starts. If your computer was asleep, it checks after the computer wakes.
- **Sign-in required.** Click the notification to open the official page and sign in to HoYoLAB. The extension will check again automatically. To check immediately, click **Check in now** in the popup.
- **Switching accounts.** After you switch HoYoLAB accounts in the same Chrome profile, the popup may still show the previous account’s result. Click **Check in now** to check the current account and claim its reward if needed.
- **Verification or connection issues.** If HoYoLAB asks for additional verification, complete it on the official page. After a network error, the extension normally retries in 15 minutes.

## Today's Greenmarket

Open the popup to see which crops the market is buying from your current character, how many coins each is worth, and the time until the next reset. While the market is tallying prices, the popup shows any percentage changes the market provides. If prompted, sign in or select your character on the official page, then reopen the popup. [Starmigo Market](https://act.hoyoverse.com/planet/event/e20261204market-r3pqf8/?lang=en-us)

The **best price** for each crop is the highest offer in the current market results from another planet with a public Star Code. Hover over the price or focus it with Tab to see the planet’s **UID**. Click the price to copy its **Star Code**.

If visits are closed, press **↻**. For each crop, the extension checks fresh listings and picks the highest remaining offer from a planet you haven’t seen in this popup. It prioritizes ties and shows **No other offers** when it runs out of alternatives. Reopening the popup starts with the best price again. When you press **↻**, it also skips planets whose prices you clicked during the same market period. Chrome session storage keeps the corresponding UIDs and expiry time per character and crop. Star Codes are never saved in extension storage.

A `+6` beside the best price means you can earn 6 more coins per crop than on your planet. The difference is hidden when prices match or the market is still tallying prices. While the popup is open, failed crop lookups retry automatically. If Chrome blocks copying, copy the selected code manually.

## How the extension works

| File | Purpose |
| --- | --- |
| [manifest.json](./manifest.json) | Declares the Manifest V3 configuration, minimum Chrome version, permissions, and background service worker. |
| [background.js](./background.js) | Schedules checks, calls the HoYoLAB API, handles retries, and updates notifications and the toolbar badge. |
| [market.js](./market.js) | Reads current crop prices and the reset time from the official market. |
| [release.js](./release.js) | Compares the installed version with the latest stable GitHub release. |
| [i18n.js](./i18n.js) · [_locales](./_locales/) | Provide language selection, popup and notification text, and the localized name and description shown in Chrome’s extension manager. |
| [popup.html](./popup.html) · [popup.css](./popup.css) · [popup.js](./popup.js) | Show the last result and provide buttons to check in or open the official page. |

The service worker reads `is_sign` from `GET /info`. If the value is `false`, it submits `POST /sign`, then calls `GET /info` again to confirm the check-in. If a manual check overlaps with the automatic check after installation, both use the result of the request already in progress.

## Permissions and data

| Permission | How it is used |
| --- | --- |
| `alarms` | Schedules the next check and any retries. |
| `notifications` | Alerts you when sign-in or another action is required. Each type of alert is sent at most once per event day. |
| `storage` | Saves the display language, last result and check time, next scheduled check, pending verification state, and the dates alerts were sent in the current profile. |
| `https://sg-act-public-api.hoyolab.com/*` | Reads check-in status and submits check-ins to the official API. |
| `https://sg-act-public-api.hoyoverse.com/*` | Reads your character’s Greenmarket and the public listings for each crop. |

Chrome attaches your HoYoLAB login cookies to requests to the official API. The extension does not directly read or store passwords or cookie values. Each person can use the same extension package with their own account.
