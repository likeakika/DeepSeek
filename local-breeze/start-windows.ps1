#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$RootDir    = Split-Path -Parent $PSScriptRoot
$RuntimeDir = Join-Path $PSScriptRoot 'runtime'
$ModelsDir  = Join-Path $PSScriptRoot 'models'
$VoicesDir  = Join-Path $RootDir 'resource\breeze-voices'

$RuntimeVer = 'v0.1.7'
$RuntimeUrl = "https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases/download/$RuntimeVer/breeze-tts-2-$RuntimeVer-windows-x64-vulkan.zip"
$RuntimeZip = Join-Path $PSScriptRoot "breeze-$RuntimeVer-win-x64-vulkan.zip"

$Models = @{
    '1' = @{
        Name  = 'Q8_0 (3.57 GB，推薦 4GB+ 顯存，音質最佳)'
        File  = 'breeze-tts-2-q8_0.gguf'
        Url   = 'https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/breeze-tts-2-q8_0.gguf'
    }
    '2' = @{
        Name  = 'Q4_K (2.54 GB，適合 3-4GB 顯存或純 CPU)'
        File  = 'breeze-tts-2-q4_k.gguf'
        Url   = 'https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/breeze-tts-2-q4_k.gguf'
    }
}

Write-Host ''
Write-Host '======================================================' -ForegroundColor Cyan
Write-Host '  藍色大肥魚本機語音服務 (Breeze TTS 2 + dafeiyu.breeze)' -ForegroundColor Cyan
Write-Host '======================================================' -ForegroundColor Cyan
Write-Host '注意：Breeze TTS 2 模型權重僅供研究與非商業使用。' -ForegroundColor Yellow
Write-Host ''

New-Item -ItemType Directory -Force -Path $RuntimeDir, $ModelsDir | Out-Null

# 1. Choose or reuse GGUF model
$existingQ8 = Join-Path $ModelsDir $Models['1'].File
$existingQ4 = Join-Path $ModelsDir $Models['2'].File
$selected = $null

if (Test-Path $existingQ8) {
    $selected = $Models['1']
    Write-Host "[已偵測到現有模型] $($selected.File)" -ForegroundColor Green
} elseif (Test-Path $existingQ4) {
    $selected = $Models['2']
    Write-Host "[已偵測到現有模型] $($selected.File)" -ForegroundColor Green
} else {
    Write-Host '請選擇要下載的 Breeze TTS 2 模型版本：'
    Write-Host "  1) $($Models['1'].Name)"
    Write-Host "  2) $($Models['2'].Name)"
    $choice = Read-Host '請輸入 1 或 2（預設 1）'
    if ($choice -ne '2') { $choice = '1' }
    $selected = $Models[$choice]
}

$ModelPath = Join-Path $ModelsDir $selected.File

# 2. Download Breeze-TTS-2.cpp Windows Vulkan runtime if missing
$ServerExe = Get-ChildItem -Path $RuntimeDir -Filter 'breeze-server.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $ServerExe) {
    Write-Host ''
    Write-Host "[1/2] 正在下載 Breeze-TTS-2.cpp $RuntimeVer (約 73 MB)..." -ForegroundColor Cyan
    curl.exe -L --fail --retry 3 -C - -o $RuntimeZip $RuntimeUrl
    Write-Host '正在解壓縮執行檔...' -ForegroundColor Cyan
    Expand-Archive -Path $RuntimeZip -DestinationPath $RuntimeDir -Force
    Remove-Item -Force $RuntimeZip -ErrorAction SilentlyContinue
    $ServerExe = Get-ChildItem -Path $RuntimeDir -Filter 'breeze-server.exe' -Recurse | Select-Object -First 1
    if (-not $ServerExe) {
        throw "解壓後找不到 breeze-server.exe，請檢查 $RuntimeDir"
    }
}

# 3. Download GGUF model if missing
if (-not (Test-Path $ModelPath)) {
    Write-Host ''
    Write-Host "[2/2] 正在下載 $($selected.File)（支援斷點續傳）..." -ForegroundColor Cyan
    curl.exe -L --fail --retry 3 -C - -o "$ModelPath.part" $selected.Url
    Move-Item -Force "$ModelPath.part" $ModelPath
}

Write-Host ''
Write-Host '正在啟動本機大肥魚語音服務 (http://127.0.0.1:8080)...' -ForegroundColor Green
Write-Host "音色目錄：$VoicesDir"
Write-Host '啟動完成後會自動開啟 https://likeakika.github.io/DeepSeek/?engine=breeze' -ForegroundColor Cyan
Write-Host '（若沒有獨立顯卡或 Vulkan 失敗，可改加 --cpu 參數執行）' -ForegroundColor DarkGray
Write-Host ''

# Background health watcher to open browser once Breeze finishes warmup
Start-Job -ScriptBlock {
    for ($i = 0; $i -lt 45; $i++) {
        Start-Sleep -Seconds 1
        try {
            $resp = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/health' -TimeoutSec 1 -UseBasicParsing
            if ($resp.StatusCode -eq 200) {
                Start-Process 'https://likeakika.github.io/DeepSeek/?engine=breeze'
                break
            }
        } catch {}
    }
} | Out-Null

& $ServerExe.FullName $ModelPath `
    --host 127.0.0.1 `
    --port 8080 `
    --voices-dir $VoicesDir `
    --cors `
    --webui
