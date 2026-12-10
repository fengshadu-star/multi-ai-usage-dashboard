import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables
} from '@modelcontextprotocol/ext-apps';

const APP_META = {
  agy: { name: 'Antigravity', short: 'Antigravity', color: '#3b82f6' },
  workbuddy: { name: 'WorkBuddy', short: 'WorkBuddy', color: '#10b981' },
  codex: { name: 'Codex (ChatGPT)', short: 'Codex', color: '#8b5cf6' },
  dsh: { name: 'DeepSeek Harness', short: 'DeepSeek', color: '#f59e0b' },
  claude: { name: 'Claude Code', short: 'Claude', color: '#ec4899' },
  'claude-desktop': { name: 'Claude Desktop', short: 'Claude Desktop', color: '#f472b6' },
  grokbuild: { name: 'Grok Build', short: 'Grok Build', color: '#06b6d4' },
  gemini: { name: 'Gemini CLI', short: 'Gemini CLI', color: '#06b6d4' }
};
const FALLBACK_COLORS = ['#06b6d4', '#ec4899', '#84cc16', '#f97316'];

const MODEL_PALETTE = [
  '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4',
  '#ef4444', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#d946ef',
  '#0ea5e9', '#eab308', '#22c55e', '#fb7185'
];

let rawData = null;
let activeTab = 'byAppModel';
let useSqrtScale = false;
let singleDayGroupBy = 'model';

const app = new App({ name: 'AIBillBox · AI 账单盒', version: '1.2.2' }, {});

function getAppMeta(appType) {
  if (APP_META[appType]) return APP_META[appType];
  let hash = 0;
  for (const ch of String(appType)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    name: appType || '其他',
    short: appType || '其他',
    color: FALLBACK_COLORS[hash % FALLBACK_COLORS.length]
  };
}

