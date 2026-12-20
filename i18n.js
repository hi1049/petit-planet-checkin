"use strict";

(() => {
  const languages = Object.freeze({
    "ko-kr": "한국어",
    "en-us": "English",
    "ja-jp": "日本語",
    "zh-cn": "简体中文",
    "zh-tw": "繁體中文",
  });

  // The market can return any of these localized names, regardless of the
  // language selected later in the popup.
  const crops = [
    { "ko-kr": "밀", "en-us": "Wheat", "ja-jp": "小麦", "zh-cn": "小麦", "zh-tw": "小麥" },
    { "ko-kr": "벼", "en-us": "Rice", "ja-jp": "イネ", "zh-cn": "水稻", "zh-tw": "水稻" },
    { "ko-kr": "고추", "en-us": "Pepper", "ja-jp": "トウガラシ", "zh-cn": "辣椒", "zh-tw": "辣椒" },
    { "ko-kr": "토마토", "en-us": "Tomato", "ja-jp": "トマト", "zh-cn": "番茄", "zh-tw": "番茄" },
    { "ko-kr": "당근", "en-us": "Carrot", "ja-jp": "ニンジン", "zh-cn": "胡萝卜", "zh-tw": "胡蘿蔔" },
    { "ko-kr": "감자", "en-us": "Potato", "ja-jp": "ジャガイモ", "zh-cn": "土豆", "zh-tw": "馬鈴薯" },
    { "ko-kr": "딸기", "en-us": "Strawberry", "ja-jp": "イチゴ", "zh-cn": "草莓", "zh-tw": "草莓" },
    { "ko-kr": "멜론", "en-us": "Melon", "ja-jp": "メロン", "zh-cn": "甜瓜", "zh-tw": "甜瓜" },
    { "ko-kr": "패션프루트", "en-us": "Passion Fruit", "ja-jp": "パッションフルーツ", "zh-cn": "百香果", "zh-tw": "百香果" },
    { "ko-kr": "파인애플", "en-us": "Pineapple", "ja-jp": "パイナップル", "zh-cn": "菠萝", "zh-tw": "鳳梨" },
    { "ko-kr": "양배추", "en-us": "Cabbage", "ja-jp": "キャベツ", "zh-cn": "卷心菜", "zh-tw": "高麗菜" },
    { "ko-kr": "옥수수", "en-us": "Corn", "ja-jp": "トウモロコシ", "zh-cn": "玉米", "zh-tw": "玉米" },
    { "ko-kr": "오이", "en-us": "Cucumber", "ja-jp": "キュウリ", "zh-cn": "黄瓜", "zh-tw": "小黃瓜" },
    { "ko-kr": "가지", "en-us": "Eggplant", "ja-jp": "ナス", "zh-cn": "茄子", "zh-tw": "茄子" },
    { "ko-kr": "마늘", "en-us": "Garlic", "ja-jp": "ニンニク", "zh-cn": "大蒜", "zh-tw": "大蒜" },
    { "ko-kr": "용과", "en-us": "Dragon Fruit", "ja-jp": "ドラゴンフルーツ", "zh-cn": "火龙果", "zh-tw": "火龍果" },
    { "ko-kr": "블루베리", "en-us": "Blueberry", "ja-jp": "ブルーベリー", "zh-cn": "蓝莓", "zh-tw": "藍莓" },
  ];

  const gradePrefixes = [
    { "ko-kr": "비실한 ", "en-us": "Stunted ", "ja-jp": "小さな", "zh-cn": "瘦小", "zh-tw": "瘦小" },
    { "ko-kr": "특이한 ", "en-us": "Strange ", "ja-jp": "変わった", "zh-cn": "奇异", "zh-tw": "奇異" },
    { "ko-kr": "풍성한 ", "en-us": "Plump ", "ja-jp": "大きな", "zh-cn": "丰硕", "zh-tw": "豐碩" },
    { "ko-kr": "환상의 ", "en-us": "Dreamcrown ", "ja-jp": "夢幻の王様", "zh-cn": "梦幻果王", "zh-tw": "夢幻果王" },
  ];

  // Index complete names, so a crop name inside an unrelated item is never replaced.
  const cropsByName = new Map();
  function indexCrop(names) {
    for (const name of Object.values(names)) cropsByName.set(name.toLowerCase(), names);
  }

  for (const crop of crops) {
    indexCrop(crop);
    for (const prefix of gradePrefixes) {
      const names = {};
      for (const locale of Object.keys(languages)) names[locale] = prefix[locale] + crop[locale];
      // The Korean collection uses a shorter prefix for this one crop.
      if (names["ko-kr"] === "환상의 멜론") {
        cropsByName.set("환상의 멜론", names);
        names["ko-kr"] = "환상 멜론";
      }
      indexCrop(names);
    }
  }

  // The harvested item and the market crop have different labels for rice.
  for (const alias of ["쌀", "米", "稻米"]) cropsByName.set(alias, cropsByName.get("벼"));

  function cropName(language, name) {
    if (typeof name !== "string") return name;
    const key = name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
    return cropsByName.get(key)?.[resolveLanguage(language)] ?? name;
  }

  const messages = {
    "ko-kr": {
      game: "쁘띠플래닛",
      heading: "일일 출석체크",
      languageLabel: "언어",
      installedVersion: "설치된 버전",
      updateAvailable: "v{version} 업데이트 보기",
      latestRelease: "GitHub에서 최신 릴리스 확인",
      loading: "출석 기록을 불러오는 중",
      lastChecked: "마지막 확인",
      nextCheck: "다음 확인",
      nextRetry: "다음 재시도",
      newDay: "새 출석일이 시작됐습니다. 곧 자동으로 확인합니다.",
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
      marketTitle: "오늘의 채소 시장",
      marketLink: "공식 채소 시장 열기",
      marketLoading: "오늘의 시세를 불러오는 중입니다.",
      marketLogin: "시세를 보려면 공식 시장에서 로그인해 주세요.",
      marketRole: "게임 캐릭터를 찾을 수 없습니다. 공식 시장에서 연결된 캐릭터를 확인해 주세요.",
      marketEmpty: "현재 공개된 작물 시세가 없습니다.",
      marketError: "시세를 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.",
      marketTrends: "가격 집계 중이라 변동률을 표시합니다. 현재 가격은 게임에서 확인해 주세요.",
      marketCoin: "{price}코인",
      marketCoins: "{price}코인",
      marketReset: "다음 갱신 {time}",
      marketRemaining: "남은 시간 {time}",
      marketRetry: "다시 시도",
      offerRefresh: "이전에 본 플래닛을 제외하고 작물별 최고가 다시 찾기",
      offerHint: "클릭하면 별하늘 코드 복사",
      offerExhausted: "다른 매물 없음",
      offerLabel: "{name}(최고가)",
      offerCopy: "{name} {price} · 남은 공개 매물 중 최고가. 클릭하면 별하늘 코드를 복사합니다.",
      offerCopied: "{name} · 별하늘 코드를 복사했습니다.",
      offerDelta: "내 매입가 대비 개당 {delta}코인",
      offerCodeLabel: "별하늘 코드",
      offerCopyError: "코드를 직접 복사하세요",
      offerLoading: "조회 중…",
      offerEmpty: "공개 매물 없음",
      offerError: "조회 실패",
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
      installedVersion: "Installed version",
      updateAvailable: "Update available · v{version}",
      latestRelease: "View the latest release on GitHub",
      loading: "Loading check-in status",
      lastChecked: "Last checked",
      nextCheck: "Next check",
      nextRetry: "Next retry",
      newDay: "A new check-in day has started. The next check will run shortly.",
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
      marketTitle: "Today's Greenmarket",
      marketLink: "Open the official market",
      marketLoading: "Loading today’s prices…",
      marketLogin: "Sign in on the official market page to see prices.",
      marketRole: "No game character was found. Check your linked character on the official market page.",
      marketEmpty: "No crop prices are available right now.",
      marketError: "Couldn’t load market prices. Please try again.",
      marketTrends: "Prices are being compiled. These percentages show the price changes. Check the game for current prices.",
      marketCoin: "{price} coin",
      marketCoins: "{price} coins",
      marketReset: "Next update {time}",
      marketRemaining: "Time left {time}",
      marketRetry: "Retry",
      offerRefresh: "Find the best offer for each crop from a different planet",
      offerHint: "Click to copy the Star Code",
      offerExhausted: "No other offers",
      offerLabel: "{name} (best)",
      offerCopy: "{name}, {price}. Best remaining public offer. Click to copy the Star Code.",
      offerCopied: "{name} · Star Code copied.",
      offerDelta: "{delta} coins per item compared with your price",
      offerCodeLabel: "Star Code",
      offerCopyError: "Copy code manually",
      offerLoading: "Loading…",
      offerEmpty: "No public offer",
      offerError: "Unavailable",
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
      installedVersion: "インストール済みのバージョン",
      updateAvailable: "アップデート v{version} を確認",
      latestRelease: "GitHub で最新リリースを確認",
      loading: "受け取り状況を読み込み中",
      lastChecked: "最終確認",
      nextCheck: "次回確認",
      nextRetry: "次回再試行",
      newDay: "日付が変わりました。まもなく自動で確認します。",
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
      marketTitle: "今日の青果市",
      marketLink: "公式の青果市を開く",
      marketLoading: "今日の相場を読み込み中です。",
      marketLogin: "相場を見るには、公式の青果市でログインしてください。",
      marketRole: "ゲームキャラクターが見つかりません。公式の青果市で連携中のキャラクターをご確認ください。",
      marketEmpty: "現在公開されている作物の価格はありません。",
      marketError: "相場を読み込めませんでした。もう一度お試しください。",
      marketTrends: "価格を集計中のため、変動率を表示しています。現在の価格はゲーム内でご確認ください。",
      marketCoin: "{price}コイン",
      marketCoins: "{price}コイン",
      marketReset: "次回更新 {time}",
      marketRemaining: "残り {time}",
      marketRetry: "再試行",
      offerRefresh: "表示済みのプラネットを除いて作物ごとの最高値を再検索",
      offerHint: "クリックで星空コードをコピー",
      offerExhausted: "他の候補なし",
      offerLabel: "{name}（最高値）",
      offerCopy: "{name} {price}。残りの候補の最高値です。クリックして星空コードをコピーします。",
      offerCopied: "{name}の星空コードをコピーしました。",
      offerDelta: "自分の買取価格との差は1個あたり{delta}コイン",
      offerCodeLabel: "星空コード",
      offerCopyError: "コードを手動でコピー",
      offerLoading: "取得中…",
      offerEmpty: "公開情報なし",
      offerError: "取得失敗",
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
      installedVersion: "已安装的版本",
      updateAvailable: "查看新版本 v{version}",
      latestRelease: "在 GitHub 查看最新版本",
      loading: "正在读取签到记录",
      lastChecked: "上次检查",
      nextCheck: "下次检查",
      nextRetry: "下次重试",
      newDay: "新的签到日已开始，即将自动检查。",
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
      marketTitle: "今日菜市",
      marketLink: "打开官方市集",
      marketLoading: "正在加载今日行情…",
      marketLogin: "请在官方市集页面登录后查看行情。",
      marketRole: "未找到游戏角色，请在官方市集页面确认已绑定的角色。",
      marketEmpty: "暂无作物报价。",
      marketError: "行情加载失败，请稍后重试。",
      marketTrends: "价格统计中，目前显示的是涨跌幅。请在游戏内查看当前价格。",
      marketCoin: "{price} 游戏币",
      marketCoins: "{price} 游戏币",
      marketReset: "下次更新 {time}",
      marketRemaining: "剩余 {time}",
      marketRetry: "重试",
      offerRefresh: "排除已显示的星球，重新查找每种作物的最高价",
      offerHint: "点击复制星空码",
      offerExhausted: "暂无其他报价",
      offerLabel: "{name}（最高价）",
      offerCopy: "{name}，{price}。剩余公开报价中的最高价。点击复制星空码。",
      offerCopied: "已复制{name}报价对应的星空码。",
      offerDelta: "与自己的收购价相比，每件相差 {delta} 游戏币",
      offerCodeLabel: "星空码",
      offerCopyError: "请手动复制星空码",
      offerLoading: "查询中…",
      offerEmpty: "暂无公开报价",
      offerError: "查询失败",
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
      installedVersion: "已安裝的版本",
      updateAvailable: "查看新版本 v{version}",
      latestRelease: "在 GitHub 查看最新版本",
      loading: "正在讀取簽到紀錄",
      lastChecked: "上次檢查",
      nextCheck: "下次檢查",
      nextRetry: "下次重試",
      newDay: "新的簽到日已開始，即將自動檢查。",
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
      marketTitle: "今日農市",
      marketLink: "開啟官方市集",
      marketLoading: "正在載入今日行情…",
      marketLogin: "請先在官方市集頁面登入，即可查看行情。",
      marketRole: "找不到遊戲角色，請在官方市集頁面確認已連結的角色。",
      marketEmpty: "目前沒有作物報價。",
      marketError: "無法載入行情，請稍後再試。",
      marketTrends: "價格統計中，目前顯示漲跌幅。請在遊戲內查看目前的價格。",
      marketCoin: "{price} 遊戲幣",
      marketCoins: "{price} 遊戲幣",
      marketReset: "下次更新 {time}",
      marketRemaining: "剩餘 {time}",
      marketRetry: "再試一次",
      offerRefresh: "排除已顯示的星球，重新查詢每種作物的最高價",
      offerHint: "點選即可複製星空碼",
      offerExhausted: "暫無其他報價",
      offerLabel: "{name}（最高價）",
      offerCopy: "{name}，{price}。剩餘公開報價中的最高價。點選即可複製星空碼。",
      offerCopied: "已複製{name}報價對應的星空碼。",
      offerDelta: "與自己的收購價相比，每件相差 {delta} 遊戲幣",
      offerCodeLabel: "星空碼",
      offerCopyError: "請手動複製星空碼",
      offerLoading: "查詢中…",
      offerEmpty: "暫無公開報價",
      offerError: "查詢失敗",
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

  globalThis.PlanetI18n = Object.freeze({ languages, resolveLanguage, getLanguage, t, stateMessage, cropName });
})();
