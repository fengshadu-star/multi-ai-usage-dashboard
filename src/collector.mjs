import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const USER_HOME = process.env.USERPROFILE || process.env.HOME || os.homedir();
const CC_DB_PATH = path.join(USER_HOME, '.cc-switch', 'cc-switch.db');
const AGY_BRAIN_ROOT = path.join(USER_HOME, '.gemini', 'antigravity', 'brain');
const CODEX_SESSIONS_ROOT = path.join(USER_HOME, '.codex', 'sessions');
const WORKBUDDY_PROJECTS_ROOT = path.join(USER_HOME, '.workbuddy', 'projects');
const WORKBUDDY_DB_PATH = path.join(USER_HOME, '.workbuddy', 'workbuddy.db');

const CLAUDE_DIRS = [
  path.join(USER_HOME, '.claude', 'projects'),
  path.join(USER_HOME, 'AppData', 'Local', 'Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Claude', 'claude-code-sessions'),
  path.join(USER_HOME, 'AppData', 'Local', 'Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Claude', 'local-agent-mode-sessions'),
  path.join(USER_HOME, 'Library', 'Application Support', 'Claude', 'claude-code-sessions'),
  path.join(USER_HOME, 'Library', 'Application Support', 'Claude', 'local-agent-mode-sessions'),
  path.join(USER_HOME, '.config', 'Claude', 'claude-code-sessions')
];

