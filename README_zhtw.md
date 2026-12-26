[English](README.md) | [简体中文](README_zhcn.md) | *繁體中文*

# 派單模式

一個 DeepSeek Harness（DSH）bundle，新增 `multi-session` 模式預設，選單顯示為「派單模式」。用這個模式開的對話是唯讀的調度會話：它讀取檔案了解需求，把需求拆成相互獨立的任務，再用 `create_session` 工具為每個任務建立一個新對話。

## 功能

- 新增 `multi-session` 模式預設（模式選擇器裡顯示為「派單模式」）。
- 唯讀工具集：預設只掛官方檔案工具裡的 `read`、`glob`、`grep`，外加 `create_session`。不掛寫入、編輯、補丁、命令執行、聯網、子代理這些工具，並用工具守衛拒絕其他繼承來的工具名稱。
- `create_session` 有兩個必填參數 `title` 和 `message`。它按新會話預設設定建立一個普通對話：使用設定的預設模式、預設權限預設，並與目前對話使用同一個工作區或工作目錄。
- 新對話的標題會設為 `[被派單]` 加 `title`，例如 `[被派單]修改組織描述文件`。這是明確設定的使用者標題，自動標題產生不會把它覆蓋掉。
- `message` 作為新對話的第一則使用者訊息送進去，開頭帶一行來源說明，告訴新會話它是由派單模式自動建立的。
- 調度會話不等待新對話做完，只回傳新會話的 session id，方便你在側欄開啟。
- 同一個專案（同一個倉庫或工作區）只建立一個新會話，該專案的所有需求合併進同一則訊息；不同專案才分開建會話。

## 前置條件

- DSH 0.3.0-rc.4 或 0.3.x 更新版本。
- 提供 `sessionController` Host 服務的 Web 或 Desktop profile。

## 用法

1. 在**外掛**頁面安裝並啟用本 bundle。
2. 新建對話，在模式選擇器裡選擇派單模式。
3. 描述要做的事，例如某個專案有 3 個 bug、另一個專案有 3 個新功能需求。
4. 調度會話按需讀取上下文，把工作拆成獨立任務，每個任務呼叫一次 `create_session`。每個新對話都按預設模式和預設權限啟動，第一則訊息就是分配的任務。

## 設定

本 bundle 沒有外掛設定項。人格提示詞、唯讀工具清單與 `create_session` 行為寫在 `cordis.patch.yml` 和 `index.js` 裡。

## 從原始碼安裝

把倉庫放到本機目錄，例如 `D:\00FOL\dsh-multi-session`，然後在 DSH 的 desktop profile 用 plugin_manager 按 link 安裝：

```text
install_bundle target=link:D:/00FOL/dsh-multi-session
```

也可以把倉庫克隆到任意目錄後用絕對路徑或 `link:` 安裝。

## 開發

執行單元測試：

```console
npm test
```
