import {
  generateSampleCSV,
  ingestAndCleanCSV,
  computeCreatorSummary,
  computeTrendScout,
  trainInfluencerModel,
  detectAnomalies,
  optimizeBudget,
  runMultiAgentSystem,
  toCSV,
  buildZipBlob,
  extractCSVFromXlsxBuffer
} from "./pipeline.js";

const state = {
  ingested: null,
  creatorSummary: [],
  trendData: { trends: [], uniqueTopics: 0, weeksCovered: 0 },
  mlModel: { trained: false, metrics: null, predict: null },
  anomalies: [],
  budgetResult: { candidates: [], selected: [], plannedSpending: 0, remainingBudget: 12000 },
  selectedCreatorIds: new Set(),
  simResult: null,
  agentOutput: null,
  isCustomCSV: false,
  usingPythonBackend: false
};

const fmtNum = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString() : "—");
const fmtCurrency = (n) => (Number.isFinite(n) ? `$${Math.round(n).toLocaleString()}` : "—");
const fmtPct = (n) => (Number.isFinite(n) ? `${n.toFixed(2)}%` : "—");

function announce(msg) {
  const el = document.getElementById("live-status");
  if (el) el.textContent = msg;
}

// ---------- Tabs ----------
const tabButtons = [...document.querySelectorAll(".tab-btn")];
const tabPanels = [...document.querySelectorAll(".tab-panel")];

function activateTab(tabBtn, focusTab = false) {
  const targetId = tabBtn.dataset.tab;
  for (const btn of tabButtons) {
    const selected = btn === tabBtn;
    btn.setAttribute("aria-selected", String(selected));
    btn.toggleAttribute("focusgroupstart", selected);
  }
  for (const panel of tabPanels) {
    const isTarget = panel.id === `panel-${targetId}`;
    if (isTarget) {
      panel.removeAttribute("hidden");
      panel.setAttribute("tabindex", "0");
    } else {
      panel.setAttribute("hidden", "until-found");
      panel.removeAttribute("tabindex");
    }
  }
  tabBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (focusTab) tabBtn.focus();
}

for (const btn of tabButtons) {
  btn.addEventListener("click", () => activateTab(btn));
}

// Keyboard navigation fallback when focusgroup is not natively supported
if (!("focusGroup" in HTMLElement.prototype)) {
  const tablist = document.querySelector(".tablist");
  tablist.addEventListener("keydown", (e) => {
    const idx = tabButtons.indexOf(document.activeElement);
    if (idx === -1) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % tabButtons.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + tabButtons.length) % tabButtons.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabButtons.length - 1;
    if (next !== -1) {
      e.preventDefault();
      activateTab(tabButtons[next], true);
    }
  });
}

// Sync tab when browser Find-in-Page reveals a hidden="until-found" panel
for (const panel of tabPanels) {
  panel.addEventListener("beforematch", () => {
    const id = panel.id.replace("panel-", "");
    const btn = tabButtons.find((b) => b.dataset.tab === id);
    if (btn) activateTab(btn);
  });
}

// ---------- Sortable Tables ----------
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function setupSortableTable(tableId) {
  const table = document.getElementById(tableId);
  if (!table) return;
  const tbody = table.tBodies[0];

  function sortBy(button) {
    const th = button.closest("th");
    const direction = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
    for (const header of table.tHead.rows[0].cells) header.removeAttribute("aria-sort");
    th.setAttribute("aria-sort", direction);

    const index = th.cellIndex;
    const type = th.dataset.type || "string";
    const factor = direction === "ascending" ? 1 : -1;
    const getVal = (row) => row.cells[index].dataset.value ?? row.cells[index].textContent.trim();

    const rows = [...tbody.rows].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (type === "number") return factor * (Number(va) - Number(vb));
      return factor * collator.compare(va, vb);
    });

    for (const row of rows) {
      if (typeof tbody.moveBefore === "function") tbody.moveBefore(row, null);
      else tbody.appendChild(row);
    }
    announce(`Sorted by ${button.textContent.trim()}, ${direction}, ${rows.length} rows`);
  }

  table.addEventListener("command", (e) => {
    if (e.command === "--sort") sortBy(e.source);
  });

  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    for (const btn of table.tHead.querySelectorAll('button[command="--sort"]')) {
      btn.addEventListener("click", () => sortBy(btn));
    }
  }
}

setupSortableTable("trend-table");
setupSortableTable("creator-table");

