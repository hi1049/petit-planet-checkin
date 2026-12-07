# Petit Planet Daily Check-In

[한국어](./README.md) · **English** · [日本語](./README.ja.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md)

This unofficial Chrome extension claims your daily Petit Planet reward using the HoYoLAB account signed in to your current Chrome profile. It checks in automatically while you’re signed in and sends a Chrome notification if you need to sign in again. [Official HoYoLAB check-in page](https://act.hoyolab.com/planet/mx-community/signin/index.html?lang=en-us#/pages/index?act_id=e202611201450041&biz=planet)

## Installation

Requires **Google Chrome 120 or later** on desktop.

1. On GitHub, choose **Code → Download ZIP**. Extract the ZIP to a folder you plan to keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`. You can load the files directly without installing dependencies or running a build.
4. The first check runs after installation. Open **Petit Planet Daily Check-In** from Chrome’s extensions menu to see the result and when it was last checked.

To update, replace the files in the folder you originally selected. Then open `chrome://extensions` and click **Reload** on the extension’s card.

## Display language

Use the menu in the upper-right corner of the popup to choose **한국어, English, 日本語, 简体中文, or 繁體中文**. The status, buttons, and date format update immediately. Notifications and the official check-in page opened from the extension also use your selection. Chrome saves this preference in the current profile.

The extension initially uses Chrome’s display language and falls back to English if that language is unsupported. All display languages use the same check-in schedule.

## Schedule and accounts

- **Automatic check-in.** The event day resets at midnight (UTC+8). The extension schedules its check one minute later, at **00:01 (UTC+8)**, or **01:01 in Korea**. If Chrome was closed, the extension checks the current event day when Chrome next starts. If your computer was asleep, it checks after the computer wakes.
- **Sign-in required.** Click the notification to open the official page and sign in to HoYoLAB. The extension will check again automatically. To check immediately, click **Check in now** in the popup.
- **Switching accounts.** After you switch HoYoLAB accounts in the same Chrome profile, the popup may still show the previous account’s result. Click **Check in now** to check the current account and claim its reward if needed.
- **Verification or connection issues.** If HoYoLAB asks for additional verification, complete it on the official page. After a network error, the extension normally retries in 15 minutes.

## Today's Greenmarket

Open the popup to see which crops the market is buying from your current character, how many coins each is worth, and the time until the next reset. While the market is tallying prices, the popup shows any percentage changes the market provides. If prompted, sign in or select your character on the official page, then reopen the popup. [Starmigo Market](https://act.hoyoverse.com/planet/event/e20261204market-r3pqf8/?lang=en-us)

The **best price** for each crop is the highest offer in the current market results from another planet with a public Star Code. Click the price to copy that planet’s **Star Code**. Use the refresh button on the market card to check a fresh set of listings.

## How the extension works

| File | Purpose |
| --- | --- |
| [manifest.json](./manifest.json) | Declares the Manifest V3 configuration, minimum Chrome version, permissions, and background service worker. |
| [background.js](./background.js) | Schedules checks, calls the HoYoLAB API, handles retries, and updates notifications and the toolbar badge. |
| [market.js](./market.js) | Reads current crop prices and the reset time from the official market. |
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