function buildModelColorMap(models) {
  const unique = [...new Set(models)];
  const map = new Map();
  unique.forEach((m, idx) => {
    if (idx < MODEL_PALETTE.length) {
      map.set(m, MODEL_PALETTE[idx]);
    } else {
      let hash = 0;
      for (const ch of String(m)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      map.set(m, MODEL_PALETTE[hash % MODEL_PALETTE.length]);
    }
  });
  return map;
}

const fmt = (n) => Number(n || 0).toLocaleString('zh-CN');
const fmtUsd = (n) => '$' + Number(n || 0).toFixed(2);
const fmtCompact = (n) => {
  n = Number(n || 0);
  if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return (n / 1e4).toFixed(1) + '万';
  return n.toLocaleString('zh-CN');
};

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function localDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rowMetric(r, metric) {
  if (metric === 'cost') return Number(r.costUsd || 0);
  if (metric === 'tokens_all') return r.inputTokens + r.cacheReadTokens + r.cacheCreationTokens + r.outputTokens;
  if (metric === 'tokens_fresh') return r.inputTokens + r.outputTokens;
  return r.requests;
}

function fmtMetric(val, metric) {
  if (metric === 'cost') return '$' + Number(val || 0).toFixed(2);
  if (metric === 'requests') return fmt(Math.round(val)) + ' 次';
  return fmtCompact(Math.round(val));
}

// Compute clean, strictly equal-step integer axis ticks (4 intervals, e.g. 0, 40M, 80M, 120M, 160M)
function computeNiceLinearScale(maxVal, metric) {
  const safeMax = Math.max(Number(maxVal || 0), metric === 'cost' ? 0.04 : 4);
  const steps = 4;
  const rawStep = safeMax / steps;
  const exp = Math.floor(Math.log10(rawStep));
  const base = Math.pow(10, exp);
  const frac = rawStep / base;
  const niceMultipliers = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  let mult = 10;
  for (const m of niceMultipliers) {
    if (frac <= m + 1e-9) { mult = m; break; }
  }
  let step = mult * base;
  if (metric !== 'cost') {
    step = Math.max(1, Math.ceil(step));
  }
  return { step, axisMax: step * steps, steps };
}

function fmtAxisTick(val, metric) {
  val = Number(val || 0);
  if (val === 0) return metric === 'cost' ? '$0' : '0';
  if (metric === 'cost') {
    return Number.isInteger(val) ? '$' + val : '$' + val.toFixed(val < 1 ? 2 : 1).replace(/\.0$/, '');
  }
  if (metric === 'requests') return fmt(Math.round(val)) + ' 次';
  if (val >= 1e8) {
    const yi = val / 1e8;
    return (Number.isInteger(yi) ? yi : Number(yi.toFixed(2))) + '亿';
  }
  if (val >= 1e6) {
    const m = val / 1e6;
    return (Number.isInteger(m) ? m : Number(m.toFixed(1))) + 'M';
  }
  if (val >= 1e4) {
    const w = val / 1e4;
    return (Number.isInteger(w) ? w : Number(w.toFixed(1))) + '万';
  }
  return Math.round(val).toLocaleString('zh-CN');
}

function getSingleSelectedDay() {
  const sDate = document.getElementById('startDate').value;
  const eDate = document.getElementById('endDate').value;
  if (sDate && eDate && sDate === eDate) return sDate;
  return null;
}

function getFilteredRows(ignoreApp = false) {
  if (!rawData || !Array.isArray(rawData.rows)) return [];
  const sDate = document.getElementById('startDate').value;
  const eDate = document.getElementById('endDate').value;
  const appF = document.getElementById('appFilter').value;
  const modF = document.getElementById('modelFilter').value;
  return rawData.rows.filter(r => {
    if (sDate && r.date !== 'unknown' && r.date < sDate) return false;
    if (eDate && r.date !== 'unknown' && r.date > eDate) return false;
    if (!ignoreApp && appF !== '__all__' && r.appType !== appF) return false;
    if (modF !== '__all__' && r.model !== modF) return false;
    return true;
  });
}

function getFilteredHourlyRows(targetDate) {
  if (!rawData || !Array.isArray(rawData.hourlyRows)) return [];
  const appF = document.getElementById('appFilter').value;
  const modF = document.getElementById('modelFilter').value;
  return rawData.hourlyRows.filter(r => {
    if (r.date !== targetDate) return false;
    if (appF !== '__all__' && r.appType !== appF) return false;
    if (modF !== '__all__' && r.model !== modF) return false;
    return true;
  });
}

function populateFilters() {
  const appSel = document.getElementById('appFilter');
  const modSel = document.getElementById('modelFilter');
  const prevApp = appSel.value;
  const prevMod = modSel.value;

  const apps = [...new Set(rawData.rows.map(r => r.appType))];
  appSel.innerHTML = `<option value="__all__">全部软件 (${apps.length})</option>` +
    apps.map(a => `<option value="${escapeHtml(a)}">${escapeHtml(getAppMeta(a).name)}</option>`).join('');
  if (apps.includes(prevApp)) appSel.value = prevApp;

  const models = [...new Set(rawData.rows.map(r => r.model))].sort();
  modSel.innerHTML = `<option value="__all__">全部模型大类 (${models.length})</option>` +
    models.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  if (models.includes(prevMod)) modSel.value = prevMod;
}

function applyRangePreset(mode) {
  document.querySelectorAll('[data-range]').forEach(b => b.classList.toggle('active', b.dataset.range === mode));
  const now = new Date();
  const sEl = document.getElementById('startDate');
  const eEl = document.getElementById('endDate');
  if (mode === 'all') { sEl.value = ''; eEl.value = ''; }
  else if (mode === 'today') { const t = localDateStr(now); sEl.value = t; eEl.value = t; }
  else if (mode === '7d') { const s = new Date(now); s.setDate(s.getDate() - 6); sEl.value = localDateStr(s); eEl.value = localDateStr(now); }
  else if (mode === '30d') { const s = new Date(now); s.setDate(s.getDate() - 29); sEl.value = localDateStr(s); eEl.value = localDateStr(now); }
  render();
}

function renderData(data) {
  rawData = data;
  document.getElementById('statusBanner').style.display = 'none';
  const src = data.sources || { ccDbOk: data.ccDbOk, agyBrainOk: false, claudeFound: false };
  const pill = (label, ok) =>
    `<span class="src-pill"><span class="src-dot ${ok ? 'on' : 'off'}"></span>${label}</span>`;

  document.getElementById('metaInfo').innerHTML = `
    ${pill('Antigravity', src.agyBrainOk)}
    ${pill('Codex', src.codexOk)}
    ${pill('WorkBuddy', src.workbuddyOk)}
    ${pill('Claude Code', src.claudeFound)}
    ${pill('CC Switch', src.ccDbOk)}
    <span>归档 <b>${fmt(data.stats?.rollupRequests)}</b></span>
    <span>近30天 <b>${fmt(data.stats?.proxyRequests)}</b></span>
    <span>直采增量 <b>${fmt(data.stats?.liveExtraRequests ?? data.stats?.liveAgyExtraRequests)}</b></span>
    <span>更新于 <b>${escapeHtml(data.generatedAt)}</b></span>
  `;
  populateFilters();
  render();
}

function render() {
  if (!rawData) return;
  const metric = document.getElementById('metricSelect').value;
  const rows = getFilteredRows(false);
  const rowsAllApps = getFilteredRows(true);
  const singleDay = getSingleSelectedDay();

  let cost = 0, reqs = 0, inp = 0, cacheR = 0, cacheC = 0, outp = 0;
  const dayCost = new Map();
  rows.forEach(r => {
    cost += r.costUsd; reqs += r.requests;
    inp += r.inputTokens; cacheR += r.cacheReadTokens;
    cacheC += r.cacheCreationTokens; outp += r.outputTokens;
    if (r.date !== 'unknown') dayCost.set(r.date, (dayCost.get(r.date) || 0) + r.costUsd);
  });
  const totalTok = inp + cacheR + cacheC + outp;
  const freshTok = inp + outp;
  const hitRate = (inp + cacheR) ? ((cacheR / (inp + cacheR)) * 100).toFixed(1) : '0.0';
  const activeDays = dayCost.size;
  const avgDailyCost = activeDays ? cost / activeDays : 0;
  let peakDate = '-', peakVal = 0;
  for (const [d, c] of dayCost.entries()) {
    if (c > peakVal) { peakVal = c; peakDate = d.slice(5); }
  }

  let fifthKpiSub = `活跃 ${activeDays} 天${peakVal > 0 ? ` · 峰值 ${peakDate} (${fmtUsd(peakVal)})` : ''}`;
  if (singleDay) {
    const hRows = getFilteredHourlyRows(singleDay);
    const activeHours = new Set(hRows.map(h => h.hour)).size;
    const hourCost = new Map();
    hRows.forEach(h => hourCost.set(h.hour, (hourCost.get(h.hour) || 0) + h.costUsd));
    let peakH = -1, peakHCost = 0;
    for (const [hr, hc] of hourCost.entries()) {
      if (hc > peakHCost) { peakHCost = hc; peakH = hr; }
    }
    fifthKpiSub = `活跃 ${activeHours} 个小时${peakH >= 0 ? ` · 峰值 ${String(peakH).padStart(2, '0')}:00 (${fmtUsd(peakHCost)})` : ''}`;
  }

  const kpiCards = {
    cost: `
      <div class="kpi ${metric === 'cost' ? 'primary-kpi' : ''}" style="--kpi-accent:#3b82f6">
        <div class="kpi-label">估算总花费${metric === 'cost' ? ' · 主视角' : ''}</div>
        <div class="kpi-value">${fmtUsd(cost)}</div>
        <div class="kpi-sub">约 ¥${(cost * 7.25).toFixed(2)}${singleDay ? '' : ` · 日均 ${fmtUsd(avgDailyCost)}`}</div>
      </div>`,
    tokens_all: `
      <div class="kpi ${metric === 'tokens_all' ? 'primary-kpi' : ''}" style="--kpi-accent:#8b5cf6">
        <div class="kpi-label">总计 Tokens (含缓存)${metric === 'tokens_all' ? ' · 主视角' : ''}</div>
        <div class="kpi-value">${fmtCompact(totalTok)}</div>
        <div class="kpi-sub">${fmt(totalTok)}</div>
      </div>`,
    tokens_fresh: `
      <div class="kpi ${metric === 'tokens_fresh' ? 'primary-kpi' : ''}" style="--kpi-accent:#10b981">
        <div class="kpi-label">净消耗 Tokens (不含缓存)${metric === 'tokens_fresh' ? ' · 主视角' : ''}</div>
        <div class="kpi-value">${fmtCompact(freshTok)}</div>
        <div class="kpi-sub">输入 ${fmtCompact(inp)} · 输出 ${fmtCompact(outp)}</div>
      </div>`,
    cache: `
      <div class="kpi" style="--kpi-accent:#14b8a6">
        <div class="kpi-label">缓存命中率</div>
        <div class="kpi-value">${hitRate}%</div>
        <div class="kpi-sub">缓存读 ${fmtCompact(cacheR)}</div>
      </div>`,
    requests: `
      <div class="kpi ${metric === 'requests' ? 'primary-kpi' : ''}" style="--kpi-accent:#f59e0b">
        <div class="kpi-label">${singleDay ? '当日请求 / 活跃时段' : '总请求 / 活跃天数'}${metric === 'requests' ? ' · 主视角' : ''}</div>
        <div class="kpi-value">${fmt(reqs)} 次</div>
        <div class="kpi-sub">${fifthKpiSub}</div>
      </div>`
  };

  const kpiOrderMap = {
    tokens_all: ['tokens_all', 'tokens_fresh', 'cache', 'cost', 'requests'],
    tokens_fresh: ['tokens_fresh', 'tokens_all', 'cache', 'cost', 'requests'],
    cost: ['cost', 'tokens_all', 'tokens_fresh', 'cache', 'requests'],
    requests: ['requests', 'tokens_all', 'tokens_fresh', 'cache', 'cost']
  };
  const kpiOrder = kpiOrderMap[metric] || kpiOrderMap.tokens_all;
  document.getElementById('kpis').innerHTML = kpiOrder.map(k => kpiCards[k]).join('');

  renderAppCards(rowsAllApps, metric);

  const barTitleEl = document.getElementById('barChartTitle');
  const heatTitleEl = document.getElementById('heatmapTitle');
  const groupToggleBtn = document.getElementById('hourGroupToggleBtn');
  if (singleDay) {
    const isToday = singleDay === localDateStr(new Date());
    const dayLabel = isToday ? `今日 (${singleDay})` : singleDay;
    if (groupToggleBtn) groupToggleBtn.style.display = 'inline-block';
    const groupLabel = singleDayGroupBy === 'app' ? '四大软件' : '模型大类';
    if (barTitleEl) barTitleEl.textContent = `${dayLabel} 24 小时分时用量柱状图（按${groupLabel}区分颜色）`;
    if (heatTitleEl) heatTitleEl.textContent = `${dayLabel} 24 小时活跃度与消耗热力图`;
    const hRows = getFilteredHourlyRows(singleDay);
    renderHourlyModelBars(hRows, singleDay, metric);
    renderHourlyHeatmap(hRows, singleDay, metric);
  } else {
    if (groupToggleBtn) groupToggleBtn.style.display = 'none';
    if (barTitleEl) barTitleEl.textContent = '每日用量堆叠柱状图（按软件区分颜色）';
    if (heatTitleEl) heatTitleEl.textContent = '活跃度与消耗日历热力图（近 150 天）';
    renderDailyStackedBars(rows, metric);
    renderHeatmap(rows, metric);
  }

  renderTopModels(rows, metric);
  renderTokenBreakdown(inp, cacheR, cacheC, outp);
  renderTable(rows);
}

function renderAppCards(rowsAllApps, metric) {
  const selectedApp = document.getElementById('appFilter').value;
  const map = new Map();
  let grand = 0;
  rowsAllApps.forEach(r => {
    if (!map.has(r.appType)) {
      map.set(r.appType, { appType: r.appType, cost: 0, reqs: 0, tokens: 0, fresh: 0, metric: 0, models: new Set() });
    }
    const a = map.get(r.appType);
    a.cost += r.costUsd; a.reqs += r.requests;
    a.tokens += r.inputTokens + r.cacheReadTokens + r.cacheCreationTokens + r.outputTokens;
    a.fresh += r.inputTokens + r.outputTokens;
    const m = rowMetric(r, metric);
    a.metric += m; grand += m; a.models.add(r.model);
  });

  const list = [...map.values()].sort((a, b) => b.metric - a.metric);
  const wrap = document.getElementById('appCards');
  if (!list.length) {
    wrap.innerHTML = `<div class="card empty" style="grid-column:1/-1"><div><b>当前筛选范围内暂无 AI 用量记录</b></div></div>`;
    return;
  }

  wrap.innerHTML = list.map(a => {
    const meta = getAppMeta(a.appType);
    const share = grand ? ((a.metric / grand) * 100).toFixed(1) : '0.0';
    const isSel = selectedApp === a.appType;
    let primaryText = fmtUsd(a.cost);
    let subText = `${fmt(a.reqs)} 次 · 总 ${fmtCompact(a.tokens)} · 净 ${fmtCompact(a.fresh)} · ${a.models.size} 模型`;
    if (metric === 'tokens_all') {
      primaryText = `${fmtCompact(a.tokens)} <span style="font-size:12px;font-weight:500;color:var(--txt-s)">Tokens</span>`;
      subText = `花费 ${fmtUsd(a.cost)} · ${fmt(a.reqs)} 次 · 净 ${fmtCompact(a.fresh)} · ${a.models.size} 模型`;
    } else if (metric === 'tokens_fresh') {
      primaryText = `${fmtCompact(a.fresh)} <span style="font-size:12px;font-weight:500;color:var(--txt-s)">净 Tokens</span>`;
      subText = `花费 ${fmtUsd(a.cost)} · 总 ${fmtCompact(a.tokens)} · ${fmt(a.reqs)} 次 · ${a.models.size} 模型`;
    } else if (metric === 'requests') {
      primaryText = `${fmt(a.reqs)} <span style="font-size:12px;font-weight:500;color:var(--txt-s)">次</span>`;
      subText = `花费 ${fmtUsd(a.cost)} · 总 ${fmtCompact(a.tokens)} · 净 ${fmtCompact(a.fresh)} · ${a.models.size} 模型`;
    }
    return `
      <div class="app-card ${isSel ? 'selected' : ''}" data-app="${escapeHtml(a.appType)}" style="--app-color:${meta.color}">
        <div class="app-stripe" style="background:${meta.color}"></div>
        <div class="app-card-top">
          <span class="app-title"><span class="dot" style="background:${meta.color}"></span>${escapeHtml(meta.name)}</span>
          <span class="app-share">${share}%</span>
        </div>
        <div class="app-nums">
          <div class="app-cost">${primaryText}</div>
          <div class="app-sub">${subText}</div>
        </div>
      </div>
    `;
  }).join('');

  wrap.querySelectorAll('.app-card').forEach(card => {
    card.addEventListener('click', () => {
      const target = card.dataset.app;
      const sel = document.getElementById('appFilter');
      sel.value = (sel.value === target) ? '__all__' : target;
      render();
    });
  });
}

// === Single-Day 24-Hour Stacked Bar Chart (Colored by Model) ===
function renderHourlyModelBars(hourlyRows, targetDate, metric) {
  const wrap = document.getElementById('dailyBarChart');
  const legend = document.getElementById('appLegend');

  const modelTotals = new Map();
  const hourMap = new Map();
  for (let h = 0; h < 24; h++) hourMap.set(h, new Map());

  hourlyRows.forEach(r => {
    const h = Number(r.hour);
    if (h < 0 || h > 23) return;
    const val = rowMetric(r, metric);
    if (val <= 0) return;
    const grpKey = singleDayGroupBy === 'app' ? r.appType : r.model;
    modelTotals.set(grpKey, (modelTotals.get(grpKey) || 0) + val);
    const hm = hourMap.get(h);
    if (!hm.has(grpKey)) {
      hm.set(grpKey, { val: 0, cost: 0, reqs: 0, tokens: 0, apps: new Set() });
    }
    const slot = hm.get(grpKey);
    slot.val += val;
    slot.cost += r.costUsd;
    slot.reqs += r.requests;
    slot.tokens += r.inputTokens + r.cacheReadTokens + r.cacheCreationTokens + r.outputTokens;
    slot.apps.add(getAppMeta(r.appType).short);
  });

  const modelOrder = [...modelTotals.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const colorMap = new Map();
  if (singleDayGroupBy === 'app') {
    modelOrder.forEach(a => colorMap.set(a, getAppMeta(a).color));
  } else {
    const built = buildModelColorMap(modelOrder);
    built.forEach((v, k) => colorMap.set(k, v));
  }
  const grpLabel = (k) => singleDayGroupBy === 'app' ? getAppMeta(k).short : k;

  if (!modelOrder.length) {
    wrap.innerHTML = `<div class="empty">${escapeHtml(targetDate)} 暂无分时用量记录（早期归档数据仅保留按日汇总）</div>`;
    legend.innerHTML = '';
    return;
  }

  legend.innerHTML = modelOrder.map(mod => {
    const c = colorMap.get(mod);
    return `<span class="legend-item"><span class="dot" style="background:${c}"></span>${escapeHtml(grpLabel(mod))}</span>`;
  }).join('');

  let maxHour = 0;
  const hourTotals = new Map();
  for (let h = 0; h < 24; h++) {
    let sum = 0;
    for (const v of hourMap.get(h).values()) sum += v.val;
    hourTotals.set(h, sum);
    if (sum > maxHour) maxHour = sum;
  }
  maxHour = Math.max(maxHour, 1e-6);

  const niceScale = computeNiceLinearScale(maxHour, metric);
  const topVal = useSqrtScale ? maxHour : niceScale.axisMax;
  const scaleY = (v) => useSqrtScale ? Math.sqrt(Math.max(0, v)) : Math.max(0, v);
  const maxScaled = Math.max(scaleY(topVal), 1e-6);

  const barW = 24;
  const gap = 8;
  const axisW = 68, padL = 8, padR = 16, padT = 22, padB = 32;
  const plotH = 195;
  const plotW = 24 * (barW + gap) + gap;
  const svgW = padL + plotW + padR;
  const svgH = padT + plotH + padB;

  let axisSvg = '';
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH * i) / 4;
    let val;
    if (useSqrtScale) {
      const scaledTick = maxScaled * (1 - i / 4);
      val = scaledTick * scaledTick;
    } else {
      val = niceScale.step * (4 - i);
    }
    const tickText = useSqrtScale ? fmtMetric(val, metric) : fmtAxisTick(val, metric);
    axisSvg += `<text x="${axisW - 8}" y="${y + 4}" text-anchor="end" fill="currentColor" fill-opacity="0.72" font-size="11">${escapeHtml(tickText)}</text>`;
    axisSvg += `<line x1="${axisW - 4}" y1="${y}" x2="${axisW}" y2="${y}" stroke="currentColor" stroke-opacity="0.25" />`;
    grid += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.14" stroke-dasharray="3 3" />`;
  }
  axisSvg += `<line x1="${axisW - 0.5}" y1="${padT}" x2="${axisW - 0.5}" y2="${padT + plotH}" stroke="currentColor" stroke-opacity="0.2" />`;

  const nowHour = (targetDate === localDateStr(new Date())) ? new Date().getHours() : -1;

  const bars = [];
  for (let h = 0; h < 24; h++) {
    const x = padL + gap + h * (barW + gap);
    const hm = hourMap.get(h);
    const total = hourTotals.get(h) || 0;
    const totalH = total > 0 ? (scaleY(total) / maxScaled) * plotH : 0;
    let curY = padT + plotH;
    let segs = '';

    if (total <= 0) {
      // Subtle baseline stub for 0-usage hours so all 24 hours are clearly readable
      segs = `<rect x="${x}" y="${padT + plotH - 2}" width="${barW}" height="2" fill="currentColor" fill-opacity="0.1" rx="1" />`;
    } else {
      for (const mod of modelOrder) {
        const slot = hm.get(mod);
        if (!slot || slot.val <= 0) continue;
        const segH = (slot.val / total) * totalH;
        curY -= segH;
        segs += `<rect x="${x}" y="${curY}" width="${barW}" height="${Math.max(segH, 1.5)}" fill="${colorMap.get(mod)}" rx="2" />`;
      }
    }

    const hourStr = `${String(h).padStart(2, '0')}:00`;
    const isNow = h === nowHour;
    bars.push(`
      <g class="stack-bar hour-bar" data-hour="${h}" style="cursor:pointer">
        <rect x="${x - 3}" y="${padT}" width="${barW + 6}" height="${plotH}" fill="${isNow ? 'rgba(59,130,246,0.06)' : 'transparent'}" rx="4" />
        ${segs}
        ${total > 0 ? `<text x="${x + barW / 2}" y="${curY - 5}" text-anchor="middle" fill="currentColor" fill-opacity="0.76" font-size="9.5">${escapeHtml(fmtMetric(total, metric))}</text>` : ''}
        <text x="${x + barW / 2}" y="${padT + plotH + 17}" text-anchor="middle" fill="${isNow ? '#3b82f6' : 'currentColor'}" fill-opacity="${isNow ? '1' : '0.68'}" font-weight="${isNow ? '700' : '400'}" font-size="10.5">${String(h).padStart(2, '0')}时</text>
      </g>
    `);
  }

  wrap.innerHTML = `
    <div class="bar-chart-wrap">
      <div class="bar-yaxis"><svg width="${axisW}" height="${svgH}" viewBox="0 0 ${axisW} ${svgH}">${axisSvg}</svg></div>
      <div class="bar-scroll"><svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${grid}${bars.join('')}</svg></div>
    </div>
  `;

  const tip = document.getElementById('tooltip');
  wrap.querySelectorAll('.hour-bar').forEach(g => {
    g.addEventListener('mousemove', (e) => {
      const h = Number(g.dataset.hour);
      const hm = hourMap.get(h);
      const items = [...hm.entries()].sort((a, b) => b[1].val - a[1].val);
      const total = hourTotals.get(h) || 0;
      const rangeStr = `${targetDate} ${String(h).padStart(2, '0')}:00 - ${String(h).padStart(2, '0')}:59`;
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX + 12, window.innerWidth - 265) + 'px';
      tip.style.top = (e.clientY + 12) + 'px';
      if (!items.length) {
        tip.innerHTML = `<div style="font-weight:700;margin-bottom:3px;">${escapeHtml(rangeStr)}</div><div style="opacity:0.7">该时段无调用记录</div>`;
        return;
      }
      tip.innerHTML = `
        <div style="font-weight:700;margin-bottom:5px;">${escapeHtml(rangeStr)}</div>
        ${items.map(([mod, slot]) => {
          const c = colorMap.get(mod);
          const pct = total ? ((slot.val / total) * 100).toFixed(0) : '0';
          return `<div style="display:flex;justify-content:space-between;gap:12px;margin:2px 0;">
            <span><span class="dot" style="background:${c};margin-right:5px;"></span>${escapeHtml(grpLabel(mod))}</span>
            <b>${escapeHtml(fmtMetric(slot.val, metric))} <span style="opacity:0.65;font-weight:400">(${pct}%)</span></b>
          </div>`;
        }).join('')}
        <div style="border-top:1px solid var(--border-c);margin-top:5px;padding-top:4px;display:flex;justify-content:space-between;">
          <span>该小时合计</span><b>${escapeHtml(fmtMetric(total, metric))}</b>
        </div>
      `;
    });
    g.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}

// === Single-Day 24-Hour Activity & Intensity Heatmap (Replaces Calendar Heatmap on Single Day) ===
function getHourlyHeatTiers(metric) {
  if (metric === 'tokens_all') {
    return [
      { max: 2e6, color: '#7dd3fc', label: '200万以下' },
      { max: 1e7, color: '#34d399', label: '200万 - 1000万' },
      { max: 3e7, color: '#fbbf24', label: '1000万 - 3000万' },
      { max: 8e7, color: '#f97316', label: '3000万 - 8000万' },
      { max: Infinity, color: '#e11d48', label: '8000万以上' }
    ];
  }
  if (metric === 'tokens_fresh') {
    return [
      { max: 4e5, color: '#7dd3fc', label: '40万以下' },
      { max: 2e6, color: '#34d399', label: '40万 - 200万' },
      { max: 6e6, color: '#fbbf24', label: '200万 - 600万' },
      { max: 1.5e7, color: '#f97316', label: '600万 - 1500万' },
      { max: Infinity, color: '#e11d48', label: '1500万以上' }
    ];
  }
  if (metric === 'requests') {
    return [
      { max: 20, color: '#7dd3fc', label: '20 次以下' },
      { max: 60, color: '#34d399', label: '20 - 60 次' },
      { max: 150, color: '#fbbf24', label: '60 - 150 次' },
      { max: 300, color: '#f97316', label: '150 - 300 次' },
      { max: Infinity, color: '#e11d48', label: '300 次以上' }
    ];
  }
  return [
    { max: 0.5, color: '#7dd3fc', label: '$0.5 以下' },
    { max: 2, color: '#34d399', label: '$0.5 - $2' },
    { max: 6, color: '#fbbf24', label: '$2 - $6' },
    { max: 15, color: '#f97316', label: '$6 - $15' },
    { max: Infinity, color: '#e11d48', label: '$15 以上' }
  ];
}

function renderHourlyHeatmap(hourlyRows, targetDate, metric) {
  const wrap = document.getElementById('heatmapChart');
  const legend = document.getElementById('heatLegend');

  const modelTotals = new Map();
  const hourData = new Map();
  for (let h = 0; h < 24; h++) {
    hourData.set(h, { val: 0, cost: 0, reqs: 0, tokens: 0, fresh: 0, models: new Map() });
  }

  hourlyRows.forEach(r => {
    const h = Number(r.hour);
    if (h < 0 || h > 23) return;
    const v = rowMetric(r, metric);
    const slot = hourData.get(h);
    slot.val += v;
    slot.cost += r.costUsd;
    slot.reqs += r.requests;
    slot.tokens += r.inputTokens + r.cacheReadTokens + r.cacheCreationTokens + r.outputTokens;
    slot.fresh += r.inputTokens + r.outputTokens;
    slot.models.set(r.model, (slot.models.get(r.model) || 0) + v);
    modelTotals.set(r.model, (modelTotals.get(r.model) || 0) + v);
  });

  const modelOrder = [...modelTotals.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const colorMap = buildModelColorMap(modelOrder);

  const tiers = getHourlyHeatTiers(metric);
  const metricTitles = {
    cost: '小时热度：按花费 ($USD)',
    tokens_all: '小时热度：按总 Tokens',
    tokens_fresh: '小时热度：按净 Tokens',
    requests: '小时热度：按请求次数'
  };

  legend.innerHTML = `
    <div class="legend-title">${metricTitles[metric] || '每小时强度档位'}</div>
    <div class="legend-row"><span class="legend-swatch" style="background:currentColor;opacity:0.08"></span><span>无记录 (0)</span></div>
    ${tiers.map(t => `<div class="legend-row"><span class="legend-swatch" style="background:${t.color}"></span><span>${escapeHtml(t.label)}</span></div>`).join('')}
  `;

  // Render 4 time-of-day rows × 6 hours (凌晨 00-05 / 上午 06-11 / 下午 12-17 / 晚上 18-23)
  const periods = [
    { label: '凌晨 00-05', start: 0 },
    { label: '上午 06-11', start: 6 },
    { label: '下午 12-17', start: 12 },
    { label: '晚上 18-23', start: 18 }
  ];

  const cellW = 92, cellH = 44, gapX = 8, gapY = 8, padL = 74, padT = 8;
  const svgW = padL + 6 * (cellW + gapX) + 6;
  const svgH = padT + 4 * (cellH + gapY) + 4;
  const nowHour = (targetDate === localDateStr(new Date())) ? new Date().getHours() : -1;

  let svgParts = '';
  periods.forEach((p, rowIdx) => {
    const y = padT + rowIdx * (cellH + gapY);
    svgParts += `<text x="${padL - 10}" y="${y + cellH / 2 + 4}" text-anchor="end" fill="currentColor" fill-opacity="0.7" font-size="11.5" font-weight="500">${p.label}</text>`;

    for (let col = 0; col < 6; col++) {
      const h = p.start + col;
      const x = padL + col * (cellW + gapX);
      const info = hourData.get(h);
      const tier = matchHeatTier(info.val, tiers);
      const isNow = h === nowHour;

      // Mini bottom stacked model color strip inside each active hour tile!
      let modelStrip = '';
      if (info.val > 0) {
        const sortedMods = [...info.models.entries()].sort((a, b) => b[1] - a[1]);
        let curX = x + 6;
        const usableW = cellW - 12;
        sortedMods.forEach(([mod, mv]) => {
          const w = Math.max(2, (mv / info.val) * usableW);
          modelStrip += `<rect x="${curX.toFixed(1)}" y="${y + cellH - 7}" width="${Math.min(w, x + cellW - 6 - curX).toFixed(1)}" height="3.5" rx="1.5" fill="${colorMap.get(mod) || '#fff'}" />`;
          curX += w;
        });
      }

      const bgFill = tier ? tier.color : 'currentColor';
      const bgOpacity = tier ? '0.24' : '0.06';
      const borderStroke = isNow ? '#3b82f6' : (tier ? tier.color : 'currentColor');
      const borderOp = isNow ? '1' : (tier ? '0.85' : '0.15');
      const borderW = isNow ? '2' : '1.2';

      svgParts += `
        <g class="heat-cell hour-heat-cell" data-hour="${h}" style="cursor:pointer">
          <rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="8" fill="${bgFill}" fill-opacity="${bgOpacity}" stroke="${borderStroke}" stroke-opacity="${borderOp}" stroke-width="${borderW}" />
          <text x="${x + 8}" y="${y + 16}" fill="currentColor" fill-opacity="${info.val > 0 ? '0.92' : '0.5'}" font-size="11" font-weight="600">${String(h).padStart(2, '0')}:00</text>
          ${tier ? `<circle cx="${x + cellW - 11}" cy="${y + 12}" r="4.5" fill="${tier.color}" />` : ''}
          <text x="${x + 8}" y="${y + 31}" fill="currentColor" fill-opacity="${info.val > 0 ? '0.95' : '0.38'}" font-size="11.5" font-weight="${info.val > 0 ? '700' : '400'}">${info.val > 0 ? escapeHtml(fmtMetric(info.val, metric)) : '—'}</text>
          ${modelStrip}
        </g>
      `;
    }
  });

  wrap.innerHTML = `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${svgParts}</svg>`;

  const tip = document.getElementById('tooltip');
  wrap.querySelectorAll('.hour-heat-cell').forEach(el => {
    el.addEventListener('mousemove', (e) => {
      const h = Number(el.dataset.hour);
      const info = hourData.get(h);
      const rangeStr = `${targetDate} ${String(h).padStart(2, '0')}:00 - ${String(h).padStart(2, '0')}:59`;
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX + 12, window.innerWidth - 265) + 'px';
      tip.style.top = (e.clientY + 12) + 'px';
      if (!info || info.val <= 0) {
        tip.innerHTML = `<div><b>${escapeHtml(rangeStr)}</b></div><div style="opacity:0.7">该小时无使用记录</div>`;
      } else {
        const tier = matchHeatTier(info.val, tiers);
        const topMods = [...info.models.entries()].sort((a, b) => b[1] - a[1]).map(([mod, v]) => {
          const c = colorMap.get(mod) || '#3b82f6';
          return `<div style="display:flex;justify-content:space-between;gap:10px;margin:2px 0;">
            <span><span class="dot" style="background:${c};margin-right:5px;"></span>${escapeHtml(grpLabel(mod))}</span>
            <b>${escapeHtml(fmtMetric(v, metric))}</b>
          </div>`;
        }).join('');
        tip.innerHTML = `
          <div style="font-weight:700;margin-bottom:4px;">${escapeHtml(rangeStr)} ${tier ? `<span class="badge" style="border-color:${tier.color};color:${tier.color}">${escapeHtml(tier.label)}</span>` : ''}</div>
          <div>花费: <b>${fmtUsd(info.cost)}</b> · 请求: <b>${fmt(info.reqs)}</b></div>
          <div>总 Tokens: <b>${fmtCompact(info.tokens)}</b> · 净: <b>${fmtCompact(info.fresh)}</b></div>
          <div style="margin-top:5px;border-top:1px solid var(--border-c);padding-top:4px;">${topMods}</div>
        `;
      }
    });
    el.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}

function renderDailyStackedBars(rows, metric) {
  const wrap = document.getElementById('dailyBarChart');
  const legend = document.getElementById('appLegend');
  if (!rows.length) { wrap.innerHTML = '<div class="empty">当前筛选条件下暂无记录</div>'; legend.innerHTML = ''; return; }

  const appTotals = new Map();
  const dayMap = new Map();
  rows.forEach(r => {
    if (r.date === 'unknown') return;
    const val = rowMetric(r, metric);
    appTotals.set(r.appType, (appTotals.get(r.appType) || 0) + val);
    if (!dayMap.has(r.date)) dayMap.set(r.date, new Map());
    const dm = dayMap.get(r.date);
    if (!dm.has(r.appType)) dm.set(r.appType, { val: 0 });
    dm.get(r.appType).val += val;
  });

  const appOrder = [...appTotals.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  legend.innerHTML = appOrder.map(a => {
    const m = getAppMeta(a);
    return `<span class="legend-item"><span class="dot" style="background:${m.color}"></span>${escapeHtml(m.short)}</span>`;
  }).join('');

  const dates = [...dayMap.keys()].sort();
  let maxDay = 0;
  const dayTotals = new Map();
  for (const d of dates) {
    let sum = 0;
    for (const v of dayMap.get(d).values()) sum += v.val;
    dayTotals.set(d, sum);
    if (sum > maxDay) maxDay = sum;
  }
  maxDay = Math.max(maxDay, 1e-6);

  const niceScale = computeNiceLinearScale(maxDay, metric);
  const topVal = useSqrtScale ? maxDay : niceScale.axisMax;
  const scaleY = (v) => useSqrtScale ? Math.sqrt(Math.max(0, v)) : Math.max(0, v);
  const maxScaled = Math.max(scaleY(topVal), 1e-6);

  const barW = Math.max(18, Math.min(40, Math.floor(760 / Math.max(dates.length, 1))));
  const gap = Math.max(6, Math.min(14, Math.floor(barW * 0.35)));
  const axisW = 68, padL = 8, padR = 16, padT = 20, padB = 30;
  const plotH = 195;
  const plotW = Math.max(dates.length * (barW + gap) + gap, 320);
  const svgW = padL + plotW + padR;
  const svgH = padT + plotH + padB;

  let axisSvg = '';
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH * i) / 4;
    let val;
    if (useSqrtScale) {
      const scaledTick = maxScaled * (1 - i / 4);
      val = scaledTick * scaledTick;
    } else {
      val = niceScale.step * (4 - i);
    }
    const tickText = useSqrtScale ? fmtMetric(val, metric) : fmtAxisTick(val, metric);
    axisSvg += `<text x="${axisW - 8}" y="${y + 4}" text-anchor="end" fill="currentColor" fill-opacity="0.72" font-size="11">${escapeHtml(tickText)}</text>`;
    axisSvg += `<line x1="${axisW - 4}" y1="${y}" x2="${axisW}" y2="${y}" stroke="currentColor" stroke-opacity="0.25" />`;
    grid += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.14" stroke-dasharray="3 3" />`;
  }
  axisSvg += `<line x1="${axisW - 0.5}" y1="${padT}" x2="${axisW - 0.5}" y2="${padT + plotH}" stroke="currentColor" stroke-opacity="0.2" />`;

  const bars = dates.map((d, idx) => {
    const x = padL + gap + idx * (barW + gap);
    const dm = dayMap.get(d);
    const total = dayTotals.get(d) || 0;
    const totalH = total > 0 ? (scaleY(total) / maxScaled) * plotH : 0;
    let curY = padT + plotH;
    let segs = '';
    for (const appName of appOrder) {
      const slot = dm.get(appName);
      if (!slot || slot.val <= 0 || total <= 0) continue;
      const h = (slot.val / total) * totalH;
      curY -= h;
      segs += `<rect x="${x}" y="${curY}" width="${barW}" height="${Math.max(h, 1.5)}" fill="${getAppMeta(appName).color}" rx="2" />`;
    }
    const showLabel = dates.length <= 14 || idx % Math.ceil(dates.length / 10) === 0 || idx === dates.length - 1;
    return `
      <g class="stack-bar" data-date="${escapeHtml(d)}" style="cursor:pointer">
        <rect x="${x - 3}" y="${padT}" width="${barW + 6}" height="${plotH}" fill="transparent" />
        ${segs}
        ${dates.length <= 14 ? `<text x="${x + barW / 2}" y="${curY - 5}" text-anchor="middle" fill="currentColor" fill-opacity="0.72" font-size="10">${escapeHtml(fmtMetric(total, metric))}</text>` : ''}
        ${showLabel ? `<text x="${x + barW / 2}" y="${padT + plotH + 17}" text-anchor="middle" fill="currentColor" fill-opacity="0.65" font-size="11">${escapeHtml(d.slice(5))}</text>` : ''}
      </g>
    `;
  }).join('');

  wrap.innerHTML = `
    <div class="bar-chart-wrap">
      <div class="bar-yaxis"><svg width="${axisW}" height="${svgH}" viewBox="0 0 ${axisW} ${svgH}">${axisSvg}</svg></div>
      <div class="bar-scroll" id="barScrollArea"><svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${grid}${bars}</svg></div>
    </div>
  `;
  const scrollArea = document.getElementById('barScrollArea');
  if (scrollArea) scrollArea.scrollLeft = scrollArea.scrollWidth;

  const tip = document.getElementById('tooltip');
  wrap.querySelectorAll('.stack-bar').forEach(g => {
    g.addEventListener('mousemove', (e) => {
      const d = g.dataset.date;
      const dm = dayMap.get(d);
      const items = [...dm.entries()].sort((a, b) => b[1].val - a[1].val);
      const total = dayTotals.get(d) || 0;
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX + 12, window.innerWidth - 235) + 'px';
      tip.style.top = (e.clientY + 12) + 'px';
      tip.innerHTML = `
        <div style="font-weight:700;margin-bottom:5px;">${escapeHtml(d)}（点击可下钻查看 24 小时分布）</div>
        ${items.map(([a, slot]) => {
          const m = getAppMeta(a);
          const pct = total ? ((slot.val / total) * 100).toFixed(0) : '0';
          return `<div style="display:flex;justify-content:space-between;gap:12px;margin:2px 0;">
            <span><span class="dot" style="background:${m.color};margin-right:5px;"></span>${escapeHtml(m.short)}</span>
            <b>${escapeHtml(fmtMetric(slot.val, metric))} <span style="opacity:0.65;font-weight:400">(${pct}%)</span></b>
          </div>`;
        }).join('')}
        <div style="border-top:1px solid var(--border-c);margin-top:5px;padding-top:4px;display:flex;justify-content:space-between;">
          <span>合计</span><b>${escapeHtml(fmtMetric(total, metric))}</b>
        </div>
      `;
    });
    g.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    g.addEventListener('click', () => {
      const d = g.dataset.date;
      if (!d) return;
      document.getElementById('startDate').value = d;
      document.getElementById('endDate').value = d;
      document.querySelectorAll('[data-range]').forEach(b => b.classList.toggle('active', b.dataset.range === 'today' && d === localDateStr(new Date())));
      tip.style.display = 'none';
      render();
    });
  });
}

function getHeatTiers(metric) {
  if (metric === 'tokens_all') {
    return [
      { max: 1e7, color: '#7dd3fc', label: '1000万以下' },
      { max: 5e7, color: '#34d399', label: '1000万 - 5000万' },
      { max: 1e8, color: '#fbbf24', label: '5000万 - 1亿' },
      { max: 3e8, color: '#f97316', label: '1亿 - 3亿' },
      { max: Infinity, color: '#e11d48', label: '3亿以上' }
    ];
  }
  if (metric === 'tokens_fresh') {
    return [
      { max: 2e6, color: '#7dd3fc', label: '200万以下' },
      { max: 1e7, color: '#34d399', label: '200万 - 1000万' },
      { max: 3e7, color: '#fbbf24', label: '1000万 - 3000万' },
      { max: 5e7, color: '#f97316', label: '3000万 - 5000万' },
      { max: Infinity, color: '#e11d48', label: '5000万以上' }
    ];
  }
  if (metric === 'requests') {
    return [
      { max: 100, color: '#7dd3fc', label: '100 次以下' },
      { max: 300, color: '#34d399', label: '100 - 300 次' },
      { max: 700, color: '#fbbf24', label: '300 - 700 次' },
      { max: 1200, color: '#f97316', label: '700 - 1200 次' },
      { max: Infinity, color: '#e11d48', label: '1200 次以上' }
    ];
  }
  return [
    { max: 2, color: '#7dd3fc', label: '$2 以下' },
    { max: 8, color: '#34d399', label: '$2 - $8' },
    { max: 20, color: '#fbbf24', label: '$8 - $20' },
    { max: 40, color: '#f97316', label: '$20 - $40' },
    { max: Infinity, color: '#e11d48', label: '$40 以上' }
  ];
}

function matchHeatTier(val, tiers) {
  if (!val || val <= 0) return null;
  for (const t of tiers) {
    if (val < t.max || t.max === Infinity) return t;
  }
  return tiers[tiers.length - 1];
}

function renderHeatmap(rows, metric) {
  const wrap = document.getElementById('heatmapChart');
  const legend = document.getElementById('heatLegend');
  const dayMap = new Map();
  rows.forEach(r => {
    if (r.date === 'unknown') return;
    if (!dayMap.has(r.date)) dayMap.set(r.date, { val: 0, cost: 0, reqs: 0, tokens: 0, fresh: 0, apps: new Map() });
    const d = dayMap.get(r.date);
    const v = rowMetric(r, metric);
    d.val += v; d.cost += r.costUsd; d.reqs += r.requests;
    d.tokens += r.inputTokens + r.cacheReadTokens + r.cacheCreationTokens + r.outputTokens;
    d.fresh += r.inputTokens + r.outputTokens;
    d.apps.set(r.appType, (d.apps.get(r.appType) || 0) + v);
  });

  const tiers = getHeatTiers(metric);
  const metricTitles = {
    cost: '图例：按花费 ($USD)',
    tokens_all: '图例：按总 Tokens',
    tokens_fresh: '图例：按净 Tokens',
    requests: '图例：按请求次数'
  };

  legend.innerHTML = `
    <div class="legend-title">${metricTitles[metric] || '图例档位'}</div>
    <div class="legend-row"><span class="legend-swatch" style="background:currentColor;opacity:0.08"></span><span>无记录 (0)</span></div>
    ${tiers.map(t => `<div class="legend-row"><span class="legend-swatch" style="background:${t.color}"></span><span>${escapeHtml(t.label)}</span></div>`).join('')}
  `;

  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 150);
  const dow = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - dow);

  const cell = 14, gap = 3, padL = 28, padT = 20;
  const cells = [];
  const monthLabels = [];
  let cur = new Date(start);
  let weekIdx = 0;
  let lastMonth = -1;

  while (cur <= end) {
    const weekMon = new Date(cur);
    if (weekMon.getMonth() !== lastMonth && weekMon.getDate() <= 7) {
      lastMonth = weekMon.getMonth();
      monthLabels.push({ x: padL + weekIdx * (cell + gap), text: `${lastMonth + 1}月` });
    }
    for (let r = 0; r < 7; r++) {
      if (cur > end) break;
      const ds = localDateStr(cur);
      const info = dayMap.get(ds);
      const val = info ? info.val : 0;
      const tier = matchHeatTier(val, tiers);
      cells.push({ x: padL + weekIdx * (cell + gap), y: padT + r * (cell + gap), date: ds, tier, info });
      cur.setDate(cur.getDate() + 1);
    }
    weekIdx++;
  }

  const svgW = padL + weekIdx * (cell + gap) + 10;
  const svgH = padT + 7 * (cell + gap) + 8;
  const dayLabels = ['一', '', '三', '', '五', '', '日'];

  const labelsSvg = dayLabels.map((t, i) => t ? `<text x="4" y="${padT + i * (cell + gap) + 11}" fill="currentColor" fill-opacity="0.65" font-size="10">${t}</text>` : '').join('') +
    monthLabels.map(m => `<text x="${m.x}" y="13" fill="currentColor" fill-opacity="0.65" font-size="11">${m.text}</text>`).join('');

  const rectsSvg = cells.map(c => c.tier
    ? `<rect class="heat-cell" data-date="${c.date}" x="${c.x}" y="${c.y}" width="${cell}" height="${cell}" rx="3" fill="${c.tier.color}" style="cursor:pointer" />`
    : `<rect class="heat-cell" data-date="${c.date}" x="${c.x}" y="${c.y}" width="${cell}" height="${cell}" rx="3" fill="currentColor" fill-opacity="0.08" style="cursor:pointer" />`
  ).join('');

  wrap.innerHTML = `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${labelsSvg}${rectsSvg}</svg>`;

  const tip = document.getElementById('tooltip');
  wrap.querySelectorAll('.heat-cell').forEach(el => {
    el.addEventListener('mousemove', (e) => {
      const ds = el.dataset.date;
      const info = dayMap.get(ds);
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX + 12, window.innerWidth - 235) + 'px';
      tip.style.top = (e.clientY + 12) + 'px';
      if (!info) {
        tip.innerHTML = `<div><b>${ds}</b></div><div style="opacity:0.7">无使用记录</div>`;
      } else {
        const tier = matchHeatTier(info.val, tiers);
        const topApps = [...info.apps.entries()].sort((a, b) => b[1] - a[1])
          .map(([a, v]) => `${getAppMeta(a).short}: ${fmtMetric(v, metric)}`).join('<br>');
        tip.innerHTML = `
          <div style="font-weight:700;margin-bottom:4px;">${ds} ${tier ? `<span class="badge" style="border-color:${tier.color};color:${tier.color}">${escapeHtml(tier.label)}</span>` : ''}</div>
          <div>花费: <b>${fmtUsd(info.cost)}</b> · 请求: <b>${fmt(info.reqs)}</b></div>
          <div>总 Tokens: <b>${fmtCompact(info.tokens)}</b> · 净: <b>${fmtCompact(info.fresh)}</b></div>
          <div style="margin-top:4px;border-top:1px solid var(--border-c);padding-top:4px;">${topApps}</div>
        `;
      }
    });
    el.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    el.addEventListener('click', () => {
      const ds = el.dataset.date;
      if (!ds) return;
      document.getElementById('startDate').value = ds;
      document.getElementById('endDate').value = ds;
      document.querySelectorAll('[data-range]').forEach(b => b.classList.toggle('active', b.dataset.range === 'today' && ds === localDateStr(new Date())));
      tip.style.display = 'none';
      render();
    });
  });
}

