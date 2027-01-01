// ========================================================
// ANALISI FINANZIARIA MODULE (DASHBOARD MAPPE · GRUPPO SOMBRA)
// Replicates the 5-section financial analysis from the PDF report
// across all structures with real data from Uploads/.
// Rule: Diaria == R$ 0,00 => CORTESIA (excluded from commercial ADR/LOS).
// ========================================================

const finState = {
  loaded: false,
  loading: false,
  meta: null,
  rows: [],
  cortesie: [],
  hotelFilter: '', // '' = tutte le strutture
  yearFilter: '2026', // '2026' | '2025' | 'ALL'
  periodFilter: 'ALL', // 'ALL' | 'YTD11' | '1'..'12'
  activeView: 'view-fin-sintesi',
  expandedMacros: { OTA: true, DIRECT: true, AGENZIE: true },
  charts: {
    monthlyRevAdr: null,
    byHotel: null,
    macroMonthly: null,
    topOperators: null,
    categories: null,
    macroRegions: null,
    cortesieMonthly: null,
    cortesieClass: null
  },
  lastExports: {
    monthly: [],
    channels: [],
    units: [],
    states: [],
    nations: [],
    cortesie: []
  }
};

const FIN_MONTH_NAMES = [
  '', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];
const FIN_MONTH_SHORT = [
  '', 'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
  'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
];

function finFmtInt(val) {
  if (val === null || val === undefined || isNaN(val)) return '-';
  const rounded = Math.round(Number(val));
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function finFmtDec(val, decimals = 2) {
  if (val === null || val === undefined || isNaN(val)) return '-';
  const fixed = Number(val).toFixed(decimals);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return parts.join(',');
}

function formatBRL(val, decimals = 0) {
  if (val === null || val === undefined || isNaN(val)) return 'N/D';
  if (decimals > 0) return `R$ ${finFmtDec(val, decimals)}`;
  return `R$ ${finFmtInt(val)}`;
}

function formatYoY(curr, prev) {
  if (curr === null || curr === undefined || prev === null || prev === undefined || prev <= 0 || isNaN(curr) || isNaN(prev)) {
    return '<span class="yoy-badge yoy-neutral">—</span>';
  }
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct > 0 ? '+' : '';
  const cls = pct > 0.05 ? 'yoy-pos' : (pct < -0.05 ? 'yoy-neg' : 'yoy-neutral');
  return `<span class="yoy-badge ${cls}">${sign}${pct.toFixed(1)}%</span>`;
}

function finYoYText(curr, prev) {
  if (curr === null || curr === undefined || prev === null || prev === undefined || prev <= 0 || isNaN(curr) || isNaN(prev)) {
    return '';
  }
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function finFmtDateIT(isoDate) {
  if (!isoDate || isoDate.length < 10) return isoDate || '-';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function finDestroyChart(key) {
  if (finState.charts[key]) {
    try { finState.charts[key].destroy(); } catch (e) {}
    finState.charts[key] = null;
  }
}

function finHasFinancialsForHotel(hotel) {
  const map = (finState.meta && finState.meta.has_financials_by_hotel) || {};
  if (!hotel) return Object.values(map).some(Boolean);
  return Boolean(map[hotel]);
}

function finIsFullPeriodAvailable(yearStr) {
  return yearStr !== 'ALL';
}

function getFinPrevYear() {
  if (finState.yearFilter === 'ALL') return null;
  const y = parseInt(finState.yearFilter, 10);
  if (isNaN(y)) return null;
  const prev = y - 1;
  const years = (finState.meta && finState.meta.years) || [];
  return years.includes(prev) ? prev : null;
}

function finMatchesPeriod(monthVal) {
  const p = finState.periodFilter;
  if (p === 'ALL') return true;
  if (p === 'YTD11') return monthVal >= 1 && monthVal <= 11;
  return monthVal === parseInt(p, 10);
}

function ft(key, vars) {
  return typeof window.t === 'function' ? window.t(key, vars) : key;
}
function fmn(m, short) {
  if (typeof window.getMonthName === 'function') return window.getMonthName(m, short);
  const idx = parseInt(m, 10);
  return (short ? FIN_MONTH_SHORT[idx] : FIN_MONTH_NAMES[idx]) || '';
}
function ftc(name) {
  return typeof window.translateCountry === 'function' ? window.translateCountry(name) : (name || 'Non indicato');
}
function ftCls(cls) {
  return typeof window.translateCortesiaClass === 'function' ? window.translateCortesiaClass(cls) : cls;
}

function getFinPeriodLabel() {
  const p = finState.periodFilter;
  if (p === 'ALL') return ft('period_gen_dic');
  if (p === 'YTD11') return ft('period_ytd_short');
  const mn = fmn(p, false);
  return mn || ft('month_label', { m: p });
}

function getFinFilteredRows(yearOverride) {
  const targetYear = (yearOverride !== undefined) ? yearOverride : finState.yearFilter;
  const targetHotel = finState.hotelFilter;

  return finState.rows.filter(r => {
    if (targetHotel && r.h !== targetHotel) return false;
    if (targetYear !== null && targetYear !== 'ALL' && r.y !== parseInt(targetYear, 10)) return false;
    if (!finMatchesPeriod(r.m)) return false;
    return true;
  });
}

function getFinFilteredCortesie(yearOverride) {
  const targetYear = (yearOverride !== undefined) ? yearOverride : finState.yearFilter;
  const targetHotel = finState.hotelFilter;

  return finState.cortesie.filter(c => {
    if (targetHotel && c.h !== targetHotel) return false;
    if (targetYear !== null && targetYear !== 'ALL' && c.y !== parseInt(targetYear, 10)) return false;
    if (!finMatchesPeriod(c.m)) return false;
    return true;
  });
}

function finAggregateBucket(rows) {
  let rev = 0;
  let hasRev = false;
  let consumo = 0;
  let paidNights = 0;
  let paidBookings = 0;
  let paidPax = 0;
  let cortNights = 0;
  let cortBookings = 0;
  let totalNights = 0;
  let totalBookings = 0;
  let totalPax = 0;
  let nonFinNights = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    totalNights += r.nt;
    totalBookings += r.pr;
    totalPax += r.px;
    consumo += r.cs || 0;

    if (r.rv === null || r.rv === undefined) {
      nonFinNights += r.nt;
      continue;
    }
    hasRev = true;
    if (r.ct === 1) {
      cortNights += r.nt;
      cortBookings += r.pr;
    } else {
      rev += r.rv;
      paidNights += r.nt;
      paidBookings += r.pr;
      paidPax += r.px;
    }
  }

  return {
    rev: hasRev ? rev : null,
    hasRev,
    consumo,
    paidNights,
    paidBookings,
    paidPax,
    cortNights,
    cortBookings,
    totalNights,
    totalBookings,
    totalPax,
    nonFinNights,
    adr: (hasRev && paidNights > 0) ? (rev / paidNights) : null,
    los: (paidBookings > 0) ? (paidNights / paidBookings) : (totalBookings > 0 ? totalNights / totalBookings : null),
    paxPerRoom: (paidBookings > 0) ? (paidPax / paidBookings) : (totalBookings > 0 ? totalPax / totalBookings : null)
  };
}

// Hydrate compact positional arrays from data/analisi_finanziaria.json
function hydrateFinancePayload(payload) {
  const fields = payload.fields || [];
  const rows = (payload.rows || []).map(arr => {
    const obj = {};
    for (let i = 0; i < fields.length; i++) {
      obj[fields[i]] = arr[i];
    }
    return obj;
  });
  finState.meta = payload.meta || {};
  finState.rows = rows;
  finState.cortesie = payload.cortesie || [];
  finState.loaded = true;

  // Ensure default year exists in data
  const years = finState.meta.years || [];
  if (years.length > 0 && finState.yearFilter !== 'ALL' && !years.includes(parseInt(finState.yearFilter, 10))) {
    finState.yearFilter = String(years[years.length - 1]);
  }
}

async function loadFinanceData(forceReload = false) {
  if (finState.loading) return;
  if (finState.loaded && !forceReload) return;
  finState.loading = true;

  try {
    let payload = null;
    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    if (isLocalhost) {
      try {
        const url = forceReload ? '/api/finance?reload=1' : '/api/finance';
        const resp = await fetch(url, { cache: 'no-cache' });
        if (resp.ok) {
          const json = await resp.json();
          if (json && json.success) payload = json;
        }
      } catch (e) {
        console.warn('API /api/finance non raggiungibile, fallback statico JSON...', e);
      }
    }

    if (!payload) {
      const candidates = [
        'data/analisi_finanziaria.json',
        './data/analisi_finanziaria.json',
        '/DASHBOARD_MAPPE/data/analisi_finanziaria.json'
      ];
      for (const p of candidates) {
        try {
          const resp = await fetch(p, { cache: 'no-cache' });
          if (resp.ok) {
            const json = await resp.json();
            if (json && json.success) {
              payload = json;
              break;
            }
          }
        } catch (err) {}
      }
    }

    if (payload && payload.success) {
      hydrateFinancePayload(payload);
      renderFinFilterBars();
      bindFinStaticListeners();
      renderActiveFinanceView();
    } else {
      console.error('Impossibile caricare data/analisi_finanziaria.json');
    }
  } finally {
    finState.loading = false;
  }
}

window.renderFinGlobalDock = function() {
  // Always clear legacy per-view filter hosts so they occupy zero space
  ['finFilterBarSintesi', 'finFilterBarCanaliCat', 'finFilterBarGeo', 'finFilterBarCortesie'].forEach(id => {
    const host = document.getElementById(id);
    if (host) host.innerHTML = '';
  });

  // Only populate the shared global dock when a finance view is currently active
  if (typeof state !== 'undefined' && state.activeView && !String(state.activeView).startsWith('view-fin-')) {
    return;
  }

  const structLabel = document.getElementById('dockStructureLabelText');
  if (structLabel) structLabel.textContent = ft('structure_label');
  const periodLabel = document.getElementById('dockPeriodLabelText');
  if (periodLabel) periodLabel.textContent = ft('period_label');

  // Hide geo filter chip on financial views
  const geoChip = document.getElementById('clientiGeoFilterChip');
  if (geoChip) geoChip.style.display = 'none';

  const hotels = (finState.meta && finState.meta.hotels) || [];
  const hasFinMap = (finState.meta && finState.meta.has_financials_by_hotel) || {};
  const years = ((finState.meta && finState.meta.years) || []).slice().sort((a, b) => a - b);

  // Band 1: Structure pills with green/grey monetary indicator dot
  const structWrap = document.getElementById('globalStructurePills');
  if (structWrap) {
    const pillsHtml = [
      `<button type="button" class="structure-pill ${!finState.hotelFilter ? 'active' : ''}" data-value="">${ft('all_with_rev')}</button>`,
      ...hotels.map(h => {
        const hasR = Boolean(hasFinMap[h]);
        const dotTitle = hasR ? ft('fin.dot_yes') : ft('fin.dot_no');
        const active = finState.hotelFilter === h ? 'active' : '';
        return `<button type="button" class="structure-pill ${active}" data-value="${h}" title="${dotTitle}">${h}<span class="fin-has-rev-dot ${hasR ? '' : 'no-rev'}"></span></button>`;
      })
    ].join('');
    structWrap.innerHTML = pillsHtml;
  }

  // Band 2: Year pills (chronological left-to-right)
  const yearWrap = document.getElementById('globalYearPills');
  if (yearWrap) {
    const yearHtml = [
      `<button type="button" class="period-pill ${finState.yearFilter === 'ALL' ? 'active' : ''}" data-year="ALL">${ft('all_years')}</button>`,
      ...years.map(y => {
        const active = String(finState.yearFilter) === String(y) ? 'active' : '';
        return `<button type="button" class="period-pill ${active}" data-year="${y}">${y}</button>`;
      })
    ].join('');
    yearWrap.innerHTML = yearHtml;
  }

  // Band 2: Period & Month pills
  const monthWrap = document.getElementById('globalMonthPills');
  if (monthWrap) {
    const periodHtml = [
      `<button type="button" class="period-pill ${finState.periodFilter === 'ALL' ? 'active' : ''}" data-period="ALL" title="${ft('period_full_year')}">${ft('period_gen_dic')}</button>`,
      `<button type="button" class="period-pill period-pill-ytd ${finState.periodFilter === 'YTD11' ? 'active' : ''}" data-period="YTD11" title="${ft('period_ytd11')}">${ft('period_ytd_short')}</button>`,
      ...Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const active = String(finState.periodFilter) === String(m) ? 'active' : '';
        return `<button type="button" class="period-pill ${active}" data-period="${m}" title="${fmn(m, false)}">${fmn(m, true)}</button>`;
      })
    ].join('');
    monthWrap.innerHTML = periodHtml;
  }
};