// ---------- Pipeline Execution (Python Backend + JS Fallback) ----------
async function apiPost(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function applyPythonPayload(payload, isCustom = false) {
  state.usingPythonBackend = true;
  state.ingested = {
    filename: payload.filename,
    delimiter: payload.delimiter,
    originalRowCount: payload.originalRowCount,
    badRows: payload.badRows || [],
    diagnostics: payload.diagnostics,
    posts: payload.posts
  };
  state.isCustomCSV = isCustom;
  state.creatorSummary = payload.creatorSummary || [];
  state.trendData = payload.trendData || { trends: [], uniqueTopics: 0, weeksCovered: 0 };
  state.mlModel = {
    trained: Boolean(payload.mlModel?.trained),
    metrics: payload.mlModel?.metrics || null,
    predict: null
  };
  state.anomalies = payload.anomalies || [];

  runBudgetOptimizer();
  resetSimulator();
  refreshAgents();
  renderAll();

  document.getElementById("dataset-label").textContent = `Python ML · ${payload.filename} (${payload.posts.length} posts)`;
  document.getElementById("reset-sample-btn").hidden = !isCustom;
}

function runFullPipeline(csvText, filename, isCustom = false) {
  const ingested = ingestAndCleanCSV(csvText, filename);
  state.usingPythonBackend = false;
  state.ingested = ingested;
  state.isCustomCSV = isCustom;
  state.creatorSummary = computeCreatorSummary(ingested.posts);
  state.trendData = computeTrendScout(ingested.posts);
  state.mlModel = trainInfluencerModel(ingested.posts);

  const contam = Number(document.getElementById("anomaly-contamination").value || 0.05);
  state.anomalies = detectAnomalies(ingested.posts, contam);

  runBudgetOptimizer();
  resetSimulator();
  refreshAgents();
  renderAll();

  document.getElementById("dataset-label").textContent = `${ingested.filename} (${ingested.posts.length} posts)`;
  document.getElementById("reset-sample-btn").hidden = !isCustom;
}

function runBudgetOptimizer() {
  const budget = Math.max(100, Number(document.getElementById("brief-budget").value || 12000));
  const platform = document.getElementById("brief-platform").value || "all";
  state.budgetResult = optimizeBudget(state.creatorSummary, budget, platform);
  state.selectedCreatorIds = new Set(state.budgetResult.selected.map((c) => c.creator_id));
}

function refreshAgents() {
  const activePlan = state.creatorSummary.filter((c) => state.selectedCreatorIds.has(c.creator_id));
  state.agentOutput = runMultiAgentSystem({
    trends: state.trendData.trends,
    creatorSummary: state.creatorSummary,
    modelMetrics: state.mlModel.metrics,
    anomalies: state.anomalies,
    budgetPlan: activePlan
  });
}

// ---------- Renderers ----------
function renderAll() {
  renderOverview();
  renderTrends();
  renderCreators();
  renderPlanner();
  renderAuditor();
  renderSimulator();
  renderAgents();
  renderReports();
}

function renderOverview() {
  const filter = document.getElementById("overview-platform-filter").value;
  const posts =
    filter === "all"
      ? state.ingested.posts
      : state.ingested.posts.filter((p) => p.platform === filter);

  const totalViews = posts.reduce((s, p) => s + p.views, 0);
  const validEng = posts.filter((p) => Number.isFinite(p.engagement_rate));
  const avgEng = validEng.length ? validEng.reduce((s, p) => s + p.engagement_rate, 0) / validEng.length : 0;
  const uniqueCreators = new Set(posts.map((p) => p.creator_id)).size;
  const verifiedCount = posts.filter((p) => p.followers_verified_for_post).length;

  document.getElementById("overview-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Valid Posts</div>
      <div class="kpi-value">${fmtNum(posts.length)}</div>
      <div class="kpi-sub">of ${fmtNum(state.ingested.originalRowCount)} raw records</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Unique Creators</div>
      <div class="kpi-value">${fmtNum(uniqueCreators)}</div>
      <div class="kpi-sub">Active in selection</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Total Views</div>
      <div class="kpi-value">${fmtNum(totalViews)}</div>
      <div class="kpi-sub">Avg ${fmtNum(posts.length ? totalViews / posts.length : 0)} / post</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Avg Engagement Rate</div>
      <div class="kpi-value">${fmtPct(avgEng)}</div>
      <div class="kpi-sub">${fmtNum(verifiedCount)} verified snapshots</div>
    </div>
  `;

  // Weekly chart SVG
  const byWeek = new Map();
  for (const p of posts) {
    const cur = byWeek.get(p.week_start) || { week: p.week, weekStart: p.week_start, views: 0, count: 0 };
    cur.views += p.views;
    cur.count += 1;
    byWeek.set(p.week_start, cur);
  }
  const weeks = [...byWeek.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const maxV = Math.max(1, ...weeks.map((w) => w.views));

  const svgW = 640;
  const svgH = 210;
  const padL = 48;
  const padB = 28;
  const plotW = svgW - padL - 16;
  const plotH = svgH - padB - 16;
  const barW = weeks.length ? Math.max(14, Math.min(44, plotW / weeks.length - 10)) : 20;

  const bars = weeks
    .map((w, i) => {
      const x = padL + (i + 0.5) * (plotW / Math.max(1, weeks.length)) - barW / 2;
      const h = (w.views / maxV) * plotH;
      const y = 16 + plotH - h;
      const label = w.weekStart.slice(5);
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="4" fill="#4f46e5" opacity="0.88">
            <title>${w.weekStart}: ${fmtNum(w.views)} views (${w.count} posts)</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${svgH - 8}" text-anchor="middle" font-size="10" fill="#5a6275">${label}</text>
        </g>
      `;
    })
    .join("");

  document.getElementById("overview-weekly-chart").innerHTML = `
    <svg viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Weekly views bar chart">
      <line x1="${padL}" y1="${16 + plotH}" x2="${svgW - 12}" y2="${16 + plotH}" stroke="#e4e7ef" />
      <text x="${padL - 6}" y="22" text-anchor="end" font-size="10" fill="#5a6275">${Math.round(maxV / 1000)}k</text>
      <text x="${padL - 6}" y="${16 + plotH}" text-anchor="end" font-size="10" fill="#5a6275">0</text>
      ${bars}
    </svg>
  `;

  // Platform Split
  const allPosts = state.ingested.posts;
  const platGroups = new Map();
  for (const p of allPosts) {
    if (!platGroups.has(p.platform)) platGroups.set(p.platform, []);
    platGroups.get(p.platform).push(p);
  }
  const grandTotalViews = Math.max(1, allPosts.reduce((s, p) => s + p.views, 0));

  document.getElementById("overview-platform-split").innerHTML = `
    <div class="bar-list">
      ${[...platGroups.entries()]
        .map(([plat, list]) => {
          const v = list.reduce((s, p) => s + p.views, 0);
          const pct = (v / grandTotalViews) * 100;
          const engList = list.filter((p) => Number.isFinite(p.engagement_rate));
          const eng = engList.length ? engList.reduce((s, p) => s + p.engagement_rate, 0) / engList.length : 0;
          return `
            <div class="bar-row">
              <div class="bar-meta">
                <strong style="text-transform:capitalize">${plat} (${list.length} posts)</strong>
                <span>${pct.toFixed(1)}% views · ${fmtPct(eng)} eng.</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct.toFixed(1)}%"></div>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  // Category Breakdown
  const catMap = new Map();
  for (const p of posts) {
    if (!catMap.has(p.category)) catMap.set(p.category, []);
    catMap.get(p.category).push(p);
  }
  const cats = [...catMap.entries()]
    .map(([cat, list]) => ({
      cat,
      avgViews: list.reduce((s, p) => s + p.views, 0) / list.length,
      count: list.length
    }))
    .sort((a, b) => b.avgViews - a.avgViews);
  const maxCat = Math.max(1, ...cats.map((c) => c.avgViews));

  document.getElementById("overview-category-list").innerHTML = `
    <div class="bar-list">
      ${cats
        .map(
          (c) => `
        <div class="bar-row">
          <div class="bar-meta">
            <span><strong>${c.cat}</strong> (${c.count} posts)</span>
            <span>${fmtNum(c.avgViews)} avg views</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${((c.avgViews / maxCat) * 100).toFixed(1)}%"></div>
          </div>
        </div>
      `
        )
        .join("")}
    </div>
  `;

  // Quality Diagnostics
  const d = state.ingested.diagnostics;
  document.getElementById("overview-quality-box").innerHTML = `
    <div class="diag-list">
      <div class="diag-item"><span>Delimiter</span><strong>${JSON.stringify(state.ingested.delimiter)}</strong></div>
      <div class="diag-item"><span>Valid records</span><strong>${d.validRecords}</strong></div>
      <div class="diag-item"><span>Invalid dates</span><strong>${d.invalidDate}</strong></div>
      <div class="diag-item"><span>Missing creator IDs</span><strong>${d.invalidCreator}</strong></div>
      <div class="diag-item"><span>Missing post IDs</span><strong>${d.invalidPost}</strong></div>
      <div class="diag-item"><span>Verified snapshots</span><strong>${d.verifiedFollowerRecords}</strong></div>
    </div>
  `;
}