function renderTopModels(rows, metric) {
  const wrap = document.getElementById('topModelsBars');
  if (!rows.length) { wrap.innerHTML = '<div class="empty">暂无记录</div>'; return; }
  const singleDay = getSingleSelectedDay();
  const map = new Map();
  let grand = 0;
  rows.forEach(r => {
    const k = `${r.appType}|${r.model}`;
    if (!map.has(k)) map.set(k, { appType: r.appType, model: r.model, val: 0 });
    const v = rowMetric(r, metric);
    map.get(k).val += v; grand += v;
  });
  const list = [...map.values()].sort((a, b) => b.val - a.val).slice(0, 10);
  const maxV = Math.max(...list.map(x => x.val), 1e-6);
  const modelColors = singleDay ? buildModelColorMap(list.map(x => x.model)) : null;

  wrap.innerHTML = list.map(x => {
    const meta = getAppMeta(x.appType);
    const barColor = modelColors ? modelColors.get(x.model) : meta.color;
    const w = (x.val / maxV) * 100;
    const share = grand ? ((x.val / grand) * 100).toFixed(1) : '0.0';
    return `
      <div>
        <div class="bar-row-top">
          <span><b>${escapeHtml(x.model)}</b> <span class="badge" style="border-color:${meta.color};color:${meta.color}">${escapeHtml(meta.short)}</span></span>
          <span><b>${escapeHtml(fmtMetric(x.val, metric))}</b> (${share}%)</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${w.toFixed(2)}%;background:${barColor}"></div></div>
      </div>
    `;
  }).join('');
}