window.onFinDockHotelClick = function(val) {
  finState.hotelFilter = val || '';
  if (typeof state !== 'undefined') {
    state.hotelFilter = val || '';
  }
  window.renderFinGlobalDock();
  renderActiveFinanceView();
};

window.onFinDockYearClick = function(val) {
  finState.yearFilter = val || 'ALL';
  if (typeof state !== 'undefined') {
    state.yearFilter = (finState.yearFilter === 'ALL') ? '' : String(finState.yearFilter);
  }
  window.renderFinGlobalDock();
  renderActiveFinanceView();
};

window.onFinDockPeriodClick = function(val) {
  finState.periodFilter = val || 'ALL';
  if (typeof state !== 'undefined') {
    state.monthFilter = (finState.periodFilter === 'ALL' || finState.periodFilter === 'YTD11') ? '' : String(finState.periodFilter);
  }
  window.renderFinGlobalDock();
  renderActiveFinanceView();
};

window.syncFinStateFromOperative = function(kind, val) {
  if (kind === 'hotel') {
    finState.hotelFilter = val || '';
  } else if (kind === 'year') {
    finState.yearFilter = val ? String(val) : 'ALL';
  } else if (kind === 'month') {
    finState.periodFilter = val ? String(val) : 'ALL';
  }
};

function renderFinFilterBars() {
  window.renderFinGlobalDock();
}

function updateFinNoDataBanner(bannerId) {
  const el = document.getElementById(bannerId);
  if (!el) return;
  const h = finState.hotelFilter;
  const hasFinMap = (finState.meta && finState.meta.has_financials_by_hotel) || {};
  const missingHotels = Object.entries(hasFinMap).filter(([, ok]) => !ok).map(([name]) => name);

  if (h && !hasFinMap[h]) {
    el.style.display = 'flex';
    el.innerHTML = `<i class="ph ph-info" style="font-size:1.25rem; flex-shrink:0;"></i><div>${ft('fin.banner_single_no_rev', { hotel: h })}</div>`;
  } else if (!h && missingHotels.length > 0) {
    el.style.display = 'flex';
    el.innerHTML = `<i class="ph ph-info" style="font-size:1.25rem; flex-shrink:0;"></i><div>${ft('fin.banner_group_partial', { missing: missingHotels.join(' / ') })}</div>`;
  } else {
    el.style.display = 'none';
  }
}

function updateFinTableYearBadges() {
  const prevYear = getFinPrevYear();
  let currLabel = '';
  if (finState.yearFilter !== 'ALL') {
    currLabel = String(finState.yearFilter);
  } else {
    const yrs = ((finState.meta && finState.meta.years) || []).slice().sort((a, b) => a - b);
    currLabel = yrs.length > 1 ? `${yrs[0]}–${yrs[yrs.length - 1]}` : (yrs[0] ? String(yrs[0]) : '');
  }
  const prevLabel = prevYear ? String(prevYear) : '';

  document.querySelectorAll('[data-fin-year-role="curr"]').forEach(el => {
    el.textContent = currLabel;
  });
  document.querySelectorAll('[data-fin-year-role="prev"]').forEach(el => {
    el.textContent = prevLabel;
  });
}

function renderActiveFinanceView() {
  if (!finState.loaded) return;
  updateFinTableYearBadges();
  const v = finState.activeView;
  if (v === 'view-fin-sintesi') renderFinSintesiView();
  else if (v === 'view-fin-canali-cat') renderFinCanaliCatView();
  else if (v === 'view-fin-geografia') renderFinGeografiaView();
  else if (v === 'view-fin-cortesie') renderFinCortesieView();
}

window.onSwitchFinanceView = function(viewId) {
  finState.activeView = viewId;
  if (!finState.loaded) {
    loadFinanceData(false);
  } else {
    window.renderFinGlobalDock();
    renderActiveFinanceView();
  }
};

window.reloadFinanceData = function() {
  loadFinanceData(true);
};

