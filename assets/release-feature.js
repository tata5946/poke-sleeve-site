window.renderReleaseFeature = (() => {
  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  async function loadFeatureData() {
    if (window.common && typeof window.common.loadData === "function") return await window.common.loadData();
    const res = await fetch("./data.json", { cache: "reload" });
    return await res.json();
  }

  function buildSleeveMap(sleeves) {
    const map = new Map();
    for (const sleeve of Array.isArray(sleeves) ? sleeves : []) {
      const id = String(sleeve?.id || "").trim();
      if (id) map.set(id, sleeve);
    }
    return map;
  }

  function getDetailHref(id) {
    if (window.common && typeof window.common.buildSleeveDetailHref === "function") {
      return window.common.buildSleeveDetailHref(id);
    }
    return `./sleeve/${encodeURIComponent(id)}/`;
  }

  function getLatestPrice(sleeve) {
    const rowSets = [
      Array.isArray(sleeve?.weeklyPrices) ? sleeve.weeklyPrices : [],
      Array.isArray(sleeve?.monthlyPrices) ? sleeve.monthlyPrices : [],
      Array.isArray(sleeve?.yearlyPrices) ? sleeve.yearlyPrices : []
    ];
    for (const rows of rowSets) {
      for (let i = rows.length - 1; i >= 0; i--) {
        const price = Number(rows[i]?.price);
        if (Number.isFinite(price) && price > 0) return price;
      }
    }
    if (sleeve?.pricesByYear && typeof sleeve.pricesByYear === "object") {
      const years = Object.keys(sleeve.pricesByYear).sort();
      for (let i = years.length - 1; i >= 0; i--) {
        const price = Number(sleeve.pricesByYear[years[i]]);
        if (Number.isFinite(price) && price > 0) return price;
      }
    }
    return null;
  }

  function getMiniChartPoints(sleeve) {
    const rows = Array.isArray(sleeve?.weeklyPrices) ? sleeve.weeklyPrices : [];
    return rows
      .map((row) => {
        const week = String(row?.week || "").trim();
        const price = Number(row?.price);
        if (!week || !Number.isFinite(price) || price <= 0) return null;
        return { week, price };
      })
      .filter(Boolean)
      .slice(-14);
  }

  function formatMiniYen(value) {
    if (!Number.isFinite(value)) return "";
    if (Math.abs(value) >= 10000) return `\u00a5${(value / 10000).toFixed(1)}\u4e07`;
    return `\u00a5${Math.round(value).toLocaleString()}`;
  }

  function buildMiniPriceChart(sleeve) {
    const points = getMiniChartPoints(sleeve);
    if (points.length < 2) {
      return `<div class="abyss-mini-chart abyss-mini-chart-empty">\u4fa1\u683c\u63a8\u79fb\u3092\u89b3\u6e2c\u4e2d</div>`;
    }
    const W = 260;
    const H = 86;
    const padX = 12;
    const padT = 10;
    const padB = 12;
    const prices = points.map((point) => point.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = Math.max(1, max - min);
    const x = (index) => padX + (points.length === 1 ? 0 : (index / (points.length - 1)) * (W - padX * 2));
    const y = (price) => padT + ((max - price) / range) * (H - padT - padB);
    const line = points.map((point, index) => `${x(index).toFixed(1)},${y(point.price).toFixed(1)}`).join(" ");
    const area = `${line} ${x(points.length - 1).toFixed(1)},${H - padB} ${padX},${H - padB}`;
    const latest = points[points.length - 1];
    const latestX = x(points.length - 1);
    const latestY = y(latest.price);
    const midY = padT + (H - padT - padB) / 2;
    return `
      <div class="abyss-mini-chart" aria-label="\u4fa1\u683c\u63a8\u79fb\u30b0\u30e9\u30d5">
        <span class="abyss-mini-chart-label abyss-mini-chart-label--max">${escapeHtml(formatMiniYen(max))}</span>
        <span class="abyss-mini-chart-label abyss-mini-chart-label--min">${escapeHtml(formatMiniYen(min))}</span>
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="abyssMiniGrad-${escapeHtml(String(sleeve?.id || ""))}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0f766e" stop-opacity="0.20"></stop>
              <stop offset="100%" stop-color="#0f766e" stop-opacity="0.02"></stop>
            </linearGradient>
          </defs>
          <line x1="${padX}" y1="${padT}" x2="${W - padX}" y2="${padT}" stroke="rgba(100,116,139,0.16)" stroke-width="1"></line>
          <line x1="${padX}" y1="${midY.toFixed(1)}" x2="${W - padX}" y2="${midY.toFixed(1)}" stroke="rgba(100,116,139,0.12)" stroke-width="1"></line>
          <line x1="${padX}" y1="${H - padB}" x2="${W - padX}" y2="${H - padB}" stroke="rgba(100,116,139,0.16)" stroke-width="1"></line>
          <polygon points="${escapeHtml(area)}" fill="url(#abyssMiniGrad-${escapeHtml(String(sleeve?.id || ""))})"></polygon>
          <polyline points="${escapeHtml(line)}" fill="none" stroke="#0f766e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>
          <circle cx="${latestX.toFixed(1)}" cy="${latestY.toFixed(1)}" r="4" fill="#ffffff" stroke="#0f766e" stroke-width="2"></circle>
        </svg>
      </div>
    `;
  }

  function formatReleaseDate(value) {
    const text = String(value || "").trim();
    if (!text) return "\u767a\u58f2\u65e5\u672a\u767b\u9332";
    const d = new Date(text);
    if (Number.isNaN(d.getTime())) return text;
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}\u767a\u58f2`;
  }

  function getCategoryLabels(sleeve) {
    const values = [];
    const push = (value) => {
      const text = String(value || "").trim();
      if (text && !values.includes(text)) values.push(text);
    };
    push(String(sleeve?.type || "").match(/プレミアム・(?:グロス|マット)/)?.[0]);
    if (window.common && typeof window.common.getSleeveCategoryValues === "function") {
      window.common.getSleeveCategoryValues(sleeve, [
        "category1", "category2", "category3",
        "category4", "category5", "category6",
        "category7", "category8", "category9"
      ]).forEach(push);
    } else {
      ["category1", "category2", "category3", "category4", "category5", "category6", "category7", "category8", "category9"].forEach((key) => push(sleeve?.[key]));
    }
    if (Array.isArray(sleeve?.categoryTags)) sleeve.categoryTags.forEach(push);
    if (Array.isArray(sleeve?.categories)) sleeve.categories.forEach(push);
    return values.slice(0, 4);
  }

  function renderItems(targetId, items, sleeveMap) {
    const root = document.getElementById(targetId);
    if (!root) return;
    root.innerHTML = items.map(([id, fallbackName]) => {
      const sleeve = sleeveMap.get(id) || {};
      const name = String(sleeve.name || fallbackName || id);
      const price = getLatestPrice(sleeve);
      const imageUrl = String(sleeve.imageUrl || "").trim();
      const tags = getCategoryLabels(sleeve);
      return `
        <a class="abyss-card" href="${escapeHtml(getDetailHref(id))}">
          <div class="abyss-thumb">${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null; this.style.display='none';">` : ""}</div>
          <p class="abyss-name">${escapeHtml(name)}</p>
          <div class="abyss-tags">${tags.map((tag) => `<span class="abyss-tag">${escapeHtml(tag)}</span>`).join("")}</div>
          <p class="abyss-meta">${escapeHtml(formatReleaseDate(sleeve.releaseDate))}</p>
          <p class="abyss-meta abyss-price">${price != null ? `現在価格 \u00a5${Math.round(price).toLocaleString()}` : "\u76f8\u5834\u89b3\u6e2c\u4e2d"}</p>
          ${buildMiniPriceChart(sleeve)}
        </a>
      `;
    }).join("");
  }

  return async (newItems, restockItems) => {
    const data = await loadFeatureData();
    const sleeveMap = buildSleeveMap(data?.sleeves);
    if (newItems.every(([id]) => sleeveMap.has(id))) {
      renderItems("newSleeveGrid", newItems, sleeveMap);
    }
    if (restockItems.every(([id]) => sleeveMap.has(id))) {
      renderItems("restockSleeveGrid", restockItems, sleeveMap);
    }
  };
})();
