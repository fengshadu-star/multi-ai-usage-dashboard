# AIBillBox · AI 账单盒

**自动汇总 Antigravity、Claude、WorkBuddy、Codex、DeepSeek 的本地 AI 账单看板**

[![GitHub Release](https://img.shields.io/github/v/release/FineWaterAI/ai-bill-box?style=flat-square)](https://github.com/FineWaterAI/ai-bill-box/releases)
[![Downloads](https://img.shields.io/github/downloads/FineWaterAI/ai-bill-box/total?style=flat-square&color=10b981)](https://github.com/FineWaterAI/ai-bill-box/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

> **不用传云端、不泄露隐私，一屏看清你电脑上多款 AI 软件每天、每小时到底用了多少 Token、花了多少钱。**
> *Local-first, zero-friction AI usage & cost dashboard for Antigravity.*

![AIBillBox · AI 账单盒 实机预览图](assets/dashboard_preview.png)

---

## ✨ 解决什么烦心事？

每天同时开着好几个 AI 工具写代码、做分析，月底才发现各自后台账单分散、根本搞不清钱和算力烧在了哪里。**AIBillBox** 把这些分散的记录装进同一个纯本地看板：

- **一处看全**：自动读取本机 `Antigravity`、`Claude Code / Desktop`、`WorkBuddy`、`Codex`、`DeepSeek` 用量日志，**绝不联网上传任何记录**；
- **看懂每日与 24 小时峰值**：默认 **1:1 标准等距刻度**真实反映每日变化；点「今天」或任意单日柱子，立即下钻为 **24 小时分时柱状图与活跃热力图**；
- **干净归类 + 官方单价校准**：自动合并同一模型的高/中/低思考档位为清晰大类（`Gemini 4`、`Claude`、`Codex (GPT)`、`DeepSeek` 等），主视角与软件卡片严格联动一致，支持 **CSV 一键导出**。

---

## 📦 下载与安装（普通人直接选方式一）

### 前置要求
- 已安装 **Antigravity** 桌面客户端
- 已安装 **Node.js v22.5.0 及以上版本**（依赖内置 `node:sqlite`，[官网下载](https://nodejs.org/)）

### 方式一：免配置双击即用版（最推荐）
1. 前往本仓库右侧 **[Releases 页面](https://github.com/FineWaterAI/ai-bill-box/releases/latest)** 下载 **`AIBillBox-v1.2.2.zip`**（已内置所需运行依赖与编译产物）；
2. 解压到任意文件夹；
3. **Windows 用户直接双击里面的 `一键安装.bat`**（macOS / Linux 用户运行 `bash install.sh`），完成后重启一次 Antigravity 即可！

### 方式二：一行命令在线安装（适合终端用户）

**Windows (PowerShell)：**
```powershell
irm https://raw.githubusercontent.com/FineWaterAI/ai-bill-box/main/install.ps1 | iex
```

**macOS / Linux：**
```bash
curl -fsSL https://raw.githubusercontent.com/FineWaterAI/ai-bill-box/main/install.sh | bash
```

<details>
<summary>开发者手动编译安装（点击展开）</summary>

将本项目克隆至 `~/.gemini/config/plugins/ai-bill-box`，在目录内执行：
```bash
npm install
npm run build
```

</details>

---

## 🚀 使用方法

1. 安装完成并重启 Antigravity 后，在左侧 **Customizations → Plugins** 确认已启用 **AIBillBox · AI 账单盒**；
2. 在任意对话中直接发送：
   - `打开 AI 账单盒，看看最近主要用了哪个软件`
   - `对比今天各个模型大类的 Token 消耗与花费`

---

## 🔍 本地只读数据源

插件启动后仅在本机以只读方式扫描以下目录（存在哪个就统计哪个）：
- `~/.gemini/antigravity/brain/*/transcript.jsonl`（Antigravity 对话消耗）
- `~/.claude/projects/` 及 Claude Desktop 本地会话日志
- `~/.cc-switch/cc-switch.db`（WorkBuddy、Codex、DeepSeek 等聚合库与单价表；缺失时自动使用内置官方 API 公开单价表估算）

---

## 📄 License

[MIT License](LICENSE) · Crafted by **[FineWaterAI · 细水](https://github.com/FineWaterAI)**