// ========================================================
// VIEW 1: SINTESI RICAVI & TREND MENSILE
// ========================================================
function renderFinSintesiView() {
  updateFinNoDataBanner('finNoDataBannerSintesi');

  const currRows = getFinFilteredRows();
  const prevYear = getFinPrevYear();
  const prevRows = prevYear ? getFinFilteredRows(prevYear) : [];
  const currAgg = finAggregateBucket(currRows);
  const prevAgg = prevYear ? finAggregateBucket(prevRows) : null;
  const hasR = finHasFinancialsForHotel(finState.hotelFilter);
  const hasYoY = Boolean(prevYear && prevAgg && prevAgg.hasRev && hasR);

  // KPI 1: Ricavi Camere
  const elRev = document.getElementById('finKpiRevenue');
  const elRevSub = document.getElementById('finKpiRevenueSub');
  if (elRev) elRev.textContent = hasR ? formatBRL(currAgg.rev) : 'N/D';
  if (elRevSub) {
    if (!hasR) elRevSub.textContent = ft('fin.no_rev_excel');
    else if (hasYoY) elRevSub.innerHTML = `${formatYoY(currAgg.rev, prevAgg.rev)} vs ${prevYear} (${formatBRL(prevAgg.rev)})`;
    else elRevSub.textContent = `${getFinPeriodLabel()} · ${finState.yearFilter === 'ALL' ? '2025–2026' : finState.yearFilter}`;
  }

  // KPI 2: Notti Paganti (o Notti Totali se non ci sono dati R$)
  const elNt = document.getElementById('finKpiPaidNights');
  const elNtSub = document.getElementById('finKpiPaidNightsSub');
  if (elNt) elNt.textContent = hasR ? finFmtInt(currAgg.paidNights) : finFmtInt(currAgg.totalNights);
  if (elNtSub) {
    if (!hasR) elNtSub.textContent = ft('fin.total_nights_sub', { n: finFmtInt(currAgg.totalBookings) });
    else if (hasYoY) elNtSub.innerHTML = `${formatYoY(currAgg.paidNights, prevAgg.paidNights)} vs ${prevYear} · ${finFmtInt(currAgg.paidBookings)} prenot.`;
    else elNtSub.textContent = ft('fin.paid_bookings_sub', { n: finFmtInt(currAgg.paidBookings) });
  }

  // KPI 3: ADR
  const elAdr = document.getElementById('finKpiAdr');
  const elAdrSub = document.getElementById('finKpiAdrSub');
  if (elAdr) elAdr.textContent = (hasR && currAgg.adr !== null) ? formatBRL(currAgg.adr, 0) : 'N/D';
  if (elAdrSub) {
    if (!hasR) elAdrSub.textContent = ft('fin.req_rev');
    else if (hasYoY) elAdrSub.innerHTML = `${formatYoY(currAgg.adr, prevAgg.adr)} vs ${prevYear} (${formatBRL(prevAgg.adr, 0)})`;
    else elAdrSub.textContent = ft('fin.excl_cortesia');
  }

  // KPI 4: LOS & Pax/Camera
  const elLos = document.getElementById('finKpiLos');
  const elLosSub = document.getElementById('finKpiLosSub');
  if (elLos) elLos.textContent = currAgg.los !== null ? `${finFmtDec(currAgg.los, 2)} ${ft('fin.nights_unit')}` : '-';
  if (elLosSub) elLosSub.textContent = currAgg.paxPerRoom !== null ? ft('fin.pax_per_room', { n: finFmtDec(currAgg.paxPerRoom, 2) }) : '-';

  // KPI 5: Consumo / Extra (se > 0, altrimenti Ospiti Paganti)
  const elConsLbl = document.getElementById('finKpiConsumoLabel');
  const elCons = document.getElementById('finKpiConsumo');
  const elConsSub = document.getElementById('finKpiConsumoSub');
  if (currAgg.consumo > 0) {
    if (elConsLbl) elConsLbl.textContent = ft('fin.consumo_label');
    if (elCons) elCons.textContent = formatBRL(currAgg.consumo);
    if (elConsSub) elConsSub.textContent = hasYoY && prevAgg.consumo > 0 ? `vs ${formatBRL(prevAgg.consumo)} (${finYoYText(currAgg.consumo, prevAgg.consumo)})` : ft('fin.consumo_sub');
  } else {
    if (elConsLbl) elConsLbl.textContent = ft('fin.pax_label');
    if (elCons) elCons.textContent = finFmtInt(hasR ? currAgg.paidPax : currAgg.totalPax);
    if (elConsSub) elConsSub.textContent = hasR ? ft('fin.pax_total_sub', { n: finFmtInt(currAgg.totalPax) }) : ft('fin.pax_period_sub');
  }

  // KPI 6: Cortesie R$ 0,00
  const elCort = document.getElementById('finKpiCortesia');
  const elCortSub = document.getElementById('finKpiCortesiaSub');
  if (elCort) elCort.textContent = hasR ? `${finFmtInt(currAgg.cortBookings)} ${ft('fin.stays_unit')}` : 'N/D';
  if (elCortSub) {
    if (!hasR) elCortSub.textContent = ft('fin.req_diaria');
    else {
      const cShare = currAgg.totalNights > 0 ? ((currAgg.cortNights / currAgg.totalNights) * 100).toFixed(1) : '0.0';
      elCortSub.textContent = ft('fin.cort_nights_share', { n: finFmtInt(currAgg.cortNights), pct: cShare });
    }
  }

  // Monthly aggregation
  const monthsToShow = finState.periodFilter === 'ALL' ? [1,2,3,4,5,6,7,8,9,10,11,12]
    : (finState.periodFilter === 'YTD11' ? [1,2,3,4,5,6,7,8,9,10,11] : [parseInt(finState.periodFilter, 10)]);

  const currByM = {};
  const prevByM = {};
  monthsToShow.forEach(m => {
    currByM[m] = [];
    prevByM[m] = [];
  });
  currRows.forEach(r => { if (currByM[r.m]) currByM[r.m].push(r); });
  prevRows.forEach(r => { if (prevByM[r.m]) prevByM[r.m].push(r); });

  const monthlyStats = monthsToShow.map(m => ({
    m,
    name: fmn(m, false),
    short: fmn(m, true),
    curr: finAggregateBucket(currByM[m]),
    prev: prevYear ? finAggregateBucket(prevByM[m]) : null
  }));

  // Chart badge
  const mBadge = document.getElementById('finMonthlyChartBadge');
  if (mBadge) {
    mBadge.textContent = hasYoY ? `${finState.yearFilter} vs ${prevYear}` : (finState.yearFilter === 'ALL' ? '2025 + 2026' : `Anno ${finState.yearFilter}`);
  }

  // Monthly Table
  const tbody = document.getElementById('finMonthlyTableBody');
  const tfoot = document.getElementById('finMonthlyTableFoot');
  finState.lastExports.monthly = [];

  if (tbody) {
    tbody.innerHTML = monthlyStats.map(ms => {
      const c = ms.curr;
      const p = ms.prev;
      const hasRowData = c.totalNights > 0 || (p && p.totalNights > 0);
      if (!hasRowData) return '';

      finState.lastExports.monthly.push({
        Mese: ms.name,
        'Ricavi Camere (R$)': hasR ? Math.round(c.rev || 0) : 'N/D',
        'Anno Prec. (R$)': (hasYoY && p && p.hasRev) ? Math.round(p.rev || 0) : '',
        'Delta % YoY': (hasYoY && p && p.hasRev) ? finYoYText(c.rev, p.rev) : '',
        'Notti Paganti': hasR ? c.paidNights : c.totalNights,
        Prenotazioni: hasR ? c.paidBookings : c.totalBookings,
        'Ospiti (Pax)': hasR ? c.paidPax : c.totalPax,
        'ADR Paganti (R$)': (hasR && c.adr !== null) ? Math.round(c.adr) : 'N/D',
        LOS: c.los !== null ? Number(c.los.toFixed(2)) : '',
        'Notti Cortesia (R$ 0)': hasR ? c.cortNights : 'N/D'
      });

      return `
        <tr>
          <td><strong>${ms.name}</strong></td>
          <td class="num"><strong>${hasR ? formatBRL(c.rev) : 'N/D'}</strong></td>
          <td class="num fin-sub-text">${(hasYoY && p && p.hasRev) ? formatBRL(p.rev) : '—'}</td>
          <td class="num">${(hasYoY && p && p.hasRev) ? formatYoY(c.rev, p.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
          <td class="num">${finFmtInt(hasR ? c.paidNights : c.totalNights)}</td>
          <td class="num">${finFmtInt(hasR ? c.paidBookings : c.totalBookings)}</td>
          <td class="num">${finFmtInt(hasR ? c.paidPax : c.totalPax)}</td>
          <td class="num">${(hasR && c.adr !== null) ? formatBRL(c.adr, 0) : 'N/D'}</td>
          <td class="num">${c.los !== null ? finFmtDec(c.los, 2) : '—'}</td>
          <td class="num">${hasR ? (c.cortNights > 0 ? `<span class="fin-cls-badge staff">${finFmtInt(c.cortNights)}</span>` : '0') : 'N/D'}</td>
        </tr>
      `;
    }).join('');
  }

  if (tfoot) {
    tfoot.innerHTML = `
      <tr>
        <td>TOTALE (${getFinPeriodLabel()})</td>
        <td class="num">${hasR ? formatBRL(currAgg.rev) : 'N/D'}</td>
        <td class="num">${hasYoY ? formatBRL(prevAgg.rev) : '—'}</td>
        <td class="num">${hasYoY ? formatYoY(currAgg.rev, prevAgg.rev) : '—'}</td>
        <td class="num">${finFmtInt(hasR ? currAgg.paidNights : currAgg.totalNights)}</td>
        <td class="num">${finFmtInt(hasR ? currAgg.paidBookings : currAgg.totalBookings)}</td>
        <td class="num">${finFmtInt(hasR ? currAgg.paidPax : currAgg.totalPax)}</td>
        <td class="num">${(hasR && currAgg.adr !== null) ? formatBRL(currAgg.adr, 0) : 'N/D'}</td>
        <td class="num">${currAgg.los !== null ? finFmtDec(currAgg.los, 2) : '—'}</td>
        <td class="num">${hasR ? finFmtInt(currAgg.cortNights) : 'N/D'}</td>
      </tr>
    `;
  }

  // Charts
  if (typeof Chart === 'undefined') return;

  const ctxMonthly = document.getElementById('chartFinMonthlyRevAdr');
  if (ctxMonthly) {
    finDestroyChart('monthlyRevAdr');
    const labels = monthlyStats.map(ms => ms.short);
    const datasets = [];
    if (hasR) {
      datasets.push({
        type: 'bar',
        label: `Ricavi ${finState.yearFilter === 'ALL' ? 'Tot.' : finState.yearFilter} (R$)`,
        data: monthlyStats.map(ms => ms.curr.rev || 0),
        backgroundColor: '#2563eb',
        borderRadius: 5,
        yAxisID: 'y'
      });
      if (hasYoY) {
        datasets.push({
          type: 'bar',
          label: `Ricavi ${prevYear} (R$)`,
          data: monthlyStats.map(ms => (ms.prev && ms.prev.rev) || 0),
          backgroundColor: '#cbd5e1',
          borderRadius: 5,
          yAxisID: 'y'
        });
      }
      datasets.push({
        type: 'line',
        label: 'ADR Paganti (R$)',
        data: monthlyStats.map(ms => ms.curr.adr ? Math.round(ms.curr.adr) : null),
        borderColor: '#f59e0b',
        backgroundColor: '#f59e0b',
        tension: 0.3,
        pointRadius: 4,
        borderWidth: 2.5,
        yAxisID: 'y1'
      });
    } else {
      datasets.push({
        type: 'bar',
        label: 'Notti Totali',
        data: monthlyStats.map(ms => ms.curr.totalNights),
        backgroundColor: '#0284c7',
        borderRadius: 5,
        yAxisID: 'y'
      });
    }

    const scales = {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        position: 'left',
        grid: { color: '#f1f5f9' },
        ticks: { callback: v => hasR ? `R$ ${finFmtInt(v)}` : finFmtInt(v) }
      }
    };
    if (hasR) {
      scales.y1 = {
        beginAtZero: true,
        position: 'right',
        grid: { drawOnChartArea: false },
        ticks: { callback: v => `R$ ${finFmtInt(v)}` }
      };
    }

    finState.charts.monthlyRevAdr = new Chart(ctxMonthly, {
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 12, font: { family: 'Outfit', size: 11 } } },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.dataset.label}: ${hasR ? formatBRL(ctx.raw) : finFmtInt(ctx.raw)}`
            }
          }
        },
        scales
      }
    });
  }

  // Structure Revenue Comparison Chart (uses period/year without hotelFilter)
  const ctxHotel = document.getElementById('chartFinByHotel');
  if (ctxHotel) {
    finDestroyChart('byHotel');
    const savedH = finState.hotelFilter;
    finState.hotelFilter = '';
    const allHotelsRows = getFinFilteredRows();
    finState.hotelFilter = savedH;

    const byH = {};
    allHotelsRows.forEach(r => {
      if (r.rv === null || r.rv === undefined) return;
      if (!byH[r.h]) byH[r.h] = [];
      byH[r.h].push(r);
    });
    const entries = Object.entries(byH).map(([h, arr]) => ({ h, agg: finAggregateBucket(arr) })).sort((a, b) => (b.agg.rev || 0) - (a.agg.rev || 0));

    finState.charts.byHotel = new Chart(ctxHotel, {
      type: 'bar',
      data: {
        labels: entries.map(e => e.h),
        datasets: [{
          label: 'Ricavi Camere (R$)',
          data: entries.map(e => Math.round(e.agg.rev || 0)),
          backgroundColor: entries.map((e, i) => e.h === finState.hotelFilter ? '#083361' : ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6'][i % 4]),
          borderRadius: 8,
          maxBarThickness: 72
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => {
                const e = entries[ctx.dataIndex];
                return ` ${formatBRL(ctx.raw)} · ADR ${formatBRL(e.agg.adr, 0)} · ${finFmtInt(e.agg.paidNights)} notti`;
              }
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { callback: v => `R$ ${finFmtInt(v)}` }
          }
        }
      }
    });
  }
}

// ========================================================
// VIEW 2: CANALI, CATEGORIE & UNITA
// ========================================================
function renderFinCanaliCatView() {
  updateFinNoDataBanner('finNoDataBannerCanaliCat');

  const currRows = getFinFilteredRows();
  const prevYear = getFinPrevYear();
  const prevRows = prevYear ? getFinFilteredRows(prevYear) : [];
  const hasR = finHasFinancialsForHotel(finState.hotelFilter);
  const hasYoY = Boolean(prevYear && hasR);

  const currTotal = finAggregateBucket(currRows);
  const totalMetric = hasR ? (currTotal.rev || 0) : currTotal.totalNights;

  // Group by macro-channel and operator
  const macroOrder = ['OTA', 'DIRECT', 'AGENZIE'];
  const macroLabels = {
    OTA: ft('fin.macro_ota'),
    DIRECT: ft('fin.macro_direct'),
    AGENZIE: ft('fin.macro_agenzie')
  };
  const currByMacro = { OTA: [], DIRECT: [], AGENZIE: [] };
  const prevByMacro = { OTA: [], DIRECT: [], AGENZIE: [] };
  const currByOp = {};
  const prevByOp = {};

  currRows.forEach(r => {
    const mc = macroOrder.includes(r.mc) ? r.mc : 'AGENZIE';
    currByMacro[mc].push(r);
    const k = `${mc}|||${r.ch}`;
    if (!currByOp[k]) currByOp[k] = { mc, ch: r.ch, rows: [] };
    currByOp[k].rows.push(r);
  });
  prevRows.forEach(r => {
    const mc = macroOrder.includes(r.mc) ? r.mc : 'AGENZIE';
    prevByMacro[mc].push(r);
    const k = `${mc}|||${r.ch}`;
    if (!prevByOp[k]) prevByOp[k] = [];
    prevByOp[k].push(r);
  });

  // Update Macro-Channel KPI cards
  const kpiIds = {
    OTA: ['finMacroOtaRev', 'finMacroOtaSub'],
    DIRECT: ['finMacroDirectRev', 'finMacroDirectSub'],
    AGENZIE: ['finMacroAgenzieRev', 'finMacroAgenzieSub']
  };
  macroOrder.forEach(mc => {
    const agg = finAggregateBucket(currByMacro[mc]);
    const pAgg = prevYear ? finAggregateBucket(prevByMacro[mc]) : null;
    const [valId, subId] = kpiIds[mc];
    const elV = document.getElementById(valId);
    const elS = document.getElementById(subId);
    const val = hasR ? agg.rev : agg.totalNights;
    const mix = totalMetric > 0 ? (((val || 0) / totalMetric) * 100).toFixed(1) : '0.0';
    if (elV) elV.textContent = hasR ? formatBRL(agg.rev) : `${finFmtInt(agg.totalNights)} notti`;
    if (elS) {
      const yoyHtml = (hasYoY && pAgg && pAgg.hasRev) ? ` · ${formatYoY(agg.rev, pAgg.rev)}` : '';
      elS.innerHTML = `${mix}% mix · ADR ${hasR ? formatBRL(agg.adr, 0) : 'N/D'}${yoyHtml}`;
    }
  });

  // Channels Hierarchical Table
  const chBody = document.getElementById('finChannelsTableBody');
  finState.lastExports.channels = [];
  if (chBody) {
    let html = '';
    macroOrder.forEach(mc => {
      const mAgg = finAggregateBucket(currByMacro[mc]);
      const pAgg = prevYear ? finAggregateBucket(prevByMacro[mc]) : null;
      const mVal = hasR ? (mAgg.rev || 0) : mAgg.totalNights;
      const mMix = totalMetric > 0 ? ((mVal / totalMetric) * 100).toFixed(1) : '0.0';
      const isExp = finState.expandedMacros[mc] !== false;

      finState.lastExports.channels.push({
        Livello: 'MACRO',
        'Canale / Operatore': macroLabels[mc],
        'Ricavi (R$)': hasR ? Math.round(mAgg.rev || 0) : 'N/D',
        '% Mix': `${mMix}%`,
        'Anno Prec. (R$)': (hasYoY && pAgg && pAgg.hasRev) ? Math.round(pAgg.rev || 0) : '',
        'Delta % YoY': (hasYoY && pAgg && pAgg.hasRev) ? finYoYText(mAgg.rev, pAgg.rev) : '',
        'Notti Pag.': hasR ? mAgg.paidNights : mAgg.totalNights,
        Prenotazioni: hasR ? mAgg.paidBookings : mAgg.totalBookings,
        'ADR (R$)': (hasR && mAgg.adr !== null) ? Math.round(mAgg.adr) : 'N/D',
        LOS: mAgg.los !== null ? Number(mAgg.los.toFixed(2)) : ''
      });

      html += `
        <tr class="fin-macro-row">
          <td><button type="button" class="fin-expand-btn" data-macro-toggle="${mc}">${isExp ? '▾' : '▸'}</button>${macroLabels[mc]}</td>
          <td class="num">${hasR ? formatBRL(mAgg.rev) : 'N/D'}</td>
          <td class="num">${mMix}%</td>
          <td class="num">${(hasYoY && pAgg && pAgg.hasRev) ? formatBRL(pAgg.rev) : '—'}</td>
          <td class="num">${(hasYoY && pAgg && pAgg.hasRev) ? formatYoY(mAgg.rev, pAgg.rev) : '—'}</td>
          <td class="num">${finFmtInt(hasR ? mAgg.paidNights : mAgg.totalNights)}</td>
          <td class="num">${finFmtInt(hasR ? mAgg.paidBookings : mAgg.totalBookings)}</td>
          <td class="num">${(hasR && mAgg.adr !== null) ? formatBRL(mAgg.adr, 0) : 'N/D'}</td>
          <td class="num">${mAgg.los !== null ? finFmtDec(mAgg.los, 2) : '—'}</td>
        </tr>
      `;

      const ops = Object.values(currByOp).filter(o => o.mc === mc).map(o => ({
        ch: o.ch,
        agg: finAggregateBucket(o.rows),
        pAgg: prevYear ? finAggregateBucket(prevByOp[`${mc}|||${o.ch}`] || []) : null
      })).sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0));

      if (isExp) {
        ops.forEach(op => {
          const oVal = hasR ? (op.agg.rev || 0) : op.agg.totalNights;
          const oMix = totalMetric > 0 ? ((oVal / totalMetric) * 100).toFixed(1) : '0.0';
          finState.lastExports.channels.push({
            Livello: mc,
            'Canale / Operatore': op.ch,
            'Ricavi (R$)': hasR ? Math.round(op.agg.rev || 0) : 'N/D',
            '% Mix': `${oMix}%`,
            'Anno Prec. (R$)': (hasYoY && op.pAgg && op.pAgg.hasRev) ? Math.round(op.pAgg.rev || 0) : '',
            'Delta % YoY': (hasYoY && op.pAgg && op.pAgg.hasRev) ? finYoYText(op.agg.rev, op.pAgg.rev) : '',
            'Notti Pag.': hasR ? op.agg.paidNights : op.agg.totalNights,
            Prenotazioni: hasR ? op.agg.paidBookings : op.agg.totalBookings,
            'ADR (R$)': (hasR && op.agg.adr !== null) ? Math.round(op.agg.adr) : 'N/D',
            LOS: op.agg.los !== null ? Number(op.agg.los.toFixed(2)) : ''
          });

          html += `
            <tr class="fin-op-row">
              <td>• ${op.ch}</td>
              <td class="num">${hasR ? formatBRL(op.agg.rev) : 'N/D'}</td>
              <td class="num">${oMix}%</td>
              <td class="num fin-sub-text">${(hasYoY && op.pAgg && op.pAgg.hasRev) ? formatBRL(op.pAgg.rev) : '—'}</td>
              <td class="num">${(hasYoY && op.pAgg && op.pAgg.hasRev) ? formatYoY(op.agg.rev, op.pAgg.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
              <td class="num">${finFmtInt(hasR ? op.agg.paidNights : op.agg.totalNights)}</td>
              <td class="num">${finFmtInt(hasR ? op.agg.paidBookings : op.agg.totalBookings)}</td>
              <td class="num">${(hasR && op.agg.adr !== null) ? formatBRL(op.agg.adr, 0) : 'N/D'}</td>
              <td class="num">${op.agg.los !== null ? finFmtDec(op.agg.los, 2) : '—'}</td>
            </tr>
          `;
        });
      }
    });
    chBody.innerHTML = html;
    chBody.querySelectorAll('[data-macro-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mc = btn.dataset.macroToggle;
        finState.expandedMacros[mc] = finState.expandedMacros[mc] === false ? true : false;
        renderFinCanaliCatView();
      });
    });
  }

  // Categories Table
  const catCurr = {};
  const catPrev = {};
  const unitsCountMap = (finState.meta && finState.meta.units_count_by_hotel_cat) || {};
  currRows.forEach(r => {
    const k = `${r.h}|||${r.cat}`;
    if (!catCurr[k]) catCurr[k] = { h: r.h, cat: r.cat, rows: [] };
    catCurr[k].rows.push(r);
  });
  prevRows.forEach(r => {
    const k = `${r.h}|||${r.cat}`;
    if (!catPrev[k]) catPrev[k] = [];
    catPrev[k].push(r);
  });

  const catEntries = Object.values(catCurr).map(c => ({
    h: c.h,
    cat: c.cat,
    units: (unitsCountMap[c.h] && unitsCountMap[c.h][c.cat]) || 0,
    agg: finAggregateBucket(c.rows),
    pAgg: prevYear ? finAggregateBucket(catPrev[`${c.h}|||${c.cat}`] || []) : null
  })).sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0));

  const catBody = document.getElementById('finCategoriesTableBody');
  if (catBody) {
    catBody.innerHTML = catEntries.map(ce => {
      const val = hasR ? (ce.agg.rev || 0) : ce.agg.totalNights;
      const mix = totalMetric > 0 ? ((val / totalMetric) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td><strong>${ce.cat}</strong></td>
          <td class="fin-sub-text">${ce.h}</td>
          <td class="num">${finFmtInt(ce.units)}</td>
          <td class="num"><strong>${ce.agg.hasRev ? formatBRL(ce.agg.rev) : 'N/D'}</strong></td>
          <td class="num">${mix}%</td>
          <td class="num">${(hasYoY && ce.pAgg && ce.pAgg.hasRev && ce.agg.hasRev) ? formatYoY(ce.agg.rev, ce.pAgg.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
          <td class="num">${finFmtInt(ce.agg.hasRev ? ce.agg.paidNights : ce.agg.totalNights)}</td>
          <td class="num">${(ce.agg.hasRev && ce.agg.adr !== null) ? formatBRL(ce.agg.adr, 0) : 'N/D'}</td>
          <td class="num">${ce.agg.los !== null ? finFmtDec(ce.agg.los, 2) : '—'}</td>
          <td class="num">${ce.agg.hasRev ? finFmtInt(ce.agg.cortNights) : 'N/D'}</td>
        </tr>
      `;
    }).join('');
  }

  // Individual Units Table
  const unitCurr = {};
  const unitPrev = {};
  const catRevTotals = {};
  currRows.forEach(r => {
    const ck = `${r.h}|||${r.cat}`;
    if (r.rv !== null && r.ct === 0) catRevTotals[ck] = (catRevTotals[ck] || 0) + r.rv;
    else if (!hasR) catRevTotals[ck] = (catRevTotals[ck] || 0) + r.nt;
    const uk = `${r.h}|||${r.uh}`;
    if (!unitCurr[uk]) unitCurr[uk] = { h: r.h, uh: r.uh, catCount: {}, rows: [] };
    unitCurr[uk].rows.push(r);
    unitCurr[uk].catCount[r.cat] = (unitCurr[uk].catCount[r.cat] || 0) + r.nt;
  });
  prevRows.forEach(r => {
    const uk = `${r.h}|||${r.uh}`;
    if (!unitPrev[uk]) unitPrev[uk] = [];
    unitPrev[uk].push(r);
  });

  const allUnits = Object.values(unitCurr).map(u => {
    const primaryCat = Object.entries(u.catCount).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/D';
    const agg = finAggregateBucket(u.rows);
    const pAgg = prevYear ? finAggregateBucket(unitPrev[`${u.h}|||${u.uh}`] || []) : null;
    const catTot = catRevTotals[`${u.h}|||${primaryCat}`] || 0;
    const catPct = catTot > 0 ? (((agg.hasRev ? (agg.rev || 0) : agg.totalNights) / catTot) * 100) : 0;
    return { h: u.h, uh: u.uh, cat: primaryCat, agg, pAgg, catPct };
  }).sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0));

  finState.lastExports.units = allUnits.map(u => ({
    'Unità / UH': u.uh,
    Struttura: u.h,
    Categoria: u.cat,
    'Ricavi (R$)': u.agg.hasRev ? Math.round(u.agg.rev || 0) : 'N/D',
    '% Categoria': `${u.catPct.toFixed(1)}%`,
    'Delta % YoY': (hasYoY && u.pAgg && u.pAgg.hasRev && u.agg.hasRev) ? finYoYText(u.agg.rev, u.pAgg.rev) : '',
    'Notti Pag.': u.agg.hasRev ? u.agg.paidNights : u.agg.totalNights,
    'ADR (R$)': (u.agg.hasRev && u.agg.adr !== null) ? Math.round(u.agg.adr) : 'N/D',
    'Notti R$ 0': u.agg.hasRev ? u.agg.cortNights : 'N/D'
  }));

  renderFinUnitsTableRows(allUnits, hasR, hasYoY);

  // Charts
  if (typeof Chart === 'undefined') return;

  // Macro-Channel Monthly Stacked Bar Chart
  const ctxMacro = document.getElementById('chartFinMacroMonthly');
  if (ctxMacro) {
    finDestroyChart('macroMonthly');
    const months = finState.periodFilter === 'ALL' ? [1,2,3,4,5,6,7,8,9,10,11,12]
      : (finState.periodFilter === 'YTD11' ? [1,2,3,4,5,6,7,8,9,10,11] : [parseInt(finState.periodFilter, 10)]);
    const byMM = {};
    months.forEach(m => { byMM[m] = { OTA: 0, DIRECT: 0, AGENZIE: 0 }; });
    currRows.forEach(r => {
      if (!byMM[r.m]) return;
      const mc = macroOrder.includes(r.mc) ? r.mc : 'AGENZIE';
      if (hasR) {
        if (r.rv !== null && r.ct === 0) byMM[r.m][mc] += r.rv;
      } else {
        byMM[r.m][mc] += r.nt;
      }
    });

    finState.charts.macroMonthly = new Chart(ctxMacro, {
      type: 'bar',
      data: {
        labels: months.map(m => fmn(m, true)),
        datasets: [
          { label: 'OTA', data: months.map(m => Math.round(byMM[m].OTA)), backgroundColor: '#2563eb' },
          { label: 'Direct', data: months.map(m => Math.round(byMM[m].DIRECT)), backgroundColor: '#10b981' },
          { label: ft('fin.agencies_to'), data: months.map(m => Math.round(byMM[m].AGENZIE)), backgroundColor: '#8b5cf6' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 12, font: { family: 'Outfit', size: 11 } } },
          tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${hasR ? formatBRL(ctx.raw) : finFmtInt(ctx.raw)}` } }
        },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => hasR ? `R$ ${finFmtInt(v)}` : finFmtInt(v) } }
        }
      }
    });
  }

  // Top 10 Operators Bar Chart
  const ctxOps = document.getElementById('chartFinTopOperators');
  if (ctxOps) {
    finDestroyChart('topOperators');
    const topOps = Object.values(currByOp).map(o => ({ ch: o.ch, agg: finAggregateBucket(o.rows) }))
      .sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0))
      .slice(0, 10);

    finState.charts.topOperators = new Chart(ctxOps, {
      type: 'bar',
      data: {
        labels: topOps.map(o => o.ch.length > 22 ? o.ch.slice(0, 21) + '…' : o.ch),
        datasets: [{
          label: hasR ? 'Ricavi (R$)' : 'Notti',
          data: topOps.map(o => Math.round((hasR ? o.agg.rev : o.agg.totalNights) || 0)),
          backgroundColor: '#083361',
          borderRadius: 5
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: items => topOps[items[0]?.dataIndex]?.ch || '',
              label: ctx => ` ${hasR ? formatBRL(ctx.raw) : finFmtInt(ctx.raw)} (${totalMetric > 0 ? ((ctx.raw / totalMetric) * 100).toFixed(1) : '0.0'}%)`
            }
          }
        },
        scales: {
          x: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => hasR ? `R$ ${finFmtInt(v)}` : finFmtInt(v) } },
          y: { grid: { display: false }, ticks: { font: { family: 'Outfit', size: 11 } } }
        }
      }
    });
  }

  // Categories Bar Chart
  const ctxCat = document.getElementById('chartFinCategories');
  if (ctxCat) {
    finDestroyChart('categories');
    const topCats = catEntries.slice(0, 12);
    const catColors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#083361', '#14b8a6'];
    finState.charts.categories = new Chart(ctxCat, {
      type: 'bar',
      data: {
        labels: topCats.map(c => finState.hotelFilter ? c.cat : `${c.cat} (${c.h.replace('SOMBRA ', '')})`),
        datasets: [{
          label: hasR ? 'Ricavi (R$)' : 'Notti',
          data: topCats.map(c => Math.round((c.agg.hasRev ? c.agg.rev : c.agg.totalNights) || 0)),
          backgroundColor: topCats.map((_, i) => catColors[i % catColors.length]),
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => {
                const ce = topCats[ctx.dataIndex];
                return ce.agg.hasRev
                  ? ` ${formatBRL(ctx.raw)} · ADR ${formatBRL(ce.agg.adr, 0)}`
                  : ` ${finFmtInt(ctx.raw)} notti (R$ N/D)`;
              }
            }
          }
        },
        scales: {
          x: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => hasR ? `R$ ${finFmtInt(v)}` : finFmtInt(v) } },
          y: { grid: { display: false }, ticks: { font: { family: 'Outfit', size: 11 } } }
        }
      }
    });
  }
}

let finCachedUnits = [];
let finCachedUnitsHasR = true;
let finCachedUnitsHasYoY = false;

function renderFinUnitsTableRows(units, hasR, hasYoY) {
  finCachedUnits = units;
  finCachedUnitsHasR = hasR;
  finCachedUnitsHasYoY = hasYoY;

  const tbody = document.getElementById('finUnitsTableBody');
  const qEl = document.getElementById('finUnitSearch');
  if (!tbody) return;
  const q = (qEl ? qEl.value : '').toLowerCase().trim();
  const filtered = q ? units.filter(u => u.uh.toLowerCase().includes(q) || u.cat.toLowerCase().includes(q) || u.h.toLowerCase().includes(q)) : units;

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:18px; color:#94a3b8;">Nessuna unità trovata</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.slice(0, 200).map(u => `
    <tr>
      <td><strong>${u.uh}</strong></td>
      <td class="fin-sub-text">${u.h}</td>
      <td>${u.cat}</td>
      <td class="num"><strong>${u.agg.hasRev ? formatBRL(u.agg.rev) : 'N/D'}</strong></td>
      <td class="num">${u.catPct.toFixed(1)}%</td>
      <td class="num">${(hasYoY && u.pAgg && u.pAgg.hasRev && u.agg.hasRev) ? formatYoY(u.agg.rev, u.pAgg.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
      <td class="num">${finFmtInt(u.agg.hasRev ? u.agg.paidNights : u.agg.totalNights)}</td>
      <td class="num">${(u.agg.hasRev && u.agg.adr !== null) ? formatBRL(u.agg.adr, 0) : 'N/D'}</td>
      <td class="num">${u.agg.hasRev ? (u.agg.cortNights > 0 ? `<span class="fin-cls-badge staff">${finFmtInt(u.agg.cortNights)}</span>` : '0') : 'N/D'}</td>
    </tr>
  `).join('');
}

function isFinUnknownCountry(pa) {
  const s = String(pa || '').trim().toUpperCase();
  return !s || s === 'NON INDICATO' || s === 'NON SPECIFICATO' || s === 'N/D' || s === 'NAO INFORMADO' || s === 'NÃO INFORMADO';
}

// ========================================================
// VIEW 3: RICAVI PER GEOGRAFIA (MACRO-REGIONI, UF, NAZIONI)
// ========================================================
function renderFinGeografiaView() {
  updateFinNoDataBanner('finNoDataBannerGeo');

  const currRows = getFinFilteredRows();
  const prevYear = getFinPrevYear();
  const prevRows = prevYear ? getFinFilteredRows(prevYear) : [];
  const hasR = finHasFinancialsForHotel(finState.hotelFilter);
  const hasYoY = Boolean(prevYear && hasR);
  const ufMeta = (finState.meta && finState.meta.brazil_uf_meta) || {};

  const currTotal = finAggregateBucket(currRows);
  const totalMetric = hasR ? (currTotal.rev || 0) : currTotal.totalNights;

  const brCurr = currRows.filter(r => r.pa === 'BRASILE');
  const extCurr = currRows.filter(r => r.pa !== 'BRASILE' && !isFinUnknownCountry(r.pa));
  const unkCurr = currRows.filter(r => isFinUnknownCountry(r.pa));
  const knownCurr = [...brCurr, ...extCurr];

  const brPrev = prevRows.filter(r => r.pa === 'BRASILE');
  const extPrev = prevRows.filter(r => r.pa !== 'BRASILE' && !isFinUnknownCountry(r.pa));
  const unkPrev = prevRows.filter(r => isFinUnknownCountry(r.pa));
  const knownPrev = [...brPrev, ...extPrev];

  const brAgg = finAggregateBucket(brCurr);
  const extAgg = finAggregateBucket(extCurr);
  const unkAgg = finAggregateBucket(unkCurr);
  const knownAgg = finAggregateBucket(knownCurr);

  const brPAgg = prevYear ? finAggregateBucket(brPrev) : null;
  const extPAgg = prevYear ? finAggregateBucket(extPrev) : null;
  const unkPAgg = prevYear ? finAggregateBucket(unkPrev) : null;
  const knownPAgg = prevYear ? finAggregateBucket(knownPrev) : null;

  const brMetric = hasR ? (brAgg.rev || 0) : brAgg.totalNights;
  const extMetric = hasR ? (extAgg.rev || 0) : extAgg.totalNights;
  const unkMetric = hasR ? (unkAgg.rev || 0) : unkAgg.totalNights;
  const knownMetric = brMetric + extMetric;

  const brKnownMix = knownMetric > 0 ? ((brMetric / knownMetric) * 100).toFixed(1) : '0.0';
  const brTotalMix = totalMetric > 0 ? ((brMetric / totalMetric) * 100).toFixed(1) : '0.0';
  const extKnownMix = knownMetric > 0 ? ((extMetric / knownMetric) * 100).toFixed(1) : '0.0';
  const extTotalMix = totalMetric > 0 ? ((extMetric / totalMetric) * 100).toFixed(1) : '0.0';
  const knownTotalMix = totalMetric > 0 ? ((knownMetric / totalMetric) * 100).toFixed(1) : '0.0';
  const unkTotalMix = totalMetric > 0 ? ((unkMetric / totalMetric) * 100).toFixed(1) : '0.0';

  const elBrRev = document.getElementById('finGeoBrRev');
  const elBrSub = document.getElementById('finGeoBrSub');
  if (elBrRev) elBrRev.textContent = hasR ? formatBRL(brAgg.rev) : `${finFmtInt(brAgg.totalNights)} ${ft('fin.nights_unit')}`;
  if (elBrSub) elBrSub.innerHTML = `${ft('fin.geo_mix_known', { known: brKnownMix, tot: brTotalMix })} · ADR ${hasR ? formatBRL(brAgg.adr, 0) : 'N/D'} · LOS ${finFmtDec(brAgg.los, 2)}${(hasYoY && brPAgg && brPAgg.hasRev) ? ' · ' + formatYoY(brAgg.rev, brPAgg.rev) : ''}`;

  const elExtRev = document.getElementById('finGeoExtRev');
  const elExtSub = document.getElementById('finGeoExtSub');
  if (elExtRev) elExtRev.textContent = hasR ? formatBRL(extAgg.rev) : `${finFmtInt(extAgg.totalNights)} ${ft('fin.nights_unit')}`;
  if (elExtSub) elExtSub.innerHTML = `${ft('fin.geo_mix_known', { known: extKnownMix, tot: extTotalMix })} · ADR ${hasR ? formatBRL(extAgg.adr, 0) : 'N/D'} · LOS ${finFmtDec(extAgg.los, 2)}${(hasYoY && extPAgg && extPAgg.hasRev) ? ' · ' + formatYoY(extAgg.rev, extPAgg.rev) : ''}`;

  const elUnkRev = document.getElementById('finGeoUnkRev');
  const elUnkSub = document.getElementById('finGeoUnkSub');
  if (elUnkRev) elUnkRev.textContent = hasR ? formatBRL(unkAgg.rev) : `${finFmtInt(unkAgg.totalNights)} ${ft('fin.nights_unit')}`;
  if (elUnkSub) elUnkSub.innerHTML = `${ft('fin.geo_mix_unk', { tot: unkTotalMix })} · ADR ${hasR ? formatBRL(unkAgg.adr, 0) : 'N/D'} · LOS ${finFmtDec(unkAgg.los, 2)}${(hasYoY && unkPAgg && unkPAgg.hasRev) ? ' · ' + formatYoY(unkAgg.rev, unkPAgg.rev) : ''}`;

  const elNR = document.getElementById('finGeoNightsRatio');
  const elNS = document.getElementById('finGeoNightsSub');
  const brNt = hasR ? brAgg.paidNights : brAgg.totalNights;
  const extNt = hasR ? extAgg.paidNights : extAgg.totalNights;
  const unkNt = hasR ? unkAgg.paidNights : unkAgg.totalNights;
  if (elNR) elNR.textContent = `${finFmtInt(brNt)} / ${finFmtInt(extNt)} / ${finFmtInt(unkNt)}`;
  if (elNS) elNS.textContent = ft('fin.geo_los_split', { br: finFmtDec(brAgg.los, 2), ext: finFmtDec(extAgg.los, 2), unk: finFmtDec(unkAgg.los, 2) });

  // Macro-Regions (Brazil)
  const macroCurr = {};
  const macroPrev = {};
  const stateCurr = {};
  const statePrev = {};
  const stateCities = {};

  brCurr.forEach(r => {
    const st = r.reg || 'Non indicato';
    const meta = ufMeta[st] || { uf: 'ND', macro: 'Non indicato (BR)' };
    if (!macroCurr[meta.macro]) macroCurr[meta.macro] = [];
    macroCurr[meta.macro].push(r);

    if (!stateCurr[st]) stateCurr[st] = { st, uf: meta.uf, macro: meta.macro, rows: [] };
    stateCurr[st].rows.push(r);

    if (r.cit && r.cit !== 'Non indicata') {
      if (!stateCities[st]) stateCities[st] = {};
      const val = hasR ? (r.rv !== null && r.ct === 0 ? r.rv : 0) : r.nt;
      stateCities[st][r.cit] = (stateCities[st][r.cit] || 0) + val;
    }
  });
  brPrev.forEach(r => {
    const st = r.reg || 'Non indicato';
    const meta = ufMeta[st] || { uf: 'ND', macro: 'Non indicato (BR)' };
    if (!macroPrev[meta.macro]) macroPrev[meta.macro] = [];
    macroPrev[meta.macro].push(r);
    if (!statePrev[st]) statePrev[st] = [];
    statePrev[st].push(r);
  });

  const macroEntries = Object.entries(macroCurr).map(([macro, arr]) => ({
    macro,
    agg: finAggregateBucket(arr),
    pAgg: prevYear ? finAggregateBucket(macroPrev[macro] || []) : null
  })).sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0));

  const mrBody = document.getElementById('finMacroRegionsTableBody');
  if (mrBody) {
    mrBody.innerHTML = macroEntries.map(me => {
      const mVal = hasR ? (me.agg.rev || 0) : me.agg.totalNights;
      const pctBr = brMetric > 0 ? ((mVal / brMetric) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td><strong>${me.macro}</strong></td>
          <td class="num"><strong>${hasR ? formatBRL(me.agg.rev) : 'N/D'}</strong></td>
          <td class="num">${pctBr}%</td>
          <td class="num">${(hasYoY && me.pAgg && me.pAgg.hasRev) ? formatYoY(me.agg.rev, me.pAgg.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
          <td class="num">${finFmtInt(hasR ? me.agg.paidNights : me.agg.totalNights)}</td>
          <td class="num">${finFmtInt(hasR ? me.agg.paidBookings : me.agg.totalBookings)}</td>
          <td class="num">${(hasR && me.agg.adr !== null) ? formatBRL(me.agg.adr, 0) : 'N/D'}</td>
          <td class="num">${me.agg.los !== null ? finFmtDec(me.agg.los, 2) : '—'}</td>
        </tr>
      `;
    }).join('');
  }

  // States Table
  const stateEntries = Object.values(stateCurr).map(se => {
    const agg = finAggregateBucket(se.rows);
    const pAgg = prevYear ? finAggregateBucket(statePrev[se.st] || []) : null;
    const topCities = Object.entries(stateCities[se.st] || {}).sort((a, b) => b[1] - a[1]).slice(0, 2)
      .map(([c, v]) => `${c} (${hasR ? formatBRL(v) : finFmtInt(v) + ' nt'})`).join(', ');
    return { ...se, agg, pAgg, topCities: topCities || '—' };
  }).sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0));

  finState.lastExports.states = [];
  const stBody = document.getElementById('finStatesTableBody');
  if (stBody) {
    stBody.innerHTML = stateEntries.map(se => {
      const sVal = hasR ? (se.agg.rev || 0) : se.agg.totalNights;
      const pctBr = brMetric > 0 ? ((sVal / brMetric) * 100).toFixed(1) : '0.0';
      const pctTot = totalMetric > 0 ? ((sVal / totalMetric) * 100).toFixed(1) : '0.0';
      finState.lastExports.states.push({
        UF: se.uf,
        Stato: se.st,
        'Macro-Regione': se.macro,
        'Ricavi (R$)': hasR ? Math.round(se.agg.rev || 0) : 'N/D',
        '% BR': `${pctBr}%`,
        '% Totale': `${pctTot}%`,
        'Delta % YoY': (hasYoY && se.pAgg && se.pAgg.hasRev) ? finYoYText(se.agg.rev, se.pAgg.rev) : '',
        Notti: hasR ? se.agg.paidNights : se.agg.totalNights,
        Prenotazioni: hasR ? se.agg.paidBookings : se.agg.totalBookings,
        'ADR (R$)': (hasR && se.agg.adr !== null) ? Math.round(se.agg.adr) : 'N/D',
        'Top Città': se.topCities
      });

      return `
        <tr>
          <td><span class="fin-uf-chip">${se.uf}</span></td>
          <td><strong>${se.st}</strong></td>
          <td class="fin-sub-text">${se.macro}</td>
          <td class="num"><strong>${hasR ? formatBRL(se.agg.rev) : 'N/D'}</strong></td>
          <td class="num">${pctBr}%</td>
          <td class="num">${pctTot}%</td>
          <td class="num">${(hasYoY && se.pAgg && se.pAgg.hasRev) ? formatYoY(se.agg.rev, se.pAgg.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
          <td class="num">${finFmtInt(hasR ? se.agg.paidNights : se.agg.totalNights)}</td>
          <td class="num">${finFmtInt(hasR ? se.agg.paidBookings : se.agg.totalBookings)}</td>
          <td class="num">${(hasR && se.agg.adr !== null) ? formatBRL(se.agg.adr, 0) : 'N/D'}</td>
          <td class="fin-sub-text">${se.topCities}</td>
        </tr>
      `;
    }).join('');
  }

  // Nations Table (declared countries separated from unspecified origin)
  const natCurr = {};
  const natPrev = {};
  currRows.forEach(r => {
    if (isFinUnknownCountry(r.pa)) return;
    const p = r.pa;
    if (!natCurr[p]) natCurr[p] = [];
    natCurr[p].push(r);
  });
  prevRows.forEach(r => {
    if (isFinUnknownCountry(r.pa)) return;
    const p = r.pa;
    if (!natPrev[p]) natPrev[p] = [];
    natPrev[p].push(r);
  });
  const declaredEntries = Object.entries(natCurr).map(([pa, arr]) => ({
    pa,
    agg: finAggregateBucket(arr),
    pAgg: prevYear ? finAggregateBucket(natPrev[pa] || []) : null
  })).sort((a, b) => ((hasR ? b.agg.rev : b.agg.totalNights) || 0) - ((hasR ? a.agg.rev : a.agg.totalNights) || 0));

  const extCountriesCount = declaredEntries.filter(ne => ne.pa !== 'BRASILE').length;
  finState.lastExports.nations = [];

  const buildNatExportRow = (label, group, agg, pAgg, pctDichStr, pctTotStr) => ({
    Nazione: label,
    Gruppo: group,
    'Ricavi (R$)': hasR ? Math.round(agg.rev || 0) : 'N/D',
    '% Dichiarati': pctDichStr,
    '% Totale': pctTotStr,
    'Delta % YoY': (hasYoY && pAgg && pAgg.hasRev) ? finYoYText(agg.rev, pAgg.rev) : '',
    Notti: hasR ? agg.paidNights : agg.totalNights,
    Prenotazioni: hasR ? agg.paidBookings : agg.totalBookings,
    'ADR (R$)': (hasR && agg.adr !== null) ? Math.round(agg.adr) : 'N/D',
    LOS: agg.los !== null ? Number(agg.los.toFixed(2)) : ''
  });

  const renderNatRow = (label, agg, pAgg, pctDichStr, pctTotStr, rowClass = '') => `
    <tr${rowClass ? ` class="${rowClass}"` : ''}>
      <td><strong>${label}</strong></td>
      <td class="num"><strong>${hasR ? formatBRL(agg.rev) : 'N/D'}</strong></td>
      <td class="num">${pctDichStr}</td>
      <td class="num">${pctTotStr}</td>
      <td class="num">${(hasYoY && pAgg && pAgg.hasRev) ? formatYoY(agg.rev, pAgg.rev) : '<span class="yoy-badge yoy-neutral">—</span>'}</td>
      <td class="num">${finFmtInt(hasR ? agg.paidNights : agg.totalNights)}</td>
      <td class="num">${finFmtInt(hasR ? agg.paidBookings : agg.totalBookings)}</td>
      <td class="num">${(hasR && agg.adr !== null) ? formatBRL(agg.adr, 0) : 'N/D'}</td>
      <td class="num">${agg.los !== null ? finFmtDec(agg.los, 2) : '—'}</td>
    </tr>
  `;

  const nRowsHtml = [];
  declaredEntries.forEach(ne => {
    const nVal = hasR ? (ne.agg.rev || 0) : ne.agg.totalNights;
    const pctDich = knownMetric > 0 ? `${((nVal / knownMetric) * 100).toFixed(1)}%` : '0.0%';
    const pctTot = totalMetric > 0 ? `${((nVal / totalMetric) * 100).toFixed(1)}%` : '0.0%';
    const label = ftc(ne.pa);
    const group = ne.pa === 'BRASILE' ? 'Brasile' : 'Estero Dichiarato';
    finState.lastExports.nations.push(buildNatExportRow(label, group, ne.agg, ne.pAgg, pctDich, pctTot));
    nRowsHtml.push(renderNatRow(label, ne.agg, ne.pAgg, pctDich, pctTot));
  });

  if (extCurr.length > 0) {
    const extSubLabel = ft('fin.geo_ext_subtotal', { n: extCountriesCount });
    finState.lastExports.nations.push(buildNatExportRow(extSubLabel, 'Subtotale Estero', extAgg, extPAgg, `${extKnownMix}%`, `${extTotalMix}%`));
    nRowsHtml.push(renderNatRow(extSubLabel, extAgg, extPAgg, `${extKnownMix}%`, `${extTotalMix}%`, 'fin-ext-subtotal-row'));
  }

  if (knownCurr.length > 0) {
    const declSubLabel = ft('fin.geo_declared_subtotal');
    finState.lastExports.nations.push(buildNatExportRow(declSubLabel, 'Totale Dichiarati', knownAgg, knownPAgg, '100.0%', `${knownTotalMix}%`));
    nRowsHtml.push(renderNatRow(declSubLabel, knownAgg, knownPAgg, '100.0%', `${knownTotalMix}%`, 'fin-macro-row'));
  }

  if (unkCurr.length > 0) {
    const unkLabel = ft('fin.geo_unknown_label');
    finState.lastExports.nations.push(buildNatExportRow(unkLabel, 'Non Indicato', unkAgg, unkPAgg, '—', `${unkTotalMix}%`));
    nRowsHtml.push(renderNatRow(unkLabel, unkAgg, unkPAgg, '—', `${unkTotalMix}%`, 'fin-unknown-row'));
  }

  const nBody = document.getElementById('finNationsTableBody');
  if (nBody) {
    nBody.innerHTML = nRowsHtml.join('');
  }

  // Macro-Regions Chart
  if (typeof Chart !== 'undefined') {
    const ctxMr = document.getElementById('chartFinMacroRegions');
    if (ctxMr) {
      finDestroyChart('macroRegions');
      const mrColors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#94a3b8'];
      finState.charts.macroRegions = new Chart(ctxMr, {
        type: 'bar',
        data: {
          labels: macroEntries.map(m => m.macro),
          datasets: [{
            label: hasR ? ft('fin.rev_br_label') : ft('fin.nights_br_label'),
            data: macroEntries.map(m => Math.round((hasR ? m.agg.rev : m.agg.totalNights) || 0)),
            backgroundColor: macroEntries.map((_, i) => mrColors[i % mrColors.length]),
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: ctx => ` ${hasR ? formatBRL(ctx.raw) : finFmtInt(ctx.raw)} (${brMetric > 0 ? ((ctx.raw / brMetric) * 100).toFixed(1) : '0.0'}% BR)` } }
          },
          scales: {
            x: { grid: { display: false } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => hasR ? `R$ ${finFmtInt(v)}` : finFmtInt(v) } }
          }
        }
      });
    }
  }
}

