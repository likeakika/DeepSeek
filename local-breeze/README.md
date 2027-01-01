# 本機大肥魚語音服務（Breeze TTS 2 + `dafeiyu.breeze`）

本資料夾提供一鍵腳本，讓您在自己的電腦上啟動 **Breeze TTS 2** 本機語音引擎，並搭配 `resource/breeze-voices/` 中來自 [aotianlong041-creator/caiji12138](https://github.com/aotianlong041-creator/caiji12138) 的 15 個 MIT 授權音色檔（預設為 `dafeiyu.breeze`），直接驅動 **[藍色大肥魚玩偶](https://likeakika.github.io/DeepSeek/)** 3D 網頁即時說話與對嘴！

## 一鍵啟動方式

### Windows 10 / 11（x64）
1. 下載或 `git clone` 本儲存庫到電腦。
2. 進入 `local-breeze` 資料夾，**雙擊 `start-windows.bat`**。
3. 首次執行會請您選擇 `Q8_0`（3.57 GB，推薦 4 GB+ 顯存）或 `Q4_K`（2.54 GB，適合低顯存／CPU），自動下載執行檔與模型後即啟動 `http://127.0.0.1:8080` 並自動開啟 3D 玩偶網頁。

### Linux（x64）
```bash
chmod +x local-breeze/start-linux.sh
./local-breeze/start-linux.sh
# 若無 Vulkan GPU 可加上 --cpu：
./local-breeze/start-linux.sh --cpu
```

## 如何在 3D 玩偶網頁中切換？
- 只要本機 `127.0.0.1:8080` 正在執行，開啟 https://likeakika.github.io/DeepSeek/ 時網頁會**自動偵測並切換**到「**🐟 本機大肥魚 (Breeze)**」模式。
- 也可以手動點「偵測連線」，並自由切換 15 種 `.breeze` 音色與 5 種語氣演繹指令（例如「慵懶傲嬌（大肥魚）」、「開心活潑」、「溫柔撒嬌」）。
- 若平常不想開本機服務，切回「**🌐 瀏覽器 AI (Kokoro)**」即可免安裝直接發音。

## 授權說明
- 本啟動腳本與 `resource/breeze-voices/` 15 個 `.breeze` 音色檔（源自 [aotianlong041-creator/caiji12138](https://github.com/aotianlong041-creator/caiji12138)）：**MIT License**
- `HoppouAI/Breeze-TTS-2.cpp` 執行檔：**Apache-2.0 License**
- Breeze TTS 2 GGUF 模型權重：**Research & Non-Commercial License**（限個人研究與非商業使用，權重檔不隨本儲存庫分發，由腳本直接自 Hugging Face 下載）
