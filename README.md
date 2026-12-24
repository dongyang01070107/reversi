# 黑白棋 Reversi｜鋼琴社琴房

作者：視傳四勤 121253015 陳冬昀

[遊戲網站](https://dongyang01070107.github.io/reversi/) · [GitHub 原始碼](https://github.com/dongyang01070107/reversi)

八乘八黑白棋遊戲，支援同一台裝置練習與透過房間代碼連線對戰。

## 遊戲規則

1. 黑方先手，雙方輪流落子。
2. 在橫、直或斜線上夾住一個或多個對方棋子，才可落子；被夾住的棋子翻成己方顏色。
3. 圈點標示合法位置。當前玩家無合法位置時自動跳過。
4. 雙方都無法落子時結束，棋子較多的一方獲勝；同數為和局。

## 操作與本機啟動

直接開啟網站，輸入暱稱後按「開房」，將四碼房間代碼或邀請連結交給對手。對手輸入代碼並按「加入房間」，或開啟邀請連結。雙方須保持頁面開啟，且能連到 PeerJS 服務。也可選擇「同一台練習」。

本機預覽需要 Node.js：

```sh
npm start
```

開啟終端顯示的網址。預設為 `http://127.0.0.1:4173`。

## 專案架構

| 檔案 | 職責 |
| --- | --- |
| `index.html` | 頁面結構、棋盤、對局控制與署名；載入 PeerJS。 |
| `style.css` | 頁面、棋盤、棋子與響應式樣式。 |
| `ui.js` | 畫面更新、按鈕與落子事件、房間流程、裁判狀態同步。 |
| `game.js` | 建立棋盤、合法落點、翻棋、跳過回合與勝負計算。 |
| `net.js` | 使用 PeerJS 建立 WebRTC 資料通道，處理房間、心跳及斷線。 |
| `server.js` | 本機靜態預覽伺服器。GitHub Pages 直接提供靜態檔案。 |
| `game.test.js` | 遊戲規則的 Node.js 測試。 |
| `package.json` | Node.js 模組設定與 `start`、`test` 指令。 |
| `README.md` | 遊戲說明與訊息格式。 |
| `.gitignore` | 排除本機環境設定、記錄與依賴目錄。 |

### 開房方當裁判

開房方固定為黑方，加入方為白方。PeerJS 用房間代碼找到房主，兩個瀏覽器建立 WebRTC 資料通道後交換暱稱。房主建立初始狀態並傳給加入方。黑方落子由房主直接交給 `applyMove`；白方送出座標，由房主依目前回合與棋盤驗證。合法時房主更新棋盤、計分與回合，傳送完整 `state`；不合法則回傳 `reject`。加入方收到 `state` 後更新畫面。對局結束後雙方送出重玩意願，房主在雙方同意後建立新局並同步。這是由房主瀏覽器執行的裁判，房主離線會中斷對局。

### 資料通道訊息格式

訊息以 JSON 字串透過 PeerJS DataConnection 傳送。`row`、`col` 從 0 開始，範圍為 0–7；`B`、`W` 分別代表黑、白。下表的 `state` 例子以 `…` 省略棋盤內容。

| type | 誰送給誰 | 欄位 | 例子 |
| --- | --- | --- | --- |
| `hello` | 雙方互送 | `nickname`：暱稱 | `{"type":"hello","nickname":"黑方"}` |
| `move` | 白方 → 房主 | `row`、`col`：落子座標 | `{"type":"move","row":3,"col":2}` |
| `state` | 房主 → 白方 | `state`：`board`、`turn`、`legalMoves`、`finished`、`black`、`white`、`winner`、`notice` | `{"type":"state","state":{"board":[…],"turn":"B","legalMoves":[{"row":2,"col":3}],"finished":false,"black":2,"white":2,"winner":null,"notice":""}}` |
| `reject` | 房主 → 白方 | `reason`：拒絕原因 | `{"type":"reject","reason":"此位置已有棋子"}` |
| `restart` | 雙方互送 | `ready`：是否同意再來一局 | `{"type":"restart","ready":true}` |
| `ping` | 雙方互送 | 無 | `{"type":"ping"}` |
| `pong` | 收到 `ping` 的一方 → 對方 | 無 | `{"type":"pong"}` |
| `bye` | 離開的一方 → 對方 | 無 | `{"type":"bye"}` |

`board` 是八乘八陣列，格值為 `B`、`W` 或 `null`；`turn` 為 `B`、`W`，結束時為 `null`。`legalMoves` 是含 `row`、`col` 的物件陣列。`winner` 未結束時為 `null`，結束時為 `B`、`W` 或 `draw`。心跳每兩秒送出；超過六秒未收到資料會判定離線。
