# Multi-AI Usage Dashboard · 多 AI 用量与成本看板

[![GitHub Release](https://img.shields.io/github/v/release/fengshadu-star/multi-ai-usage-dashboard?style=flat-square)](https://github.com/fengshadu-star/multi-ai-usage-dashboard/releases)
[![Downloads](https://img.shields.io/github/downloads/fengshadu-star/multi-ai-usage-dashboard/total?style=flat-square&color=10b981)](https://github.com/fengshadu-star/multi-ai-usage-dashboard/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

> 在 **Antigravity** 侧边栏/辅助面板中，一键可视化统计并追踪你本机多款 AI 工具的每日 Token 消耗、缓存命中率、日历热力图与估算花费。

---

## ✨ 核心特性

- **多工具统一聚合**：自动扫描并汇总 **Antigravity**、**Claude Code / Claude Desktop**，以及 **CC Switch**（WorkBuddy、Codex / ChatGPT、DeepSeek Harness 等）的本地用量日志。
- **每日分色堆叠柱状图**：支持「均衡放大 ($\sqrt{x}$)」与「线性比例」一键切换，避免某天峰值把日常柱子压扁；悬停显示各软件当日占比。
- **近 150 天活跃度日历热力图**：支持按「总 Tokens（含缓存）」「净 Tokens」「估算花费（USD）」与「请求次数」四种维度切换热力档位。
- **深度明细与一键导出**：提供 Top 10 主力模型排行、Token 构成拆解（Input / Output / Cache Read / Cache Creation）、多维度明细表及 **CSV 一键导出**。
- **100% 本地隐私安全**：所有数据均只在本地只读解析（`node:sqlite` + 本地 `.jsonl` 日志），内置主流模型定价兜底表，**绝不上传任何对话或用量记录**。

---

## 📦 一键安装（推荐）

### 前置要求
- 已安装 **Antigravity** 桌面客户端
- 已安装 **Node.js v22.5.0 及以上版本**（依赖内置 `node:sqlite`，[官网下载](https://nodejs.org/)）

### 方式一：通过 GitHub 一行命令安装

**Windows (PowerShell)：**
```powershell
irm https://raw.githubusercontent.com/fengshadu-star/multi-ai-usage-dashboard/main/install.ps1 | iex
```

**macOS / Linux：**
```bash
curl -fsSL https://raw.githubusercontent.com/fengshadu-star/multi-ai-usage-dashboard/main/install.sh | bash
```

### 方式二：下载 Release 离线压缩包（免配置、适合分享给朋友）
1. 前往本仓库右侧 **Releases** 页面下载最新的 `multi-ai-usage-dashboard-v1.1.0-win.zip`（或朋友转发给你的 `.zip` 安装包）；
2. 解压到任意文件夹；
3. **Windows 用户直接双击运行 `一键安装.bat`**（macOS/Linux 用户运行 `bash install.sh`）即可自动安装完毕！

### 方式三：手动安装
将本项目放入 `~/.gemini/config/plugins/multi-ai-usage-dashboard`，在目录内执行：
```bash
npm install
npm run build
```

---

## 🚀 如何使用

1. 安装完成后，重启 Antigravity（或在左侧 **Customizations → Plugins** 中确认已启用 **多 AI 用量与成本看板**）；
2. 在任意对话中直接发送：
   - `打开多 AI 用量看板，看看最近主要用了哪个软件`
   - `查看最近 7 天各个模型的消耗明细`

---

## 🔍 本地读取的数据源说明

插件启动后会在本机只读扫描以下路径（存在哪个就统计哪个）：
- `~/.gemini/antigravity/brain/*/transcript.jsonl`（Antigravity 对话消耗）
- `~/.claude/projects/` 及 Claude Desktop 本地会话目录
- `~/.cc-switch/cc-switch.db`（WorkBuddy、Codex、DeepSeek 等聚合库与自定义模型单价）

---

## 📄 License

[MIT License](LICENSE)