function renderTrends() {
  const { trends, uniqueTopics, weeksCovered } = state.trendData;
  const search = document.getElementById("trend-search").value.trim().toLowerCase();
  const statusFilter = document.getElementById("trend-status-filter").value;

  const risingCount = trends.filter((t) => t.trend_status === "Rising").length;

  document.getElementById("trend-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Unique Hashtags</div>
      <div class="kpi-value">${uniqueTopics}</div>
      <div class="kpi-sub">${weeksCovered} weeks covered</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Tracked Topics (3+ wks)</div>
      <div class="kpi-value">${trends.length}</div>
      <div class="kpi-sub">Eligible for slope calc</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Rising Topics</div>
      <div class="kpi-value">${risingCount}</div>
      <div class="kpi-sub">Positive weekly slope</div>
    </div>
  `;

  const filtered = trends.filter(
    (t) =>
      (!search || t.hashtag.includes(search)) &&
      (statusFilter === "all" || t.trend_status === statusFilter)
  );

  document.getElementById("trend-table-body").innerHTML = filtered.length
    ? filtered
        .map((t) => {
          const badgeCls =
            t.trend_status === "Rising"
              ? "badge-good"
              : t.trend_status === "Declining"
              ? "badge-bad"
              : "badge-neutral";
          return `
            <tr>
              <td data-value="${t.hashtag}">#${t.hashtag}</td>
              <td data-value="${t.total_posts}">${t.total_posts}</td>
              <td data-value="${t.active_weeks}">${t.active_weeks}</td>
              <td data-value="${t.weekly_growth_slope}">${t.weekly_growth_slope > 0 ? "+" : ""}${t.weekly_growth_slope}</td>
              <td data-value="${t.trend_status}"><span class="badge ${badgeCls}">${t.trend_status}</span></td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="5">No matching hashtags found.</td></tr>`;

  const topRising = trends.filter((t) => t.weekly_growth_slope > 0).slice(0, 6);
  const maxSlope = Math.max(0.1, ...topRising.map((t) => t.weekly_growth_slope));

  document.getElementById("trend-rising-bars").innerHTML = topRising.length
    ? `<div class="bar-list">${topRising
        .map(
          (t) => `
          <div class="bar-row">
            <div class="bar-meta">
              <span><strong>#${t.hashtag}</strong></span>
              <span>+${t.weekly_growth_slope} / wk</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${((t.weekly_growth_slope / maxSlope) * 100).toFixed(1)}%"></div>
            </div>
          </div>
        `
        )
        .join("")}</div>`
    : `<p class="card-desc">No rising hashtags with 3+ active weeks yet.</p>`;
}

function renderCreators() {
  const search = document.getElementById("creator-search").value.trim().toLowerCase();
  const rows = state.creatorSummary.filter((c) => !search || c.creator_id.toLowerCase().includes(search));

  document.getElementById("creator-table-body").innerHTML = rows
    .map(
      (c) => `
      <tr>
        <td data-value="${c.creator_id}"><strong>${c.creator_id}</strong></td>
        <td data-value="${c.platform}" style="text-transform:capitalize">${c.platform}</td>
        <td data-value="${c.category}">${c.category}</td>
        <td data-value="${c.total_posts}">${c.total_posts}</td>
        <td data-value="${c.average_views}">${fmtNum(c.average_views)}</td>
        <td data-value="${c.median_views}">${fmtNum(c.median_views)}</td>
        <td data-value="${c.average_engagement_rate}">${fmtPct(c.average_engagement_rate)}</td>
        <td data-value="${c.estimated_fee || 0}">${c.estimated_fee ? fmtCurrency(c.estimated_fee) : "—"}</td>
      </tr>
    `
    )
    .join("");

  const mlBox = document.getElementById("ml-metrics-box");
  if (state.mlModel.trained && state.mlModel.metrics) {
    const m = state.mlModel.metrics;
    mlBox.innerHTML = `
      <div class="diag-list">
        <div class="diag-item" style="background:rgba(255,255,255,0.08)"><span>MAE (views)</span><strong>${fmtNum(m.MAE_views)}</strong></div>
        <div class="diag-item" style="background:rgba(255,255,255,0.08)"><span>R² Score</span><strong>${m.R2}</strong></div>
        <div class="diag-item" style="background:rgba(255,255,255,0.08)"><span>Test Posts</span><strong>${m.test_records}</strong></div>
        <div class="diag-item" style="background:rgba(255,255,255,0.08)"><span>Holdout Creators</span><strong>${m.test_creators}</strong></div>
      </div>
    `;
  } else {
    mlBox.innerHTML = `<p class="card-desc">Need at least 30 posts and 4 creators to train the Random Forest model.</p>`;
  }

  const catSelect = document.getElementById("pred-category");
  const cats = [...new Set(state.ingested.posts.map((p) => p.category))];
  const prevCat = catSelect.value;
  catSelect.innerHTML = cats.map((c) => `<option value="${c}">${c}</option>`).join("");
  if (cats.includes(prevCat)) catSelect.value = prevCat;
}

function renderPlanner() {
  const budget = Math.max(100, Number(document.getElementById("brief-budget").value || 12000));
  const platform = document.getElementById("brief-platform").value || "all";

  const candidates = state.creatorSummary
    .filter((c) => Number.isFinite(c.estimated_fee) && c.estimated_fee > 0)
    .filter((c) => platform === "all" || c.platform === platform)
    .map((c) => ({
      ...c,
      views_per_unit: c.median_views / c.estimated_fee
    }))
    .sort((a, b) => b.views_per_unit - a.views_per_unit);

  const selected = candidates.filter((c) => state.selectedCreatorIds.has(c.creator_id));
  const plannedSpend = selected.reduce((s, c) => s + c.estimated_fee, 0);
  const remaining = budget - plannedSpend;
  const projectedViews = selected.reduce((s, c) => s + c.median_views, 0);

  document.getElementById("planner-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Planned Spend</div>
      <div class="kpi-value">${fmtCurrency(plannedSpend)}</div>
      <div class="kpi-sub">${selected.length} creators selected</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Remaining Budget</div>
      <div class="kpi-value" style="color:${remaining < 0 ? "var(--bad)" : "inherit"}">${fmtCurrency(remaining)}</div>
      <div class="kpi-sub">of ${fmtCurrency(budget)} cap</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Projected Median Views</div>
      <div class="kpi-value">${fmtNum(projectedViews)}</div>
      <div class="kpi-sub">Historical views-per-fee baseline</div>
    </div>
  `;

  document.getElementById("planner-table-body").innerHTML = candidates.length
    ? candidates
        .map((c) => {
          const checked = state.selectedCreatorIds.has(c.creator_id) ? "checked" : "";
          return `
            <tr>
              <td><input type="checkbox" class="planner-check" data-creator="${c.creator_id}" ${checked} aria-label="Select ${c.creator_id}"></td>
              <td><strong>${c.creator_id}</strong></td>
              <td style="text-transform:capitalize">${c.platform}</td>
              <td>${c.category}</td>
              <td>${fmtCurrency(c.estimated_fee)}</td>
              <td>${fmtNum(c.median_views)}</td>
              <td>${c.views_per_unit.toFixed(1)}</td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="7">No creators with valid estimated_fee for this filter.</td></tr>`;
}

function renderAuditor() {
  const flagged = state.anomalies;
  const pending = flagged.filter((a) => a.review_state === "Flagged").length;
  const cleared = flagged.filter((a) => a.review_state === "Cleared").length;

  document.getElementById("auditor-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Flagged Records</div>
      <div class="kpi-value">${flagged.length}</div>
      <div class="kpi-sub">Out of ${state.ingested.posts.length} posts</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Pending Review</div>
      <div class="kpi-value">${pending}</div>
      <div class="kpi-sub">Require human inspection</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Cleared</div>
      <div class="kpi-value">${cleared}</div>
      <div class="kpi-sub">Marked safe by reviewer</div>
    </div>
  `;

  document.getElementById("auditor-table-body").innerHTML = flagged.length
    ? flagged
        .map(
          (a, idx) => `
        <tr>
          <td><strong>${a.creator_id}</strong></td>
          <td>${a.post_id}</td>
          <td style="text-transform:capitalize">${a.platform}</td>
          <td>${fmtNum(a.views)}</td>
          <td>${fmtNum(a.likes)}</td>
          <td>${fmtNum(a.comments)}</td>
          <td>${fmtPct(a.engagement_rate)}</td>
          <td><span class="badge badge-warn">${a.signal}</span></td>
          <td>
            <select class="audit-status-select" data-idx="${idx}" aria-label="Review status for ${a.post_id}">
              <option value="Flagged" ${a.review_state === "Flagged" ? "selected" : ""}>Flagged</option>
              <option value="Cleared" ${a.review_state === "Cleared" ? "selected" : ""}>Cleared</option>
              <option value="Confirmed Risk" ${a.review_state === "Confirmed Risk" ? "selected" : ""}>Confirmed Risk</option>
            </select>
          </td>
        </tr>
      `
        )
        .join("")
    : `<tr><td colspan="9">Need at least 20 records for Isolation Forest baseline.</td></tr>`;
}

function resetSimulator() {
  state.simResult = {
    action: "none",
    roster: [...state.creatorSummary]
  };
}

function renderSimulator() {
  const targetSel = document.getElementById("sim-target-creator");
  const replaceSel = document.getElementById("sim-replacement-creator");
  const prevTarget = targetSel.value;
  const prevReplace = replaceSel.value;

  const opts = state.creatorSummary.map((c) => `<option value="${c.creator_id}">${c.creator_id} (${c.category})</option>`).join("");
  targetSel.innerHTML = opts;
  replaceSel.innerHTML = opts;
  if (state.creatorSummary.some((c) => c.creator_id === prevTarget)) targetSel.value = prevTarget;
  if (state.creatorSummary.some((c) => c.creator_id === prevReplace)) replaceSel.value = prevReplace;
  else if (state.creatorSummary.length > 1) replaceSel.value = state.creatorSummary[1].creator_id;

  const base = state.creatorSummary;
  const sim = state.simResult ? state.simResult.roster : base;

  const summarize = (list) => ({
    count: list.length,
    avgViews: list.length ? list.reduce((s, c) => s + c.average_views, 0) / list.length : 0,
    totalMedianViews: list.reduce((s, c) => s + c.median_views, 0),
    avgEng: list.length ? list.reduce((s, c) => s + c.average_engagement_rate, 0) / list.length : 0,
    totalFee: list.reduce((s, c) => s + (c.estimated_fee || 0), 0)
  });

  const b = summarize(base);
  const s = summarize(sim);
  const viewDelta = s.avgViews - b.avgViews;
  const feeDelta = s.totalFee - b.totalFee;

  document.getElementById("sim-comparison-grid").innerHTML = `
    <article class="card">
      <div class="card-header"><div><h2>Baseline Roster</h2><p class="card-desc">${b.count} creators</p></div></div>
      <div class="diag-list">
        <div class="diag-item"><span>Avg Views / Creator</span><strong>${fmtNum(b.avgViews)}</strong></div>
        <div class="diag-item"><span>Total Median Views</span><strong>${fmtNum(b.totalMedianViews)}</strong></div>
        <div class="diag-item"><span>Avg Engagement</span><strong>${fmtPct(b.avgEng)}</strong></div>
        <div class="diag-item"><span>Total Est. Fees</span><strong>${fmtCurrency(b.totalFee)}</strong></div>
      </div>
    </article>
    <article class="card">
      <div class="card-header"><div><h2>Simulated Outcome</h2><p class="card-desc">${s.count} creators</p></div></div>
      <div class="diag-list">
        <div class="diag-item">
          <span>Avg Views / Creator</span>
          <strong>${fmtNum(s.avgViews)} <span class="${viewDelta >= 0 ? "delta-pos" : "delta-neg"}">(${viewDelta >= 0 ? "+" : ""}${fmtNum(viewDelta)})</span></strong>
        </div>
        <div class="diag-item"><span>Total Median Views</span><strong>${fmtNum(s.totalMedianViews)}</strong></div>
        <div class="diag-item"><span>Avg Engagement</span><strong>${fmtPct(s.avgEng)}</strong></div>
        <div class="diag-item">
          <span>Total Est. Fees</span>
          <strong>${fmtCurrency(s.totalFee)} <span class="${feeDelta <= 0 ? "delta-pos" : "delta-neg"}">(${feeDelta >= 0 ? "+" : ""}${fmtCurrency(feeDelta)})</span></strong>
        </div>
      </div>
    </article>
  `;

  document.getElementById("sim-table-body").innerHTML = sim
    .map(
      (c) => `
      <tr>
        <td><strong>${c.creator_id}</strong></td>
        <td style="text-transform:capitalize">${c.platform}</td>
        <td>${c.category}</td>
        <td>${fmtNum(c.average_views)}</td>
        <td>${fmtNum(c.median_views)}</td>
        <td>${fmtPct(c.average_engagement_rate)}</td>
        <td>${c.estimated_fee ? fmtCurrency(c.estimated_fee) : "—"}</td>
      </tr>
    `
    )
    .join("");
}

function renderAgents() {
  refreshAgents();
  const { reports, recommendation } = state.agentOutput;

  document.getElementById("agent-cards").innerHTML = reports
    .map(
      (r) => `
      <article class="card">
        <div class="agent-card-title">${r.agent}</div>
        <p class="agent-finding">${r.finding}</p>
        ${r.model_status ? `<p class="card-desc" style="margin-top:8px">Model: ${r.model_status}</p>` : ""}
      </article>
    `
    )
    .join("");

  document.getElementById("campaign-manager-card").innerHTML = `
    <div class="card-header">
      <div>
        <h2>Campaign Manager — Final Strategy</h2>
        <p class="card-desc">Synthesized cross-agent recommendation</p>
      </div>
    </div>
    <p style="margin:0;line-height:1.6">${recommendation}</p>
  `;
}

function getExportFiles() {
  const activePlan = state.creatorSummary.filter((c) => state.selectedCreatorIds.has(c.creator_id));
  const d = state.ingested.diagnostics;
  const qualityTxt = [
    "CREATORPULSE DATA QUALITY REPORT",
    `Uploaded file: ${state.ingested.filename}`,
    `Original records: ${state.ingested.originalRowCount}`,
    `Valid records: ${d.validRecords}`,
    `Unique creators: ${d.uniqueCreators}`,
    `Verified follower snapshots: ${d.verifiedFollowerRecords}`,
    `ML model trained: ${state.mlModel.trained}`
  ].join("\n");

  const files = [
    { name: "cleaned_posts.csv", desc: "Validated & feature-engineered post records", content: toCSV(state.ingested.posts) },
    { name: "creator_performance.csv", desc: "Creator leaderboard & engagement summary", content: toCSV(state.creatorSummary) },
    { name: "trend_report.csv", desc: "Hashtag weekly linear growth slopes", content: toCSV(state.trendData.trends) },
    { name: "anomaly_report.csv", desc: "Isolation Forest flagged posts & review status", content: toCSV(state.anomalies) },
    { name: "budget_plan.csv", desc: "Selected creator roster & fee allocations", content: toCSV(activePlan) },
    { name: "what_if_results.csv", desc: "Simulated creator roster outcomes", content: toCSV(state.simResult ? state.simResult.roster : state.creatorSummary) },
    { name: "agent_reports.csv", desc: "Multi-agent findings summary", content: toCSV(state.agentOutput.reports) },
    { name: "data_quality_report.txt", desc: "Pipeline ingestion & validation summary", content: qualityTxt }
  ];

  return { files, qualityTxt };
}

function triggerDownload(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderReports() {
  const { files, qualityTxt } = getExportFiles();
  document.getElementById("quality-report-preview").textContent = qualityTxt;

  document.getElementById("export-cards").innerHTML = files
    .map(
      (f, i) => `
      <article class="card export-card">
        <div>
          <div class="export-meta">${f.name}</div>
          <p class="card-desc" style="margin-top:6px">${f.desc}</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm single-export-btn" data-idx="${i}" ${!f.content ? "disabled" : ""}>
          Download
        </button>
      </article>
    `
    )
    .join("");
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// ---------- Event Listeners ----------
document.getElementById("csv-upload-input").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const contam = Number(document.getElementById("anomaly-contamination").value || 0.05);
    if (state.usingPythonBackend) {
      document.getElementById("dataset-label").textContent = `Running Python ML on ${file.name}...`;
      const buf = await file.arrayBuffer();
      const fileBase64 = arrayBufferToBase64(buf);
      const payload = await apiPost("/api/upload", { filename: file.name, fileBase64, contamination: contam });
      applyPythonPayload(payload, true);
    } else {
      if (file.name.toLowerCase().endsWith(".xlsx") || file.name.toLowerCase().endsWith(".xlsm")) {
        const buf = await file.arrayBuffer();
        const csvText = await extractCSVFromXlsxBuffer(buf);
        runFullPipeline(csvText, file.name, true);
      } else if (file.name.toLowerCase().endsWith(".xls")) {
        throw new Error("Legacy .xls binary format is not supported; please save as .xlsx or .csv.");
      } else {
        const text = await file.text();
        runFullPipeline(text, file.name, true);
      }
    }
    announce(`Loaded ${file.name} successfully.`);
  } catch (err) {
    alert(`Upload Error: ${err.message}`);
  }
  e.target.value = "";
});

document.getElementById("reset-sample-btn").addEventListener("click", async () => {
  if (state.usingPythonBackend) {
    const payload = await apiPost("/api/reset", {});
    applyPythonPayload(payload, false);
  } else {
    runFullPipeline(generateSampleCSV(), "sample_creatorpulse.csv", false);
  }
});

document.getElementById("overview-platform-filter").addEventListener("change", renderOverview);
document.getElementById("trend-search").addEventListener("input", renderTrends);
document.getElementById("trend-status-filter").addEventListener("change", renderTrends);
document.getElementById("creator-search").addEventListener("input", renderCreators);

document.getElementById("predict-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const out = document.getElementById("prediction-output");
  if (!state.mlModel.trained) {
    out.textContent = "ML model requires at least 30 posts and 4 creators.";
    out.classList.add("visible");
    return;
  }
  const input = {
    platform: document.getElementById("pred-platform").value,
    category: document.getElementById("pred-category").value,
    followers: Number(document.getElementById("pred-followers").value || 100000),
    weekday: Number(document.getElementById("pred-weekday").value || 4),
    caption: document.getElementById("pred-caption").value
  };
  let pred;
  if (state.usingPythonBackend) {
    const res = await apiPost("/api/predict", input);
    pred = res.predicted_views;
  } else {
    pred = state.mlModel.predict(input);
  }
  out.innerHTML = `Predicted performance: <strong>${fmtNum(pred)} views</strong>`;
  out.classList.add("visible");
});

document.getElementById("planner-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.usingPythonBackend) {
    const budget = Math.max(100, Number(document.getElementById("brief-budget").value || 12000));
    const platform = document.getElementById("brief-platform").value || "all";
    state.budgetResult = await apiPost("/api/budget", { budget, platform });
    state.selectedCreatorIds = new Set(state.budgetResult.selected.map((c) => c.creator_id));
  } else {
    runBudgetOptimizer();
  }
  renderPlanner();
  renderAgents();
  renderReports();
});

document.getElementById("planner-table-body").addEventListener("change", (e) => {
  if (!e.target.classList.contains("planner-check")) return;
  const id = e.target.dataset.creator;
  if (e.target.checked) state.selectedCreatorIds.add(id);
  else state.selectedCreatorIds.delete(id);
  renderPlanner();
  renderAgents();
  renderReports();
});

document.getElementById("anomaly-contamination").addEventListener("change", async (e) => {
  const contam = Number(e.target.value);
  if (state.usingPythonBackend) {
    const res = await apiPost("/api/anomalies", { contamination: contam });
    state.anomalies = res.anomalies || [];
  } else {
    state.anomalies = detectAnomalies(state.ingested.posts, contam);
  }
  renderAuditor();
  renderAgents();
  renderReports();
});

document.getElementById("auditor-table-body").addEventListener("change", (e) => {
  if (!e.target.classList.contains("audit-status-select")) return;
  const idx = Number(e.target.dataset.idx);
  if (state.anomalies[idx]) {
    state.anomalies[idx].review_state = e.target.value;
    renderAuditor();
    renderAgents();
    renderReports();
  }
});

document.getElementById("sim-action").addEventListener("change", (e) => {
  document.getElementById("sim-replacement-wrap").hidden = e.target.value !== "replace";
});

document.getElementById("sim-run-btn").addEventListener("click", async () => {
  const action = document.getElementById("sim-action").value;
  const target = document.getElementById("sim-target-creator").value;
  const replacement = document.getElementById("sim-replacement-creator").value;

  let roster;
  if (state.usingPythonBackend) {
    const res = await apiPost("/api/what-if", { action, target_creator: target, replacement_creator: replacement });
    roster = res.roster || [];
  } else {
    roster = state.creatorSummary.filter((c) => c.creator_id !== target);
    if (action === "replace") {
      const repObj = state.creatorSummary.find((c) => c.creator_id === replacement);
      if (repObj && replacement !== target) roster.push(repObj);
    }
  }
  state.simResult = { action, roster };
  renderSimulator();
  renderReports();
});

document.getElementById("sim-reset-btn").addEventListener("click", () => {
  resetSimulator();
  renderSimulator();
  renderReports();
});

document.getElementById("rerun-agents-btn").addEventListener("click", renderAgents);

document.getElementById("export-cards").addEventListener("click", (e) => {
  const btn = e.target.closest(".single-export-btn");
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const { files } = getExportFiles();
  const f = files[idx];
  if (f && f.content) {
    triggerDownload(f.name, new Blob([f.content], { type: "text/plain;charset=utf-8" }));
  }
});

document.getElementById("download-zip-btn").addEventListener("click", () => {
  if (state.usingPythonBackend) {
    window.location.href = "/api/export/zip";
    return;
  }
  const { files } = getExportFiles();
  const nonEmpty = files.filter((f) => f.content);
  const blob = buildZipBlob(nonEmpty);
  triggerDownload("CreatorPulse_AI_Reports.zip", blob);
});

// Splash screen dismissal
const splashEl = document.getElementById("splash-screen");
const splashSkipBtn = document.getElementById("splash-skip-btn");
function hideSplash() {
  if (splashEl) splashEl.classList.add("is-hidden");
}
if (splashSkipBtn) splashSkipBtn.addEventListener("click", hideSplash);
setTimeout(hideSplash, 1900);

// Boot via Python ML Backend (with JS fallback)
(async () => {
  try {
    const res = await fetch("/api/state");
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.includes("application/json")) throw new Error("Backend unavailable");
    const payload = await res.json();
    applyPythonPayload(payload, false);
  } catch {
    runFullPipeline(generateSampleCSV(), "sample_creatorpulse.csv", false);
  }
})();
