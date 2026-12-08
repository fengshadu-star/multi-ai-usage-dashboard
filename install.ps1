$ErrorActionPreference = 'Stop'

$PluginName = 'multi-ai-usage-dashboard'
$RepoSlug = 'fengshadu-star/multi-ai-usage-dashboard'
$TargetDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\$PluginName"

Write-Host "`n[1/4] 检查 Node.js 运行环境 (需 v22.5+ 以支持内置 node:sqlite)..." -ForegroundColor Cyan
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "未检测到 Node.js！请先前往 https://nodejs.org/ 安装 Node.js 22.5+ (推荐 LTS/最新版) 后重试。" -ForegroundColor Red
    exit 1
}

$verRaw = (& node -v).Trim().TrimStart('v')
$parts = $verRaw.Split('.')
$major = [int]$parts[0]
$minor = if ($parts.Length -gt 1) { [int]$parts[1] } else { 0 }
if ($major -lt 22 -or ($major -eq 22 -and $minor -lt 5)) {
    Write-Host "当前 Node.js 版本为 v$verRaw，本插件需要 v22.5.0 及以上版本（依赖内置 node:sqlite）。请升级后重试。" -ForegroundColor Red
    exit 1
}
Write-Host "Node.js v$verRaw 检测通过。" -ForegroundColor Green

$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$LocalManifest = Join-Path $ScriptDir 'plugin.json'
$TempDir = $null

try {
    if (Test-Path $LocalManifest) {
        Write-Host "`n[2/4] 使用本地安装包目录: $ScriptDir" -ForegroundColor Cyan
        $SourceDir = $ScriptDir
    } else {
        Write-Host "`n[2/4] 从 GitHub 下载最新版本 ($RepoSlug)..." -ForegroundColor Cyan
        $TempDir = Join-Path $env:TEMP "ai-usage-install-$([guid]::NewGuid().ToString('N').Substring(0,8))"
        New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
        $ZipPath = Join-Path $TempDir 'repo.zip'
        $ZipUrl = "https://github.com/$RepoSlug/archive/refs/heads/main.zip"
        Invoke-WebRequest -Uri $ZipUrl -OutFile $ZipPath -UseBasicParsing
        Expand-Archive -Path $ZipPath -DestinationPath $TempDir -Force
        $Extracted = Get-ChildItem $TempDir -Directory | Select-Object -First 1
        if (-not $Extracted) { throw "解压失败，未找到项目目录。" }
        $SourceDir = $Extracted.FullName
    }

    Write-Host "`n[3/4] 安装插件至: $TargetDir" -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
    $Exclude = @('.git', '*.zip', '.DS_Store', 'Thumbs.db')
    Get-ChildItem -Path $SourceDir -Force | Where-Object {
        $name = $_.Name
        -not ($Exclude | Where-Object { $name -like $_ })
    } | ForEach-Object {
        Copy-Item -Path $_.FullName -Destination $TargetDir -Recurse -Force
    }

    Write-Host "`n[4/4] 检查依赖与前端构建产物..." -ForegroundColor Cyan
    Push-Location $TargetDir
    try {
        if (-not (Test-Path (Join-Path $TargetDir 'node_modules\@modelcontextprotocol\sdk'))) {
            Write-Host "正在安装运行依赖 (npm install --omit=dev)..." -ForegroundColor Yellow
            & cmd /c "npm install --omit=dev"
            if ($LASTEXITCODE -ne 0) { throw "npm install 失败，请检查网络连接。" }
        }
        if (-not (Test-Path (Join-Path $TargetDir 'dist\app.html'))) {
            if (Test-Path (Join-Path $TargetDir 'node_modules\esbuild')) {
                & node src/build.mjs
            } else {
                & cmd /c "npm install"
                & node src/build.mjs
            }
        }
    } finally {
        Pop-Location
    }

    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host "  安装成功！" -ForegroundColor Green
    Write-Host "  插件路径: $TargetDir" -ForegroundColor Gray
    Write-Host "  下一步：重启 Antigravity（或在 Customizations -> Plugins 中启用），" -ForegroundColor White
    Write-Host "  然后在对话中直接发送：打开多 AI 用量看板" -ForegroundColor Cyan
    Write-Host "============================================================`n" -ForegroundColor Green
} finally {
    if ($TempDir -and (Test-Path $TempDir)) {
        Remove-Item -Recurse -Force $TempDir -ErrorAction SilentlyContinue
    }
}