// Official 2026 API pricing ($ per 1M tokens) used as accurate fallback when cc-switch.db lacks an entry.
const DEFAULT_PRICING = [
  // Google Gemini 4 / 3 / 2.5
  { match: 'gemini-4-carbon', input: 4.0, output: 20.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'gemini-4-argon', input: 4.0, output: 20.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'gemini-4-neon', input: 3.0, output: 15.0, cacheRead: 0.15, cacheCreation: 0 },
  { match: 'gemini-4-hydrogen', input: 1.5, output: 7.5, cacheRead: 0.075, cacheCreation: 0 },
  { match: 'gemini-4', input: 1.5, output: 7.5, cacheRead: 0.075, cacheCreation: 0 },
  { match: 'gemini-3.8-flash', input: 0.75, output: 3.75, cacheRead: 0.075, cacheCreation: 0 },
  { match: 'gemini-3.1-pro', input: 2.0, output: 12.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'gemini-3', input: 1.25, output: 10.0, cacheRead: 0.125, cacheCreation: 0 },
  { match: 'gemini-2.5-pro', input: 1.25, output: 10.0, cacheRead: 0.3125, cacheCreation: 0 },
  { match: 'gemini-2.5-flash', input: 0.3, output: 2.5, cacheRead: 0.03, cacheCreation: 0 },
  // Anthropic Claude 5.x / 4.x
  { match: 'claude-fable-5-2', input: 8.0, output: 40.0, cacheRead: 0.2, cacheCreation: 10.0 },
  { match: 'claude-fable-5', input: 10.0, output: 50.0, cacheRead: 0.25, cacheCreation: 12.5 },
  { match: 'claude-opus-5-5', input: 4.0, output: 20.0, cacheRead: 0.2, cacheCreation: 5.0 },
  { match: 'claude-opus-5', input: 5.0, output: 25.0, cacheRead: 0.5, cacheCreation: 6.25 },
  { match: 'claude-opus-4-8', input: 5.0, output: 25.0, cacheRead: 0.5, cacheCreation: 6.25 },
  { match: 'claude-opus-4-7', input: 5.0, output: 25.0, cacheRead: 0.5, cacheCreation: 6.25 },
  { match: 'claude-opus-4-6', input: 5.0, output: 25.0, cacheRead: 0.5, cacheCreation: 6.25 },
  { match: 'claude-opus-4-5', input: 5.0, output: 25.0, cacheRead: 0.5, cacheCreation: 6.25 },
  { match: 'claude-opus-4', input: 15.0, output: 75.0, cacheRead: 1.5, cacheCreation: 18.75 },
  { match: 'claude-sonnet-5-5', input: 2.0, output: 10.0, cacheRead: 0.1, cacheCreation: 2.5 },
  { match: 'claude-sonnet-5', input: 2.0, output: 10.0, cacheRead: 0.2, cacheCreation: 2.5 },
  { match: 'claude-sonnet-4', input: 3.0, output: 15.0, cacheRead: 0.3, cacheCreation: 3.75 },
  { match: 'claude-haiku-5-5', input: 0.1, output: 0.5, cacheRead: 0.01, cacheCreation: 0.125 },
  { match: 'claude-haiku-4-5', input: 1.0, output: 5.0, cacheRead: 0.1, cacheCreation: 1.25 },
  // OpenAI GPT-6 / GPT-5.6 / GPT-5 / GPT-4o / o3
  { match: 'gpt-6-astra', input: 10.0, output: 50.0, cacheRead: 1.0, cacheCreation: 0 },
  { match: 'gpt-6.2-astra', input: 8.0, output: 40.0, cacheRead: 0.4, cacheCreation: 0 },
  { match: 'gpt-6.2-sol', input: 2.0, output: 10.0, cacheRead: 0.1, cacheCreation: 0 },
  { match: 'gpt-6.1-sol', input: 2.0, output: 10.0, cacheRead: 0.1, cacheCreation: 0 },
  { match: 'gpt-6-sol', input: 2.0, output: 10.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'codex-auto-review', input: 2.0, output: 10.0, cacheRead: 0.1, cacheCreation: 0 },
  { match: 'codex', input: 2.0, output: 10.0, cacheRead: 0.1, cacheCreation: 0 },
  { match: 'gpt-6.1-terra', input: 1.0, output: 5.0, cacheRead: 0.05, cacheCreation: 0 },
  { match: 'gpt-6-luna', input: 0.1, output: 0.5, cacheRead: 0.01, cacheCreation: 0 },
  { match: 'gpt-5.6-terra', input: 2.5, output: 15.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'gpt-5.6', input: 5.0, output: 30.0, cacheRead: 0.5, cacheCreation: 0 },
  { match: 'gpt-5-mini', input: 0.25, output: 2.0, cacheRead: 0.025, cacheCreation: 0 },
  { match: 'gpt-5', input: 1.25, output: 10.0, cacheRead: 0.125, cacheCreation: 0 },
  { match: 'gpt-4o-mini', input: 0.15, output: 0.6, cacheRead: 0.075, cacheCreation: 0 },
  { match: 'gpt-4o', input: 2.5, output: 10.0, cacheRead: 1.25, cacheCreation: 0 },
  { match: 'o3', input: 2.0, output: 8.0, cacheRead: 0.5, cacheCreation: 0 },
  // DeepSeek / Kimi / GLM / MiniMax / Tencent Hunyuan
  { match: 'deepseek-v4-pro', input: 1.32, output: 3.96, cacheRead: 0.044, cacheCreation: 0 },
  { match: 'deepseek-v4.1-flash', input: 0.3, output: 1.2, cacheRead: 0.006, cacheCreation: 0 },
  { match: 'deepseek-flash', input: 0.3, output: 1.2, cacheRead: 0.006, cacheCreation: 0 },
  { match: 'deepseek-reasoner', input: 0.44, output: 1.32, cacheRead: 0.014, cacheCreation: 0 },
  { match: 'deepseek-chat', input: 0.44, output: 1.32, cacheRead: 0.014, cacheCreation: 0 },
  { match: 'kimi-k3-1', input: 2.0, output: 10.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'kimi-k3.1', input: 2.0, output: 10.0, cacheRead: 0.2, cacheCreation: 0 },
  { match: 'kimi-k3', input: 3.0, output: 15.0, cacheRead: 0.3, cacheCreation: 0 },
  { match: 'kimi-k2', input: 0.95, output: 4.0, cacheRead: 0.19, cacheCreation: 0 },
  { match: 'glm-5.3-flashx', input: 0.37, output: 1.25, cacheRead: 0.075, cacheCreation: 0 },
  { match: 'glm-5.3-flash', input: 0.15, output: 0.5, cacheRead: 0.03, cacheCreation: 0 },
  { match: 'glm-5.3', input: 1.4, output: 4.4, cacheRead: 0.26, cacheCreation: 0 },
  { match: 'glm-5.2', input: 1.4, output: 4.4, cacheRead: 0.26, cacheCreation: 0 },
  { match: 'glm-5.1', input: 1.4, output: 4.4, cacheRead: 0.26, cacheCreation: 0 },
  { match: 'minimax-m4', input: 0.8, output: 3.1, cacheRead: 0.05, cacheCreation: 0 },
  { match: 'minimax-m3.1-flash', input: 0.15, output: 0.6, cacheRead: 0.015, cacheCreation: 0 },
  { match: 'minimax-m3', input: 0.3, output: 1.2, cacheRead: 0.06, cacheCreation: 0 },
  { match: 'hy4-flash', input: 0.14, output: 0.56, cacheRead: 0.014, cacheCreation: 0 },
  { match: 'hy4', input: 0.84, output: 2.52, cacheRead: 0.042, cacheCreation: 0 },
  { match: 'hy3', input: 0.17, output: 0.5, cacheRead: 0.017, cacheCreation: 0 }
];