function renderTokenBreakdown(inp, cacheR, cacheC, outp) {
  const wrap = document.getElementById('tokenBreakdown');
  const total = inp + cacheR + cacheC + outp;
  if (!total) { wrap.innerHTML = '<div class="empty">暂无记录</div>'; return; }
  const items = [
    { label: '缓存读取 (Cache Read)', val: cacheR, color: '#14b8a6' },
    { label: '新增输入 (Input)', val: inp, color: '#3b82f6' },
    { label: '输出生成 (Output)', val: outp, color: '#f59e0b' },
    { label: '缓存写入 (Cache Creation)', val: cacheC, color: '#a78bfa' }
  ];
  wrap.innerHTML = items.map(it => {
    const pct = ((it.val / total) * 100).toFixed(1);
    return `
      <div>
        <div class="bar-row-top"><span>${it.label}</span><span><b>${fmtCompact(it.val)}</b> (${pct}%)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${it.color}"></div></div>
      </div>
    `;
  }).join('');
}

function renderTable(rows) {
  const wrap = document.getElementById('tableWrap');
  const metric = document.getElementById('metricSelect').value;
  if (!rows.length && activeTab !== 'byMinute') { wrap.innerHTML = '<div class="empty">暂无数据</div>'; return; }
  const sortScore = (x) => {
    if (metric === 'tokens_all') return x.inp + x.cache + x.outp;
    if (metric === 'tokens_fresh') return x.inp + x.outp;
    if (metric === 'requests') return x.reqs;
    return x.cost;
  };

  if (activeTab === 'byMinute') {
    const sDate = document.getElementById('startDate').value;
    const eDate = document.getElementById('endDate').value;
    const appF = document.getElementById('appFilter').value;
    const modF = document.getElementById('modelFilter').value;
    const list = (rawData?.minuteRows || []).filter(r => {
      if (sDate && r.date !== 'unknown' && r.date < sDate) return false;
      if (eDate && r.date !== 'unknown' && r.date > eDate) return false;
      if (appF !== '__all__' && r.appType !== appF) return false;
      if (modF !== '__all__' && r.model !== modF) return false;
      return true;
    });
    if (!list.length) { wrap.innerHTML = '<div class="empty">当前筛选条件下暂无分时记录</div>'; return; }
    wrap.innerHTML = `<table><thead><tr>
      <th>时间 (精确到分)</th><th>所属软件</th><th>模型名称</th><th class="num">请求数</th><th class="num">新增输入</th><th class="num">缓存读取</th><th class="num">输出生成</th><th class="num">估算花费</th>
    </tr></thead><tbody>${list.map(r => {
      const m = getAppMeta(r.appType);
      return `<tr>
        <td class="mono">${escapeHtml(r.time)}</td>
        <td><span class="dot" style="background:${m.color};margin-right:6px;"></span><b>${escapeHtml(m.short)}</b></td>
        <td class="mono">${escapeHtml(r.model)}</td>
        <td class="num">${fmt(r.requests)}</td><td class="num">${fmt(r.inputTokens)}</td>
        <td class="num">${fmt(r.cacheReadTokens + r.cacheCreationTokens)}</td><td class="num">${fmt(r.outputTokens)}</td>
        <td class="num"><b>${fmtUsd(r.costUsd)}</b></td>
      </tr>`;
    }).join('')}</tbody></table>`;
    return;
  }

  if (activeTab === 'byAppModel') {
    const map = new Map();
    rows.forEach(r => {
      const k = `${r.appType}|${r.model}`;
      if (!map.has(k)) map.set(k, { appType: r.appType, model: r.model, lastTime: r.lastTime || r.date, reqs: 0, inp: 0, cache: 0, outp: 0, cost: 0 });
      const x = map.get(k);
      const t = r.lastTime || r.date;
      if (t && t !== 'unknown' && (!x.lastTime || t > x.lastTime)) x.lastTime = t;
      x.reqs += r.requests; x.inp += r.inputTokens; x.cache += r.cacheReadTokens + r.cacheCreationTokens;
      x.outp += r.outputTokens; x.cost += r.costUsd;
    });
    const list = [...map.values()].sort((a, b) => sortScore(b) - sortScore(a) || b.reqs - a.reqs);
    wrap.innerHTML = `<table><thead><tr>
      <th>所属软件</th><th>模型名称</th><th>最近请求时间</th><th class="num">请求数</th><th class="num">新增输入</th><th class="num">缓存读取</th><th class="num">输出生成</th><th class="num">估算花费</th>
    </tr></thead><tbody>${list.map(r => {
      const m = getAppMeta(r.appType);
      return `<tr>
        <td><span class="dot" style="background:${m.color};margin-right:6px;"></span><b>${escapeHtml(m.short)}</b></td>
        <td class="mono">${escapeHtml(r.model)}</td>
        <td class="mono">${escapeHtml(r.lastTime || '-')}</td>
        <td class="num">${fmt(r.reqs)}</td><td class="num">${fmt(r.inp)}</td>
        <td class="num">${fmt(r.cache)}</td><td class="num">${fmt(r.outp)}</td>
        <td class="num"><b>${fmtUsd(r.cost)}</b></td>
      </tr>`;
    }).join('')}</tbody></table>`;
  } else if (activeTab === 'byDayApp') {
    const map = new Map();
    rows.forEach(r => {
      const k = `${r.date}|${r.appType}`;
      if (!map.has(k)) map.set(k, { date: r.date, lastTime: r.lastTime || r.date, appType: r.appType, reqs: 0, inp: 0, cache: 0, outp: 0, cost: 0 });
      const x = map.get(k);
      const t = r.lastTime || r.date;
      if (t && t !== 'unknown' && (!x.lastTime || t > x.lastTime)) x.lastTime = t;
      x.reqs += r.requests; x.inp += r.inputTokens; x.cache += r.cacheReadTokens + r.cacheCreationTokens;
      x.outp += r.outputTokens; x.cost += r.costUsd;
    });
    const list = [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || b.cost - a.cost);
    wrap.innerHTML = `<table><thead><tr>
      <th>日期 / 最近时刻</th><th>软件</th><th class="num">请求数</th><th class="num">新增输入</th><th class="num">缓存读取</th><th class="num">输出生成</th><th class="num">估算花费</th>
    </tr></thead><tbody>${list.map(r => {
      const m = getAppMeta(r.appType);
      return `<tr>
        <td class="mono">${escapeHtml(r.lastTime || r.date)}</td>
        <td><span class="dot" style="background:${m.color};margin-right:6px;"></span><b>${escapeHtml(m.short)}</b></td>
        <td class="num">${fmt(r.reqs)}</td><td class="num">${fmt(r.inp)}</td>
        <td class="num">${fmt(r.cache)}</td><td class="num">${fmt(r.outp)}</td>
        <td class="num"><b>${fmtUsd(r.cost)}</b></td>
      </tr>`;
    }).join('')}</tbody></table>`;
  } else {
    const map = new Map();
    rows.forEach(r => {
      if (!map.has(r.model)) map.set(r.model, { model: r.model, lastTime: r.lastTime || r.date, apps: new Set(), reqs: 0, inp: 0, cache: 0, outp: 0, cost: 0 });
      const x = map.get(r.model);
      const t = r.lastTime || r.date;
      if (t && t !== 'unknown' && (!x.lastTime || t > x.lastTime)) x.lastTime = t;
      x.apps.add(getAppMeta(r.appType).short);
      x.reqs += r.requests; x.inp += r.inputTokens; x.cache += r.cacheReadTokens + r.cacheCreationTokens;
      x.outp += r.outputTokens; x.cost += r.costUsd;
    });
    const list = [...map.values()].sort((a, b) => sortScore(b) - sortScore(a) || b.reqs - a.reqs);
    wrap.innerHTML = `<table><thead><tr>
      <th>模型名称</th><th>涉及软件</th><th>最近请求时间</th><th class="num">请求数</th><th class="num">新增输入</th><th class="num">缓存读取</th><th class="num">输出生成</th><th class="num">估算花费</th>
    </tr></thead><tbody>${list.map(r => `<tr>
      <td class="mono"><b>${escapeHtml(r.model)}</b></td>
      <td>${[...r.apps].map(a => `<span class="badge">${escapeHtml(a)}</span>`).join(' ')}</td>
      <td class="mono">${escapeHtml(r.lastTime || '-')}</td>
      <td class="num">${fmt(r.reqs)}</td><td class="num">${fmt(r.inp)}</td>
      <td class="num">${fmt(r.cache)}</td><td class="num">${fmt(r.outp)}</td>
      <td class="num"><b>${fmtUsd(r.cost)}</b></td>
    </tr>`).join('')}</tbody></table>`;
  }
}