// ========================================================
// VIEW 4: REGISTRO CORTESIE (R$ 0,00)
// ========================================================
function renderFinCortesieView() {
  const cList = getFinFilteredCortesie();
  const allAgg = finAggregateBucket(getFinFilteredRows());

  const uniqueStayKey = c => `${c.h}|${c.uh}|${c.ci}|${c.co}`;
  const countUniqueStays = list => new Set(list.map(uniqueStayKey)).size;

  const totalStays = countUniqueStays(cList);
  const totalNights = cList.reduce((acc, c) => acc + c.nt, 0);
  const internalList = cList.filter(c => c.cls === 'Cortesia / Proprietà / Uso Interno');
  const otherList = cList.filter(c => c.cls !== 'Cortesia / Proprietà / Uso Interno');
  const internalStays = countUniqueStays(internalList);
  const otherStays = countUniqueStays(otherList);
  const internalNights = internalList.reduce((acc, c) => acc + c.nt, 0);
  const otherNights = otherList.reduce((acc, c) => acc + c.nt, 0);

  const elSt = document.getElementById('finCortKpiStays');
  const elStSub = document.getElementById('finCortKpiStaysSub');
  if (elSt) elSt.textContent = finFmtInt(totalStays);
  if (elStSub) elStSub.textContent = `${finState.hotelFilter || 'Floresta + Resort'} · ${getFinPeriodLabel()}`;

  const elNt = document.getElementById('finCortKpiNights');
  const elNtSub = document.getElementById('finCortKpiNightsSub');
  const ntShare = allAgg.totalNights > 0 ? ((totalNights / allAgg.totalNights) * 100).toFixed(1) : '0.0';
  if (elNt) elNt.textContent = finFmtInt(totalNights);
  if (elNtSub) elNtSub.textContent = ft('fin.cort_nights_total', { pct: ntShare });

  const elIn = document.getElementById('finCortKpiInternal');
  const elInSub = document.getElementById('finCortKpiInternalSub');
  if (elIn) elIn.textContent = `${finFmtInt(internalStays)} ${ft('fin.stays_unit')}`;
  if (elInSub) elInSub.textContent = `${finFmtInt(internalNights)} ${ft('fin.nights_unit')}`;

  const elOt = document.getElementById('finCortKpiOther');
  const elOtSub = document.getElementById('finCortKpiOtherSub');
  if (elOt) elOt.textContent = `${finFmtInt(otherStays)} ${ft('fin.stays_unit')}`;
  if (elOtSub) elOtSub.textContent = `${finFmtInt(otherNights)} ${ft('fin.nights_unit')}`;

  finState.lastExports.cortesie = cList.map(c => ({
    'Check-in': finFmtDateIT(c.ci),
    'Check-out': finFmtDateIT(c.co),
    Struttura: c.h,
    Categoria: c.cat,
    'Unità / UH': c.uh,
    Classificazione: c.cls,
    'Operatore / Canale': c.ch,
    Pax: c.px,
    'Notti Competenza': c.nt,
    'Notti Totali': c.tot_nt || c.nt
  }));

  renderFinCortesieTableRows(cList);

  if (typeof Chart === 'undefined') return;

  // Monthly Cortesia Nights
  const ctxCM = document.getElementById('chartFinCortesieMonthly');
  if (ctxCM) {
    finDestroyChart('cortesieMonthly');
    const months = [1,2,3,4,5,6,7,8,9,10,11,12];
    const byM = {};
    months.forEach(m => { byM[m] = 0; });
    cList.forEach(c => { byM[c.m] = (byM[c.m] || 0) + c.nt; });

    finState.charts.cortesieMonthly = new Chart(ctxCM, {
      type: 'bar',
      data: {
        labels: months.map(m => fmn(m, true)),
        datasets: [{
          label: ft('fin.cort_nights_label'),
          data: months.map(m => byM[m]),
          backgroundColor: '#d97706',
          borderRadius: 5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => finFmtInt(v) } }
        }
      }
    });
  }

  // Cortesia by Classification Doughnut
  const ctxCC = document.getElementById('chartFinCortesieClass');
  if (ctxCC) {
    finDestroyChart('cortesieClass');
    const byCls = {};
    cList.forEach(c => { byCls[c.cls] = (byCls[c.cls] || 0) + c.nt; });
    const clsEntries = Object.entries(byCls).sort((a, b) => b[1] - a[1]);

    finState.charts.cortesieClass = new Chart(ctxCC, {
      type: 'doughnut',
      data: {
        labels: clsEntries.map(([k]) => ftCls(k)),
        datasets: [{
          data: clsEntries.map(([, v]) => v),
          backgroundColor: ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { family: 'Outfit', size: 12 } } },
          tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${finFmtInt(ctx.raw)} ${ft('fin.nights_unit')}` } }
        },
        cutout: '60%'
      }
    });
  }
}

let finCachedCortesie = [];

function renderFinCortesieTableRows(list) {
  finCachedCortesie = list;
  const tbody = document.getElementById('finCortesieTableBody');
  const cntEl = document.getElementById('finCortesieRowCount');
  const qEl = document.getElementById('finCortesieSearch');
  if (!tbody) return;
  const q = (qEl ? qEl.value : '').toLowerCase().trim();
  const filtered = q
    ? list.filter(c => `${c.h} ${c.cat} ${c.uh} ${c.cls} ${c.ch} ${finFmtDateIT(c.ci)}`.toLowerCase().includes(q))
    : list;

  if (cntEl) cntEl.textContent = finFmtInt(filtered.length);
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:18px; color:#94a3b8;">${ft('fin.no_cortesie')}</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(c => {
    const clsBadge = c.cls.includes('Staff') ? 'staff' : (c.cls.includes('Fam Trip') ? 'famtrip' : 'internal');
    const nightsCell = (c.tot_nt && c.tot_nt > c.nt)
      ? `<strong>${finFmtInt(c.nt)}</strong> <span style="font-size:0.72rem; color:#64748b;" title="Competenza periodo su ${finFmtInt(c.tot_nt)} notti totali">(${finFmtInt(c.nt)}/${finFmtInt(c.tot_nt)})</span>`
      : `<strong>${finFmtInt(c.nt)}</strong>`;
    return `
      <tr>
        <td>${finFmtDateIT(c.ci)}</td>
        <td>${finFmtDateIT(c.co)}</td>
        <td><strong>${c.h}</strong></td>
        <td>${c.cat}</td>
        <td>${c.uh}</td>
        <td><span class="fin-cls-badge ${clsBadge}">${ftCls(c.cls)}</span></td>
        <td class="fin-sub-text">${c.ch}</td>
        <td class="num">${finFmtInt(c.px)}</td>
        <td class="num">${nightsCell}</td>
      </tr>
    `;
  }).join('');
}

// ========================================================
// EXCEL EXPORTS & STATIC LISTENERS
// ========================================================
function exportFinTableToExcel(rows, sheetName, filePrefix) {
  if (typeof window.hasUserPermission === 'function' && !window.hasUserPermission('export')) {
    const msg = typeof window.t === 'function' ? window.t('users.no_export_perm') : 'Export non autorizzato per il tuo profilo.';
    if (typeof showToast === 'function') showToast(msg); else alert(msg);
    return;
  }
  if (typeof XLSX === 'undefined') {
    alert('Libreria Excel (XLSX) non disponibile.');
    return;
  }
  if (!rows || rows.length === 0) {
    alert('Nessun dato da esportare.');
    return;
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const cleanHotel = (finState.hotelFilter || 'Gruppo_Sombra').replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = `${filePrefix}_${cleanHotel}_${finState.yearFilter}.xlsx`;
  XLSX.writeFile(wb, fileName);
  if (typeof showToast === 'function') showToast(`File Excel '${fileName}' esportato!`);
}

let finStaticListenersBound = false;
function bindFinStaticListeners() {
  if (finStaticListenersBound) return;
  finStaticListenersBound = true;

  const uSearch = document.getElementById('finUnitSearch');
  if (uSearch) uSearch.addEventListener('input', () => renderFinUnitsTableRows(finCachedUnits, finCachedUnitsHasR, finCachedUnitsHasYoY));

  const cSearch = document.getElementById('finCortesieSearch');
  if (cSearch) cSearch.addEventListener('input', () => renderFinCortesieTableRows(finCachedCortesie));

  const bindExp = (id, key, sheet, prefix) => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', () => exportFinTableToExcel(finState.lastExports[key], sheet, prefix));
  };
  bindExp('btnExportFinMonthlyExcel', 'monthly', 'Evoluzione Mensile', 'Finanziaria_Mensile');
  bindExp('btnExportFinChannelsExcel', 'channels', 'Canali Operatori', 'Finanziaria_Canali');
  bindExp('btnExportFinUnitsExcel', 'units', 'Unita Appartamenti', 'Finanziaria_Unita');
  bindExp('btnExportFinGeoExcel', 'states', 'Geografia Stati UF', 'Finanziaria_Geografia');
  bindExp('btnExportFinNationsExcel', 'nations', 'Geografia Nazioni', 'Finanziaria_Nazioni');
  bindExp('btnExportFinCortesieExcel', 'cortesie', 'Cortesie R$ 0', 'Registro_Cortesie');
}
