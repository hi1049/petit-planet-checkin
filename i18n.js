"use strict";

(() => {
  const languages = Object.freeze({
    "ko-kr": "한국어",
    "en-us": "English",
    "ja-jp": "日本語",
    "zh-cn": "简体中文",
    "zh-tw": "繁體中文",
  });

  const messages = {
    "ko-kr": {
      game: "쁘띠플래닛",
      heading: "일일 출석체크",
      languageLabel: "언어",
      loading: "출석 기록을 불러오는 중",
      lastChecked: "마지막 확인",
      checkNow: "지금 출석 확인",
      openPage: "공식 출석 페이지 열기",
      loginButton: "HoYoLAB 로그인하기",
      noCheck: "아직 없음",
      checking: "출석 확인 중",
      idleTitle: "출석 확인 대기",
      successTitle: "출석 완료",
      loginTitle: "로그인 필요",
      actionTitle: "직접 확인 필요",
      errorTitle: "출석 확인 실패",
      unavailableTitle: "확장 프로그램 응답 없음",
      unavailableMessage: "잠시 후 다시 확인해 주세요.",
      openError: "공식 출석 페이지를 열 수 없습니다. 다시 시도해 주세요.",
      saveError: "언어 설정을 저장할 수 없습니다. 다시 시도해 주세요.",
      alreadyDone: "오늘은 이미 출석했습니다.",
      done: "오늘 출석을 완료했습니다.",
      loginRequired: "공식 출석 페이지에서 HoYoLAB에 로그인해 주세요. 로그인 후 자동으로 출석을 다시 확인합니다.",
      verify: "공식 출석 페이지에서 추가 인증을 완료해 주세요.",
      forbidden: "HoYoLAB이 요청을 제한했습니다. 공식 출석 페이지에서 확인해 주세요.",
      httpError: "HoYoLAB 서버 오류(HTTP {code})가 발생했습니다. 잠시 후 자동으로 다시 확인합니다.",
      systemError: "HoYoLAB 서버가 일시적으로 응답하지 않습니다. 잠시 후 자동으로 다시 확인합니다.",
      businessError: "HoYoLAB이 요청을 처리하지 못했습니다(코드 {code}). 공식 출석 페이지에서 확인해 주세요.",
      unconfirmed: "출석 요청을 보냈지만 완료 여부를 확인할 수 없습니다. 잠시 후 자동으로 다시 확인합니다.",
      networkError: "HoYoLAB에 연결할 수 없습니다. 잠시 후 자동으로 다시 확인합니다.",
      actionRequired: "공식 출석 페이지에서 출석 상태를 확인해 주세요.",
      loginNotice: "쁘띠플래닛 · HoYoLAB 로그인 필요",
      actionNotice: "쁘띠플래닛 · 출석 확인 필요",
      noticeHint: "알림을 누르면 공식 출석 페이지가 열립니다.",
    },
    "en-us": {
      game: "Petit Planet",
      heading: "Daily Check-In",
      languageLabel: "Language",
      loading: "Loading check-in status",
      lastChecked: "Last checked",
      checkNow: "Check in now",
      openPage: "Open check-in page",
      loginButton: "Sign in to HoYoLAB",
      noCheck: "Never",
      checking: "Checking attendance",
      idleTitle: "Waiting to check in",
      successTitle: "Checked in",
      loginTitle: "Sign-in required",
      actionTitle: "Action needed",
      errorTitle: "Couldn’t confirm check-in",
      unavailableTitle: "Extension unavailable",
      unavailableMessage: "Please try again in a moment.",
      openError: "Couldn’t open the official check-in page. Please try again.",
      saveError: "Couldn’t save your language setting. Please try again.",
      alreadyDone: "You’ve already checked in today.",
      done: "You’re checked in for today.",
      loginRequired: "Sign in to HoYoLAB on the official check-in page. The extension will check again automatically.",
      verify: "Complete the verification on the official check-in page.",
      forbidden: "HoYoLAB restricted this request. Open the official check-in page for details.",
      httpError: "HoYoLAB returned HTTP {code}. The extension will try again shortly.",
      systemError: "HoYoLAB is temporarily unavailable. The extension will try again shortly.",
      businessError: "HoYoLAB couldn’t process the request (code {code}). Open the official check-in page for details.",
      unconfirmed: "The request was sent, but HoYoLAB hasn’t confirmed your check-in. The extension will check again shortly.",
      networkError: "Couldn’t connect to HoYoLAB. The extension will try again shortly.",
      actionRequired: "Check your status on the official check-in page.",
      loginNotice: "Petit Planet · Sign in to HoYoLAB",
      actionNotice: "Petit Planet · Check-in needs attention",
      noticeHint: "Click this notification to open the official check-in page.",
    },
    "ja-jp": {
      game: "プチプラネット",
      heading: "ログインボーナス",
      languageLabel: "言語",
      loading: "受け取り状況を読み込み中",
      lastChecked: "最終確認",
      checkNow: "今すぐ受け取りを確認",
      openPage: "公式の受け取りページを開く",
      loginButton: "HoYoLABにログイン",
      noCheck: "未確認",
      checking: "受け取り状況を確認中",
      idleTitle: "確認待ち",
      successTitle: "受け取り完了",
      loginTitle: "ログインが必要です",
      actionTitle: "確認が必要です",
      errorTitle: "受け取り状況を確認できません",
      unavailableTitle: "拡張機能が応答しません",
      unavailableMessage: "しばらくしてからもう一度お試しください。",
      openError: "公式の受け取りページを開けませんでした。もう一度お試しください。",
      saveError: "言語設定を保存できませんでした。もう一度お試しください。",
      alreadyDone: "本日のログインボーナスは受け取り済みです。",
      done: "本日のログインボーナスを受け取りました。",
      loginRequired: "公式の受け取りページでHoYoLABにログインしてください。ログイン後、自動で受け取り状況を確認します。",
      verify: "公式の受け取りページで追加認証を完了してください。",
      forbidden: "HoYoLABでリクエストが制限されました。公式の受け取りページをご確認ください。",
      httpError: "HoYoLABでHTTPエラー（{code}）が発生しました。しばらくしてから自動で再試行します。",
      systemError: "現在、HoYoLABが応答していません。しばらくしてから自動で再試行します。",
      businessError: "HoYoLABでリクエストを処理できませんでした（コード {code}）。公式の受け取りページをご確認ください。",
      unconfirmed: "リクエストを送信しましたが、受け取りを確認できませんでした。しばらくしてから自動で再確認します。",
      networkError: "HoYoLABに接続できませんでした。しばらくしてから自動で再試行します。",
      actionRequired: "公式の受け取りページで受け取り状況をご確認ください。",
      loginNotice: "プチプラネット · HoYoLABへのログインが必要です",
      actionNotice: "プチプラネット · 受け取り状況をご確認ください",
      noticeHint: "通知をクリックすると公式の受け取りページが開きます。",
    },
    "zh-cn": {
      game: "星布谷地",
      heading: "每日签到",
      languageLabel: "语言",
      loading: "正在读取签到记录",
      lastChecked: "上次检查",
      checkNow: "立即检查签到",
      openPage: "打开官方签到页面",
      loginButton: "登录 HoYoLAB",
      noCheck: "尚未检查",
      checking: "正在检查签到状态",
      idleTitle: "等待检查签到状态",
      successTitle: "签到成功",
      loginTitle: "需要登录",
      actionTitle: "需要手动确认",
      errorTitle: "无法确认签到状态",
      unavailableTitle: "扩展程序未响应",
      unavailableMessage: "请稍后重试。",
      openError: "无法打开官方签到页面，请重试。",
      saveError: "无法保存语言设置，请重试。",
      alreadyDone: "今天已经签到。",
      done: "今日签到成功。",
      loginRequired: "请在官方签到页面登录 HoYoLAB。登录后，扩展程序将自动重新检查签到状态。",
      verify: "请在官方签到页面完成验证。",
      forbidden: "HoYoLAB 限制了此次请求，请前往官方签到页面查看。",
      httpError: "HoYoLAB 服务器返回 HTTP 错误 {code}，稍后将自动重试。",
      systemError: "HoYoLAB 服务器暂时无法响应，稍后将自动重试。",
      businessError: "HoYoLAB 无法处理此次请求（错误代码 {code}），请前往官方签到页面查看。",
      unconfirmed: "签到请求已发送，但尚未确认是否成功，稍后将自动重新检查。",
      networkError: "无法连接到 HoYoLAB，稍后将自动重试。",
      actionRequired: "请前往官方签到页面查看签到状态。",
      loginNotice: "星布谷地 · 需要登录 HoYoLAB",
      actionNotice: "星布谷地 · 请确认签到状态",
      noticeHint: "点击通知即可打开官方签到页面。",
    },
    "zh-tw": {
      game: "星布谷地",
      heading: "每日簽到",
      languageLabel: "語言",
      loading: "正在讀取簽到紀錄",
      lastChecked: "上次檢查",
      checkNow: "立即檢查簽到",
      openPage: "開啟官方簽到頁面",
      loginButton: "登入 HoYoLAB",
      noCheck: "尚未檢查",
      checking: "正在檢查簽到狀態",
      idleTitle: "等待檢查簽到狀態",
      successTitle: "簽到成功",
      loginTitle: "需要登入",
      actionTitle: "需要手動確認",
      errorTitle: "無法確認簽到狀態",
      unavailableTitle: "擴充功能沒有回應",
      unavailableMessage: "請稍後再試。",
      openError: "無法開啟官方簽到頁面，請再試一次。",
      saveError: "無法儲存語言設定，請再試一次。",
      alreadyDone: "今天已經簽到。",
      done: "今日簽到成功。",
      loginRequired: "請在官方簽到頁面登入 HoYoLAB。登入後，擴充功能會自動重新檢查簽到狀態。",
      verify: "請在官方簽到頁面完成驗證。",
      forbidden: "HoYoLAB 限制了這次請求，請前往官方簽到頁面查看。",
      httpError: "HoYoLAB 伺服器傳回 HTTP 錯誤 {code}，稍後會自動重試。",
      systemError: "HoYoLAB 伺服器暫時無法回應，稍後會自動重試。",
      businessError: "HoYoLAB 無法處理這次請求（錯誤代碼 {code}），請前往官方簽到頁面查看。",
      unconfirmed: "已送出簽到請求，但尚未確認是否成功，稍後會自動重新檢查。",
      networkError: "無法連線至 HoYoLAB，稍後會自動重試。",
      actionRequired: "請前往官方簽到頁面查看簽到狀態。",
      loginNotice: "星布谷地 · 需要登入 HoYoLAB",
      actionNotice: "星布谷地 · 請確認簽到狀態",
      noticeHint: "點選通知即可開啟官方簽到頁面。",
    },
  };

  function resolveLanguage(value) {
    if (typeof value !== "string" || !value.trim()) return "en-us";
    try {
      const locale = new Intl.Locale(value.trim().replaceAll("_", "-"));
      switch (locale.language) {
        case "ko": return "ko-kr";
        case "ja": return "ja-jp";
        case "zh": return locale.maximize().script === "Hant" ? "zh-tw" : "zh-cn";
        default: return "en-us";
      }
    } catch {
      return "en-us";
    }
  }

  async function getLanguage() {
    const { language } = await chrome.storage.local.get("language");
    return resolveLanguage(language || chrome.i18n.getUILanguage());
  }

  function t(language, key, params = {}) {
    const catalog = messages[resolveLanguage(language)];
    if (!Object.hasOwn(catalog, key)) return "";
    return catalog[key].replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ""));
  }

  function stateMessage(language, state) {
    const message = t(language, state.messageKey, state.params);
    if (state.detailLanguage === language && typeof state.detail === "string" && state.detail) {
      return [message, state.detail].filter(Boolean).join(" ");
    }
    return message;
  }

  globalThis.PlanetI18n = Object.freeze({ languages, resolveLanguage, getLanguage, t, stateMessage });
})();