function exportCsv() {
  const rows = getFilteredRows(false);
  if (!rows.length) return;
  const header = ['date', 'app', 'model', 'requests', 'inputTokens', 'cacheReadTokens', 'cacheCreationTokens', 'outputTokens', 'costUsd'];
  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    header.join(','),
    ...rows.map(r => [
      r.date, getAppMeta(r.appType).short, r.model, r.requests,
      r.inputTokens, r.cacheReadTokens, r.cacheCreationTokens, r.outputTokens, r.costUsd
    ].map(csvCell).join(','))
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ai-usage-${localDateStr(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function refreshFromServer() {
  const btn = document.getElementById('refreshBtn');
  btn.disabled = true;
  btn.textContent = '刷新中...';
  try {
    const res = await app.callServerTool({ name: 'get_usage_data', arguments: {} });
    if (res?.structuredContent?.rows) renderData(res.structuredContent);
  } catch (err) {
    const banner = document.getElementById('statusBanner');
    banner.style.display = 'block';
    banner.textContent = '刷新失败：' + (err?.message || String(err));
  } finally {
    btn.disabled = false;
    btn.textContent = '刷新数据';
  }
}

app.ontoolinput = () => {
  document.getElementById('metaInfo').textContent = '正在汇总各 AI 软件用量...';
};
app.ontoolresult = (result) => {
  if (result?.structuredContent?.rows) {
    renderData(result.structuredContent);
  }
};
app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

document.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => applyRangePreset(b.dataset.range)));
document.getElementById('startDate').addEventListener('change', () => { document.querySelectorAll('[data-range]').forEach(b => b.classList.remove('active')); render(); });
document.getElementById('endDate').addEventListener('change', () => { document.querySelectorAll('[data-range]').forEach(b => b.classList.remove('active')); render(); });
document.getElementById('appFilter').addEventListener('change', render);
document.getElementById('modelFilter').addEventListener('change', render);
document.getElementById('metricSelect').addEventListener('change', render);
document.getElementById('hourGroupToggleBtn').addEventListener('click', (e) => {
  singleDayGroupBy = singleDayGroupBy === 'model' ? 'app' : 'model';
  e.target.textContent = singleDayGroupBy === 'model' ? '分组：按模型大类' : '分组：按四大软件';
  render();
});
document.getElementById('scaleToggleBtn').addEventListener('click', (e) => {
  useSqrtScale = !useSqrtScale;
  e.target.textContent = useSqrtScale ? '刻度：非线性压缩 (√)' : '刻度：标准等距比例';
  render();
});
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
  activeTab = b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
  render();
}));
document.getElementById('refreshBtn').addEventListener('click', refreshFromServer);
document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);

let autoTimer = null;
function setupAutoRefresh() {
  if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  const sec = Number(document.getElementById('autoRefreshSelect').value || 0);
  if (sec > 0) {
    autoTimer = setInterval(() => { refreshFromServer(); }, sec * 1000);
  }
}
document.getElementById('autoRefreshSelect').addEventListener('change', setupAutoRefresh);
setupAutoRefresh();

(async () => {
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (!rawData) {
    await refreshFromServer();
  }
})();