function toMs(ts) {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'string' && /^\d+$/.test(ts.trim())) return Number(ts.trim());
  return ts ? Date.parse(ts) : NaN;
}

function toLocalMinuteStr(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatNow() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function normalizeModelCategory(rawModel) {
  const s = String(rawModel || '').trim();
  const lower = s.toLowerCase();
  if (!lower || lower === 'unknown') return '未知模型';
  if (lower.startsWith('gemini-4') || /^gemini[\s_-]*4\b/.test(lower)) return 'Gemini 4';
  if (lower.startsWith('gemini-3') || /^gemini[\s_-]*3\b/.test(lower)) return 'Gemini 3';
  if (lower.startsWith('gemini-2.5') || /^gemini[\s_-]*2\.5\b/.test(lower)) return 'Gemini 2.5';
  if (lower.includes('gemini')) return 'Gemini';
  if (lower.includes('claude')) return 'Claude';
  if (lower.includes('codex') || /^gpt[-_\s]/.test(lower) || /^o[134](-|$)/.test(lower)) return 'Codex (GPT)';
  if (lower.includes('deepseek')) return 'DeepSeek';
  if (/^(hy|hunyuan)/.test(lower)) return '混元 (Hunyuan)';
  if (lower.startsWith('glm')) return 'GLM (智谱)';
  if (lower.includes('kimi')) return 'Kimi';
  if (lower.includes('minimax')) return 'MiniMax';
  if (lower.includes('grok')) return 'Grok';
  return s.replace(/-(tiered-)?(x?high|medium|low|minimal|fast|preview|free)$/i, '');
}

function lookupPricing(pricingMap, model) {
  if (!model) return null;
  if (pricingMap.has(model)) return pricingMap.get(model);
  const stripped = String(model)
    .replace(/-(tiered-)?(x?high|medium|low|minimal|fast|thinking)$/i, '')
    .replace(/-tiered$/i, '');
  if (pricingMap.has(stripped)) return pricingMap.get(stripped);
  const lower = stripped.toLowerCase();
  if (pricingMap.has(lower)) return pricingMap.get(lower);
  for (const entry of DEFAULT_PRICING) {
    if (lower.includes(entry.match)) return entry;
  }
  return null;
}

export function collectUsage() {
  const bucketMap = new Map();
  const hourlyMap = new Map();
  const minuteMap = new Map();
  const dedupAgyIds = new Set();
  const dedupWorkbuddyIds = new Set();
  const syncedCodexOffsets = new Map();
  const pricingMap = new Map();

  const calcCost = (mod, inp, outp, cacheR, cacheC) => {
    const rate = lookupPricing(pricingMap, mod);
    return rate
      ? ((inp / 1e6) * rate.input + (outp / 1e6) * rate.output + (cacheR / 1e6) * rate.cacheRead + (cacheC / 1e6) * rate.cacheCreation)
      : 0;
  };

  const addHourly = (dateStr, hourNum, appType, model, reqs, inp, outp, cacheRead, cacheCreate, costUsd) => {
    if (!dateStr || dateStr === 'unknown' || !Number.isInteger(hourNum) || hourNum < 0 || hourNum > 23) return;
    const app = appType || 'unknown';
    const mod = normalizeModelCategory(model);
    const key = `${dateStr}|${hourNum}|${app}|${mod}`;
    if (!hourlyMap.has(key)) {
      hourlyMap.set(key, {
        date: dateStr,
        hour: hourNum,
        appType: app,
        model: mod,
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        costUsd: 0
      });
    }
    const h = hourlyMap.get(key);
    h.requests += Number(reqs || 0);
    h.inputTokens += Number(inp || 0);
    h.outputTokens += Number(outp || 0);
    h.cacheReadTokens += Number(cacheRead || 0);
    h.cacheCreationTokens += Number(cacheCreate || 0);
    h.costUsd += Number(costUsd || 0);
  };

  const addMinute = (minuteStr, appType, model, reqs, inp, outp, cacheRead, cacheCreate, costUsd) => {
    if (!minuteStr || minuteStr === 'unknown' || minuteStr.length < 16) return;
    const app = appType || 'unknown';
    const mod = normalizeModelCategory(model);
    const dateStr = minuteStr.slice(0, 10);
    const hourNum = Number(minuteStr.slice(11, 13));
    if (Number.isInteger(hourNum)) {
      addHourly(dateStr, hourNum, app, mod, reqs, inp, outp, cacheRead, cacheCreate, costUsd);
    }
    const key = `${minuteStr}|${app}|${mod}`;
    if (!minuteMap.has(key)) {
      minuteMap.set(key, {
        time: minuteStr,
        date: dateStr,
        appType: app,
        model: mod,
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        costUsd: 0
      });
    }
    const m = minuteMap.get(key);
    m.requests += Number(reqs || 0);
    m.inputTokens += Number(inp || 0);
    m.outputTokens += Number(outp || 0);
    m.cacheReadTokens += Number(cacheRead || 0);
    m.cacheCreationTokens += Number(cacheCreate || 0);
    m.costUsd += Number(costUsd || 0);
  };

  const addBucket = (date, appType, model, reqs, inp, outp, cacheRead, cacheCreate, costUsd, lastTime) => {
    const app = appType || 'unknown';
    const mod = normalizeModelCategory(model);
    const d = date || 'unknown';
    const key = `${d}|${app}|${mod}`;
    if (!bucketMap.has(key)) {
      bucketMap.set(key, {
        date: d,
        lastTime: lastTime || d,
        appType: app,
        model: mod,
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        costUsd: 0
      });
    }
    const b = bucketMap.get(key);
    b.requests += Number(reqs || 0);
    b.inputTokens += Number(inp || 0);
    b.outputTokens += Number(outp || 0);
    b.cacheReadTokens += Number(cacheRead || 0);
    b.cacheCreationTokens += Number(cacheCreate || 0);
    b.costUsd += Number(costUsd || 0);
    if (lastTime && (!b.lastTime || lastTime > b.lastTime)) b.lastTime = lastTime;
  };

  let ccDbOk = false;
  let agyBrainOk = false;
  let claudeFound = false;
  let codexOk = false;
  let workbuddyOk = false;
  let rollupCount = 0;
  let proxyCount = 0;
  const syncedClaudeFiles = new Set();

  if (fs.existsSync(CC_DB_PATH)) {
    const db = new DatabaseSync(CC_DB_PATH, { readOnly: true });
    try {
      ccDbOk = true;
      for (const p of db.prepare(`
        SELECT model_id, input_cost_per_million, output_cost_per_million,
               cache_read_cost_per_million, cache_creation_cost_per_million
        FROM model_pricing
      `).all()) {
        pricingMap.set(p.model_id, {
          input: Number(p.input_cost_per_million || 0),
          output: Number(p.output_cost_per_million || 0),
          cacheRead: Number(p.cache_read_cost_per_million || 0),
          cacheCreation: Number(p.cache_creation_cost_per_million || 0)
        });
      }

      for (const r of db.prepare(`
        SELECT date, app_type, model,
               SUM(request_count) as reqs, SUM(input_tokens) as inp,
               SUM(output_tokens) as outp, SUM(cache_read_tokens) as cache_read,
               SUM(cache_creation_tokens) as cache_create,
               SUM(CAST(total_cost_usd AS REAL)) as cost
        FROM usage_daily_rollups
        GROUP BY date, app_type, model
      `).all()) {
        rollupCount += Number(r.reqs || 0);
        addBucket(r.date, r.app_type, r.model, r.reqs, r.inp, r.outp, r.cache_read, r.cache_create, r.cost, r.date);
      }

      for (const r of db.prepare(`
        SELECT date(created_at, 'unixepoch', 'localtime') as date,
               strftime('%Y-%m-%d %H:%M', MAX(created_at), 'unixepoch', 'localtime') as last_time,
               app_type, model,
               COUNT(*) as reqs, SUM(input_tokens) as inp,
               SUM(output_tokens) as outp, SUM(cache_read_tokens) as cache_read,
               SUM(cache_creation_tokens) as cache_create,
               SUM(CAST(total_cost_usd AS REAL)) as cost
        FROM proxy_request_logs
        GROUP BY date, app_type, model
      `).all()) {
        proxyCount += Number(r.reqs || 0);
        addBucket(r.date, r.app_type, r.model, r.reqs, r.inp, r.outp, r.cache_read, r.cache_create, r.cost, r.last_time);
      }

      // Full hourly breakdown across ALL proxy_request_logs (never truncated!)
      for (const r of db.prepare(`
        SELECT date(created_at, 'unixepoch', 'localtime') as date_str,
               CAST(strftime('%H', created_at, 'unixepoch', 'localtime') AS INTEGER) as hour_num,
               app_type, model,
               COUNT(*) as reqs, SUM(input_tokens) as inp,
               SUM(output_tokens) as outp, SUM(cache_read_tokens) as cache_read,
               SUM(cache_creation_tokens) as cache_create,
               SUM(CAST(total_cost_usd AS REAL)) as cost
        FROM proxy_request_logs
        GROUP BY date_str, hour_num, app_type, model
      `).all()) {
        addHourly(r.date_str, Number(r.hour_num), r.app_type, r.model, r.reqs, r.inp, r.outp, r.cache_read, r.cache_create, r.cost);
      }

      // Recent minute-level detail rows (skip addHourly inside addMinute for proxy rows since already added above)
      for (const r of db.prepare(`
        SELECT strftime('%Y-%m-%d %H:%M', created_at, 'unixepoch', 'localtime') as minute_str,
               app_type, model,
               COUNT(*) as reqs, SUM(input_tokens) as inp,
               SUM(output_tokens) as outp, SUM(cache_read_tokens) as cache_read,
               SUM(cache_creation_tokens) as cache_create,
               SUM(CAST(total_cost_usd AS REAL)) as cost
        FROM proxy_request_logs
        GROUP BY minute_str, app_type, model
        ORDER BY minute_str DESC
        LIMIT 500
      `).all()) {
        if (!r.minute_str) continue;
        const app = r.app_type || 'unknown';
        const mod = normalizeModelCategory(r.model);
        const key = `${r.minute_str}|${app}|${mod}`;
        if (!minuteMap.has(key)) {
          minuteMap.set(key, {
            time: r.minute_str,
            date: r.minute_str.slice(0, 10),
            appType: app,
            model: mod,
            requests: 0,
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheCreationTokens: 0,
            costUsd: 0
          });
        }
        const m = minuteMap.get(key);
        m.requests += Number(r.reqs || 0);
        m.inputTokens += Number(r.inp || 0);
        m.outputTokens += Number(r.outp || 0);
        m.cacheReadTokens += Number(r.cache_read || 0);
        m.cacheCreationTokens += Number(r.cache_create || 0);
        m.costUsd += Number(r.cost || 0);
      }

      for (const d of db.prepare(`SELECT request_id FROM session_usage_dedup WHERE request_id LIKE 'agy:%'`).all()) {
        dedupAgyIds.add(d.request_id);
      }
      for (const d of db.prepare(`SELECT request_id FROM session_usage_dedup WHERE request_id LIKE 'workbuddy:%'`).all()) {
        dedupWorkbuddyIds.add(d.request_id);
      }
      for (const d of db.prepare(`SELECT request_id FROM proxy_request_logs WHERE request_id LIKE 'workbuddy:%'`).all()) {
        dedupWorkbuddyIds.add(d.request_id);
      }
      for (const r of db.prepare(`SELECT file_path, last_line_offset FROM session_log_sync WHERE file_path LIKE '%claude%' OR file_path LIKE '%.codex%'`).all()) {
        const lower = r.file_path.toLowerCase();
        if (lower.includes('claude')) syncedClaudeFiles.add(lower);
        if (lower.includes('.codex')) syncedCodexOffsets.set(lower, Number(r.last_line_offset || 0));
      }
    } finally {
      db.close();
    }
  }

  const walkJsonl = (dir, out = []) => {
    if (!fs.existsSync(dir)) return out;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === 'skills-plugin' || ent.name === 'node_modules') continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walkJsonl(p, out);
      else if (ent.name.endsWith('.jsonl')) out.push(p);
    }
    return out;
  };

  for (const cRoot of CLAUDE_DIRS) {
    if (fs.existsSync(cRoot)) claudeFound = true;
    for (const jf of walkJsonl(cRoot)) {
      if (syncedClaudeFiles.has(jf.toLowerCase())) continue;
      for (const line of fs.readFileSync(jf, 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }
        const usage = obj?.message?.usage || obj?.usage;
        if (!usage || (usage.input_tokens == null && usage.output_tokens == null)) continue;
        const mod = obj?.message?.model || obj?.model || 'claude-unknown';
        const tsMs = toMs(obj?.timestamp);
        const minuteStr = Number.isFinite(tsMs) ? toLocalMinuteStr(tsMs) : 'unknown';
        const dateStr = minuteStr !== 'unknown' ? minuteStr.slice(0, 10) : 'unknown';
        const inp = Number(usage.input_tokens || 0);
        const outp = Number(usage.output_tokens || 0);
        const cacheR = Number(usage.cache_read_input_tokens || 0);
        const cacheC = Number(usage.cache_creation_input_tokens || 0);
        const cost = calcCost(mod, inp, outp, cacheR, cacheC);
        const appTag = 'claude';
        addBucket(dateStr, appTag, mod, 1, inp, outp, cacheR, cacheC, cost, minuteStr);
        addMinute(minuteStr, appTag, mod, 1, inp, outp, cacheR, cacheC, cost);
      }
    }
  }

  let liveCodexExtraRequests = 0;
  if (fs.existsSync(CODEX_SESSIONS_ROOT)) {
    codexOk = true;
    for (const jf of walkJsonl(CODEX_SESSIONS_ROOT)) {
      const syncedOffset = syncedCodexOffsets.get(jf.toLowerCase()) || 0;
      const lines = fs.readFileSync(jf, 'utf8').split(/\r?\n/);
      if (!lines.some((l, idx) => idx + 1 > syncedOffset && l.trim())) continue;
      let currentModel = 'gpt-6-codex';
      let prevTotal = null;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }
        if ((obj.type === 'turn_context' || obj.type === 'session_meta') && obj.payload?.model) {
          currentModel = obj.payload.model;
        }
        if (i + 1 <= syncedOffset) continue;
        if (obj.type !== 'event_msg' || obj.payload?.type !== 'token_count' || !obj.payload?.info?.last_token_usage) continue;
        const tot = obj.payload?.info?.total_token_usage?.total_tokens;
        if (tot != null && tot === prevTotal) continue;
        prevTotal = tot;
        const u = obj.payload.info.last_token_usage;
        const cacheR = Number(u.cached_input_tokens || 0);
        const cacheC = Number(u.cache_write_input_tokens || 0);
        const rawInp = Number(u.input_tokens || 0);
        const inp = Math.max(0, rawInp - cacheR - cacheC);
        const outp = Number(u.output_tokens || 0);
        const tsMs = toMs(obj.timestamp);
        const minuteStr = Number.isFinite(tsMs) ? toLocalMinuteStr(tsMs) : 'unknown';
        const dateStr = minuteStr !== 'unknown' ? minuteStr.slice(0, 10) : 'unknown';
        const cost = calcCost(currentModel, inp, outp, cacheR, cacheC);
        liveCodexExtraRequests++;
        addBucket(dateStr, 'codex', currentModel, 1, inp, outp, cacheR, cacheC, cost, minuteStr);
        addMinute(minuteStr, 'codex', currentModel, 1, inp, outp, cacheR, cacheC, cost);
      }
    }
  }

  let liveWorkbuddyExtraRequests = 0;
  if (fs.existsSync(WORKBUDDY_PROJECTS_ROOT)) {
    workbuddyOk = true;
    const wbSessionModels = new Map();
    if (fs.existsSync(WORKBUDDY_DB_PATH)) {
      try {
        const wbDb = new DatabaseSync(WORKBUDDY_DB_PATH, { readOnly: true });
        try {
          for (const s of wbDb.prepare(`SELECT id, model FROM sessions WHERE model IS NOT NULL`).all()) {
            wbSessionModels.set(s.id, s.model);
          }
        } finally {
          wbDb.close();
        }
      } catch {}
    }
    for (const jf of walkJsonl(WORKBUDDY_PROJECTS_ROOT)) {
      for (const line of fs.readFileSync(jf, 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }
        const usage = obj?.message?.usage || obj?.usage;
        if (!usage || (usage.input_tokens == null && usage.output_tokens == null)) continue;
        const sid = obj.sessionId || path.basename(jf, '.jsonl');
        if (obj.id && dedupWorkbuddyIds.has(`workbuddy:${sid}:${obj.id}`)) continue;
        const raw = obj?.providerData?.rawUsage;
        const mod = obj.model || obj.providerData?.model || obj.providerData?.requestModelId || obj.message?.model || wbSessionModels.get(sid) || 'workbuddy-unknown';
        const cacheR = Number(usage.cache_read_input_tokens ?? raw?.cache_read_input_tokens ?? raw?.prompt_cache_hit_tokens ?? raw?.cached_tokens ?? 0);
        const cacheC = Number(usage.cache_creation_input_tokens ?? raw?.cache_creation_input_tokens ?? raw?.prompt_cache_write_tokens ?? 0);
        const rawInp = Number(usage.input_tokens ?? raw?.prompt_tokens ?? 0);
        const inp = raw?.prompt_cache_miss_tokens != null ? Number(raw.prompt_cache_miss_tokens) : Math.max(0, rawInp - cacheR - cacheC);
        const outp = Number(usage.output_tokens ?? raw?.completion_tokens ?? 0);
        const tsMs = toMs(obj.timestamp);
        const minuteStr = Number.isFinite(tsMs) ? toLocalMinuteStr(tsMs) : 'unknown';
        const dateStr = minuteStr !== 'unknown' ? minuteStr.slice(0, 10) : 'unknown';
        const cost = calcCost(mod, inp, outp, cacheR, cacheC);
        liveWorkbuddyExtraRequests++;
        addBucket(dateStr, 'workbuddy', mod, 1, inp, outp, cacheR, cacheC, cost, minuteStr);
        addMinute(minuteStr, 'workbuddy', mod, 1, inp, outp, cacheR, cacheC, cost);
      }
    }
  }

  let liveAgyExtraRequests = 0;
  if (fs.existsSync(AGY_BRAIN_ROOT)) {
    agyBrainOk = true;
    const convDirs = fs.readdirSync(AGY_BRAIN_ROOT, { withFileTypes: true }).filter(d => d.isDirectory());
    for (const dir of convDirs) {
      const convId = dir.name;
      const logPath = path.join(AGY_BRAIN_ROOT, convId, '.system_generated', 'logs', 'transcript.jsonl');
      if (!fs.existsSync(logPath)) continue;
      for (const line of fs.readFileSync(logPath, 'utf8').split(/\r?\n/)) {
        if (!line) continue;
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }
        if (!obj || (obj.input_tokens == null && obj.output_tokens == null && obj.cache_read_tokens == null)) continue;
        const tsMs = obj.created_at ? Date.parse(obj.created_at) : NaN;
        const minuteStr = Number.isFinite(tsMs) ? toLocalMinuteStr(tsMs) : 'unknown';
        const dateStr = minuteStr !== 'unknown' ? minuteStr.slice(0, 10) : 'unknown';
        const mod = obj.model || 'unknown';
        const inp = Number(obj.input_tokens || 0);
        const cache = Number(obj.cache_read_tokens || 0);
        const outp = Number(obj.output_tokens || 0);
        const rate = lookupPricing(pricingMap, mod);
        const cost = rate
          ? ((inp / 1e6) * rate.input + (outp / 1e6) * rate.output + (cache / 1e6) * rate.cacheRead)
          : 0;

        const isDedupedInCcSwitch = obj.step_index != null && dedupAgyIds.has(`agy:${convId}:${obj.step_index}`);
        if (!isDedupedInCcSwitch) {
          liveAgyExtraRequests++;
          addBucket(dateStr, 'agy', mod, 1, inp, outp, cache, 0, cost, minuteStr);
          addMinute(minuteStr, 'agy', mod, 1, inp, outp, cache, 0, cost);
        } else if (minuteStr !== 'unknown') {
          // NOTE: cc-switch syncs Antigravity turns into usage_daily_rollups (daily only, NOT proxy_request_logs),
          // so we always populate hourlyMap & minuteMap from transcript.jsonl to guarantee 100% accurate 24-hour breakdown!
          const hourNum = Number(minuteStr.slice(11, 13));
          if (Number.isInteger(hourNum)) {
            addHourly(dateStr, hourNum, 'agy', mod, 1, inp, outp, cache, 0, cost);
          }
          const normMod = normalizeModelCategory(mod);
          const mKey = `${minuteStr}|agy|${normMod}`;
          if (!minuteMap.has(mKey)) {
            minuteMap.set(mKey, {
              time: minuteStr, date: dateStr, appType: 'agy', model: normMod,
              requests: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0, costUsd: 0
            });
          }
          const m = minuteMap.get(mKey);
          m.requests += 1; m.inputTokens += inp; m.outputTokens += outp; m.cacheReadTokens += cache; m.costUsd += cost;
        }
      }
    }
  }

  const rows = [...bucketMap.values()].map(b => ({
    ...b,
    costUsd: Number(b.costUsd.toFixed(6))
  })).sort((a, b) => a.date.localeCompare(b.date) || a.appType.localeCompare(b.appType) || b.costUsd - a.costUsd);

  const hourlyRows = [...hourlyMap.values()].map(h => ({
    ...h,
    costUsd: Number(h.costUsd.toFixed(6))
  })).sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour || b.costUsd - a.costUsd);

  const minuteRows = [...minuteMap.values()].map(m => ({
    ...m,
    costUsd: Number(m.costUsd.toFixed(6))
  })).sort((a, b) => b.time.localeCompare(a.time) || b.costUsd - a.costUsd).slice(0, 500);

  return {
    generatedAt: formatNow(),
    ccDbOk,
    sources: { ccDbOk, agyBrainOk, claudeFound, codexOk, workbuddyOk },
    stats: {
      rollupRequests: rollupCount,
      proxyRequests: proxyCount,
      liveAgyExtraRequests,
      liveCodexExtraRequests,
      liveWorkbuddyExtraRequests,
      liveExtraRequests: liveAgyExtraRequests + liveCodexExtraRequests + liveWorkbuddyExtraRequests,
      bucketCount: rows.length
    },
    rows,
    hourlyRows,
    minuteRows
  };
}
