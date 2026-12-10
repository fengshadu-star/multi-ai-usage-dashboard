import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_HTML_PATH = path.resolve(__dirname, '..', 'dist', 'app.html');
const COLLECTOR_PATH = path.resolve(__dirname, 'collector.mjs');
const APP_URI = 'ui://ai-bill-box/app.html';

async function loadUsageData() {
  const mtime = Math.floor(fs.statSync(COLLECTOR_PATH).mtimeMs);
  const { collectUsage } = await import(`${pathToFileURL(COLLECTOR_PATH).href}?v=${mtime}`);
  return collectUsage();
}

const server = new McpServer(
  { name: 'ai-bill-box', version: '1.2.3' },
  { capabilities: { resources: {}, tools: {} } }
);

function buildSummaryText(data) {
  const byApp = new Map();
  let totalCost = 0;
  let totalReqs = 0;
  for (const r of data.rows) {
    totalCost += r.costUsd;
    totalReqs += r.requests;
    if (!byApp.has(r.appType)) byApp.set(r.appType, { cost: 0, reqs: 0 });
    const a = byApp.get(r.appType);
    a.cost += r.costUsd;
    a.reqs += r.requests;
  }
  const lines = [`多 AI 用量统计已加载（总请求 ${totalReqs} 次，估算总花费 $${totalCost.toFixed(2)}）：`];
  for (const [app, v] of [...byApp.entries()].sort((a, b) => b[1].cost - a[1].cost)) {
    lines.push(`- ${app}: ${v.reqs} 次请求，$${v.cost.toFixed(2)}`);
  }
  return lines.join('\n');
}

registerAppTool(
  server,
  'open_usage_dashboard',
  {
    title: 'AIBillBox · AI 账单盒',
    description: '打开 AIBillBox（AI 账单盒），一屏看清 Antigravity、Claude、WorkBuddy、Codex、DeepSeek 的每日与 24 小时各时段 Token 消耗、热力图与官方单价估算花费。',
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'AIBillBox · AI 账单盒' },
          { type: 'global', title: 'AIBillBox · AI 账单盒' }
        ]
      }
    }
  },
  async () => {
    const data = await loadUsageData();
    return {
      content: [{ type: 'text', text: buildSummaryText(data) }],
      structuredContent: data
    };
  }
);

registerAppTool(
  server,
  'get_usage_data',
  {
    title: '刷新多 AI 用量数据',
    description: '仅供看板前端调用的实时刷新接口，返回最新统计数据。',
    _meta: {
      ui: {
        resourceUri: APP_URI,
        visibility: ['app']
      }
    }
  },
  async () => {
    const data = await loadUsageData();
    return {
      content: [{ type: 'text', text: `已刷新（${data.generatedAt}）` }],
      structuredContent: data
    };
  }
);

registerAppResource(
  server,
  '多 AI 用量看板',
  APP_URI,
  {
    description: '多 AI 用量与成本可视化交互面板',
    _meta: {
      ui: {
        prefersBorder: false
      }
    }
  },
  async () => {
    const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
          _meta: {
            ui: {
              prefersBorder: false
            }
          }
        }
      ]
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
