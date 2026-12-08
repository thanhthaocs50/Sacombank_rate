/* ══════════════════════════════════════════════════════
   LAISMART × SACOMBANK — app.js v3.0
   Logic giữ nguyên, selectors cập nhật theo HTML mới
   ══════════════════════════════════════════════════════ */

// ── STATE ────────────────────────────────────────────
const STATE = {
  activeProduct: 'loan',
  loanMode: 'reducing',
  chart: null,
};

// ── FORMAT HELPERS ───────────────────────────────────

function formatVND(n) {
  if (isNaN(n) || n === null || n === undefined) return '--';
  return Math.round(n).toLocaleString('vi-VN');
}

function formatShort(n) {
  if (isNaN(n) || n === null) return '--';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return sign + (abs / 1e9).toFixed(2) + ' tỷ';
  if (abs >= 1e6) return sign + (abs / 1e6).toFixed(1) + ' tr';
  if (abs >= 1e3) return sign + (abs / 1e3).toFixed(0) + 'k';
  return sign + Math.round(abs).toLocaleString('vi-VN');
}

function formatMonths(m) {
  if (m < 12) return m + ' tháng';
  if (m === 12) return '1 năm';
  const years = Math.floor(m / 12);
  const rem = m % 12;
  return rem > 0 ? `${years} năm ${rem} tháng` : `${years} năm`;
}

function parseVNInput(s) {
  if (typeof s === 'number') return s;
  return parseInt(String(s).replace(/[^0-9]/g, '')) || 0;
}

function formatRate(r) {
  return r % 1 === 0 ? r.toFixed(0) + '%' : r.toFixed(1) + '%';
}

// ── CALCULATION ENGINES ──────────────────────────────

/**
 * DEPOSIT — Lãi đơn cuối kỳ (simple interest)
 */
function calcDeposit(principal, annualRate, months) {
  const rate = annualRate / 100;
  const interest = principal * rate * (months / 12);
  const monthly = principal * rate / 12;
  const total = principal + interest;
  return { principal, annualRate, months, interest, monthly, total };
}

/**
 * LOAN — Dư nợ giảm dần (Vietnamese standard)
 */
function calcLoanReducing(principal, annualRate, contractMonths, settleMonths) {
  const r = (annualRate / 100) / 12;
  const monthlyPrincipal = principal / contractMonths;
  const n = Math.min(settleMonths, contractMonths);

  let totalInterest = 0;
  const schedule = [];

  for (let m = 1; m <= contractMonths; m++) {
    const openBalance = principal - monthlyPrincipal * (m - 1);
    const interestThisMonth = openBalance * r;
    const totalThisMonth = monthlyPrincipal + interestThisMonth;
    const closeBalance = Math.max(0, openBalance - monthlyPrincipal);
    if (m <= n) totalInterest += interestThisMonth;
    schedule.push({ month: m, openBalance, interest: interestThisMonth, principal: monthlyPrincipal, total: totalThisMonth, balance: closeBalance });
  }

  const remainingAtSettle = Math.max(0, principal - monthlyPrincipal * n);
  const totalPrincipalPaid = monthlyPrincipal * n;
  const totalMonthlyPayment = totalPrincipalPaid + totalInterest;
  const firstMonthly = monthlyPrincipal + principal * r;
  const monthlyInterestCost = totalInterest / n;

  return {
    principal, annualRate,
    months: contractMonths,
    settleMonths: n,
    monthly: firstMonthly,
    monthlyPrincipal,
    monthlyInterestCost,
    totalInterest,
    totalPrincipalPaid,
    totalMonthlyPayment,
    remainingAtSettle,
    totalPayment: totalInterest + remainingAtSettle,
    schedule,
  };
}

/**
 * LOAN — Cố định (flat / add-on)
 */
function calcLoanFlat(principal, annualRate, contractMonths, settleMonths) {
  const n = Math.min(settleMonths, contractMonths);
  const totalInterestFull = principal * (annualRate / 100) * (contractMonths / 12);
  const totalPaymentFull = principal + totalInterestFull;
  const monthly = totalPaymentFull / contractMonths;
  const monthlyInterestCost = totalInterestFull / contractMonths;
  const totalInterest = monthlyInterestCost * n;
  const remainingAtSettle = Math.max(0, principal - (principal / contractMonths) * n);
  const totalPrincipalPaid = (principal / contractMonths) * n;
  const totalMonthlyPayment = totalPrincipalPaid + totalInterest;

  return {
    principal, annualRate,
    months: contractMonths,
    settleMonths: n,
    monthly,
    monthlyPrincipal: principal / contractMonths,
    monthlyInterestCost,
    totalInterest,
    totalPrincipalPaid,
    totalMonthlyPayment,
    remainingAtSettle,
    totalPayment: remainingAtSettle + totalInterest,
    schedule: [],
  };
}

// ── INPUT HANDLERS ───────────────────────────────────

function handleMoneyInput(el) {
  const raw = el.value.replace(/[^0-9]/g, '');
  const parsed = parseInt(raw) || 0;
  el.setAttribute('data-raw', parsed);
  el.value = raw === '' ? '' : parsed.toLocaleString('vi-VN');
  calcAll();
}

function getMoneyRaw(id) {
  const el = document.getElementById(id);
  if (!el) return 0;
  const raw = el.getAttribute('data-raw');
  if (raw) return parseInt(raw) || 0;
  return parseVNInput(el.value);
}

function setQuickValue(inputId, value) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.setAttribute('data-raw', value);
  el.value = value.toLocaleString('vi-VN');
  // update active chip
  el.closest('.field-group')?.querySelectorAll('.quick-chips button').forEach(b => {
    b.classList.toggle('active', parseInt(b.textContent.replace(/[^0-9]/g,'')) * getMultiplier(b.textContent) === value);
  });
  calcAll();
}

function getMultiplier(text) {
  if (text.includes('tỷ')) return 1e9;
  if (text.includes('tr')) return 1e6;
  return 1;
}

function setQuickRate(inputId, value) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.value = value;
  el.closest('.field-group')?.querySelectorAll('.quick-chips button').forEach(b => {
    b.classList.toggle('active', parseFloat(b.textContent) === value);
  });
  calcAll();
}

function setQuickMonths(inputId, value) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.value = value;
  el.closest('.field-group')?.querySelectorAll('.quick-chips button').forEach(b => {
    b.classList.toggle('active', getMonthsFromChip(b.textContent) === value);
  });
  calcAll();
}

function getMonthsFromChip(text) {
  if (text.includes('năm')) {
    const yr = parseInt(text);
    return yr * 12;
  }
  return parseInt(text);
}

function switchProduct(product) {
  STATE.activeProduct = product;
  document.getElementById('form-deposit').classList.toggle('hidden', product !== 'deposit');
  document.getElementById('form-loan').classList.toggle('hidden', product !== 'loan');
  document.getElementById('tab-deposit').classList.toggle('active', product === 'deposit');
  document.getElementById('tab-loan').classList.toggle('active', product === 'loan');
  calcAll();
}

function switchLoanMode(mode) {
  STATE.loanMode = mode;
  document.getElementById('mode-reducing').classList.toggle('active', mode === 'reducing');
  document.getElementById('mode-flat').classList.toggle('active', mode === 'flat');
  calcAll();
}

// ── RENDER FUNCTIONS ─────────────────────────────────

function renderDepositResult(dep) {
  setText('dep-principal', formatVND(dep.principal));
  setText('dep-interest', formatVND(dep.interest));
  setText('dep-monthly', formatVND(dep.monthly));
  setText('dep-total', formatVND(dep.total));
}

function renderLoanResult(loan) {
  setText('loan-principal', formatVND(loan.principal));
  setText('loan-monthly-principal', formatVND(loan.monthlyPrincipal));
  setText('loan-interest', formatVND(loan.totalInterest));
  setText('loan-remaining', formatVND(loan.remainingAtSettle));
  setText('loan-total', formatVND(loan.totalMonthlyPayment + loan.remainingAtSettle));
  // compat hidden spans
  setText('loan-monthly', formatVND(loan.monthly));
  setText('loan-summary-principal', formatVND(loan.principal));
  setText('loan-summary-monthly', formatVND(loan.monthlyPrincipal));
  setText('loan-summary-interest', formatVND(loan.totalInterest));
  setText('loan-summary-remaining', formatVND(loan.remainingAtSettle));
  setText('loan-summary-total', formatVND(loan.totalMonthlyPayment + loan.remainingAtSettle));
}

function renderKPIs(dep, loan) {
  const depositInterest = dep.totalInterest !== undefined ? dep.totalInterest : dep.interest;
  setText('kpi-dep-profit', formatShort(depositInterest));
  setText('kpi-loan-cost', formatShort(loan.totalInterest));

  const spread = dep.annualRate - loan.annualRate;
  const spreadEl = document.getElementById('kpi-spread');
  if (spreadEl) {
    spreadEl.textContent = (spread >= 0 ? '+' : '') + spread.toFixed(2) + '%';
    spreadEl.style.color = spread >= 0 ? 'var(--green)' : 'var(--red)';
  }

  const netProfit = depositInterest - loan.totalInterest;
  const netEl = document.getElementById('kpi-net-monthly');
  if (netEl) {
    netEl.textContent = formatShort(netProfit);
    netEl.style.color = netProfit >= 0 ? 'var(--blue-accent)' : 'var(--red)';
  }
}

function renderBreakeven(dep, loan) {
  const n = loan.settleMonths;
  const breakeven = (dep.annualRate > 0 && n > 0)
    ? loan.totalInterest / ((dep.annualRate / 100) * (n / 12))
    : 0;

  const totalPrincipal = dep.totalPrincipal !== undefined ? dep.totalPrincipal : dep.principal;
  const actualPct = breakeven > 0 ? (totalPrincipal / breakeven) * 100 : 100;
  const barPct = Math.min(100, actualPct);

  setText('be-amount', formatShort(breakeven));
  const bar = document.getElementById('be-bar');
  if (bar) bar.style.width = barPct.toFixed(1) + '%';
  setText('be-pct', actualPct.toFixed(1) + '% đạt mục tiêu');

  const statusEl = document.getElementById('be-status');
  if (!statusEl) return;
  if (actualPct >= 100) {
    const totalDepInterest = dep.totalInterest !== undefined ? dep.totalInterest : (dep.interest || 0);
    const netProfit = totalDepInterest - loan.totalInterest;
    statusEl.textContent = 'Có lãi ✓ +' + formatShort(netProfit);
    statusEl.className = 'be-status achieved';
  } else {
    statusEl.textContent = 'Đang tích lũy';
    statusEl.className = 'be-status accumulating';
  }
}

function renderCompareCards(dep, loan) {
  setText('cmp-dep-amount', formatVND(dep.principal));
  setText('cmp-dep-rate', formatRate(dep.annualRate) + '/năm');
  setText('cmp-dep-months', formatMonths(dep.months));
  setText('cmp-dep-profit', '+' + formatVND(dep.interest));

  setText('cmp-loan-amount', formatVND(loan.principal));
  setText('cmp-loan-rate', formatRate(loan.annualRate) + '/năm');
  setText('cmp-loan-months', formatMonths(loan.months));
  setText('cmp-loan-monthly', formatVND(loan.totalInterest));

  const settleMonths = loan.settleMonths || 1;
  const totalDepInterest = dep.totalInterest !== undefined ? dep.totalInterest : dep.interest;
  // TB nhận/tháng: chia theo thời hạn tất toán để so sánh cùng mốc thời gian với chi phí vay
  const monthlyDepositIncome = totalDepInterest / settleMonths;
  // TB trả/tháng: chia theo thời hạn tất toán thực tế (không phải cố định 12)
  const monthlyLoanPayment = loan.totalInterest / settleMonths;
  // Lợi nhuận ròng/tháng: 2 mẫu số giờ đã đồng nhất
  const netMonthlyProfit = monthlyDepositIncome - monthlyLoanPayment;
  // Lãi suất tối thiểu: tính trên tổng vốn gửi, quy về cùng kỳ tất toán
  const totalDepPrincipal = dep.totalPrincipal !== undefined ? dep.totalPrincipal : dep.principal;
  const breakeven_rate = totalDepPrincipal > 0
    ? (loan.totalInterest / totalDepPrincipal) * (12 / settleMonths)
    : 0;
  const safety_margin = dep.annualRate / 100 - breakeven_rate;

  setText('perf-roi', '+' + formatVND(monthlyDepositIncome));

  const roeEl = document.getElementById('perf-roe');
  if (roeEl) { roeEl.textContent = formatVND(monthlyLoanPayment); roeEl.style.color = 'var(--red)'; }

  const netEl = document.getElementById('perf-irr');
  if (netEl) { netEl.textContent = formatVND(netMonthlyProfit); netEl.style.color = netMonthlyProfit >= 0 ? 'var(--green)' : 'var(--red)'; }

  const breEl = document.getElementById('perf-npv');
  if (breEl) {
    const icon = '<i class="ti ti-info-circle" style="font-size:11px;vertical-align:middle;"></i>';
    if (safety_margin > 0.02) { breEl.innerHTML = (breakeven_rate * 100).toFixed(2) + '% ' + icon; breEl.style.color = 'var(--green)'; }
    else if (safety_margin > 0) { breEl.innerHTML = (breakeven_rate * 100).toFixed(2) + '% ' + icon; breEl.style.color = 'var(--gold)'; }
    else { breEl.innerHTML = (breakeven_rate * 100).toFixed(2) + '% ' + icon; breEl.style.color = 'var(--red)'; }
  }
}

function renderTrafficLight(dep, loan) {
  const diff = dep.monthly - loan.monthlyInterestCost;
  const pctDiff = loan.monthlyInterestCost > 0 ? Math.abs(diff) / loan.monthlyInterestCost : 1;

  let active = 'red';
  if (diff > 0 && pctDiff > 0.05) active = 'green';
  else if (pctDiff <= 0.05) active = 'yellow';

  ['red', 'yellow', 'green'].forEach(c => {
    const el = document.getElementById('tl-' + c);
    if (el) el.classList.remove('active');
  });
  const activeEl = document.getElementById('tl-' + active);
  if (activeEl) activeEl.classList.add('active');

  const statusBox = document.getElementById('tl-status-box');
  if (!statusBox) return;
  if (active === 'green') {
    statusBox.textContent = '✓ Có lãi'; statusBox.className = 'tl-result status-green';
  } else if (active === 'yellow') {
    statusBox.textContent = '~ Hòa vốn'; statusBox.className = 'tl-result status-yellow';
  } else {
    statusBox.textContent = '✗ Đang lỗ'; statusBox.className = 'tl-result status-red';
  }
}

function renderScenarios(dep) {
  const deltas = [-2, -1, 0, 1, 2];
  const container = document.getElementById('scenarios');
  if (!container) return;
  container.innerHTML = '';
  deltas.forEach(d => {
    const adjRate = Math.max(0, dep.annualRate + d);
    const profit = dep.principal * (adjRate / 100) * (dep.months / 12);
    const cls = d < 0 ? 'negative' : d > 0 ? 'positive' : 'zero';
    const row = document.createElement('div');
    row.className = 'sc-row' + (d === 0 ? ' sc-current' : '');
    row.innerHTML = `
      <span class="sc-delta ${cls}">${d === 0 ? '±0%' : (d > 0 ? '+' : '') + d + '%'}</span>
      <span class="sc-rate">${adjRate.toFixed(1)}%/năm</span>
      <span class="sc-profit ${cls}">+${formatShort(profit)}</span>
    `;
    container.appendChild(row);
  });
}

// ── CHART ────────────────────────────────────────────

function initChart() {
  const ctx = document.getElementById('growth-chart');
  if (!ctx) return;
  STATE.chart = new Chart(ctx.getContext('2d'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Lãi gửi tích lũy',
          data: [],
          borderColor: '#1C6DD0',
          backgroundColor: 'rgba(28,109,208,0.07)',
          fill: true, tension: 0, borderWidth: 2.5,
          pointRadius: 0, pointHoverRadius: 5, order: 1,
        },
        {
          label: 'Chi phí vay tích lũy',
          data: [],
          borderColor: '#E8897F',
          backgroundColor: 'rgba(232,137,127,0.05)',
          fill: true, tension: 0, borderWidth: 2,
          borderDash: [5, 4], pointRadius: 0, pointHoverRadius: 5, order: 2,
        },
        {
          label: 'Điểm tất toán',
          data: [],
          borderColor: '#C9A84C',
          fill: false, tension: 0, borderWidth: 2,
          pointRadius: 6, pointHoverRadius: 8,
          pointBackgroundColor: '#C9A84C',
          pointBorderColor: '#ffffff', pointBorderWidth: 2,
          showLine: false, order: 0,
        },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 350, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderColor: 'rgba(28,109,208,0.2)', borderWidth: 1,
          titleColor: '#0D1F3C', bodyColor: '#5A6E8C', padding: 10,
          callbacks: {
            title: items => 'Tháng ' + items[0].label,
            label: ctx => {
              if (ctx.datasetIndex === 2) return ' ★ Điểm tất toán';
              return ' ' + ctx.dataset.label + ': ' + formatShort(ctx.raw);
            },
            afterBody: items => {
              const dep = items[0].chart.data.datasets[0].data[items[0].dataIndex];
              const loan = items[0].chart.data.datasets[1].data[items[0].dataIndex];
              return '\n Lợi nhuận ròng: ' + formatShort(dep - loan);
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(13,31,60,0.05)', drawTicks: false },
          border: { color: 'transparent' },
          ticks: { color: '#9AAABE', font: { family: 'DM Mono', size: 10 }, maxTicksLimit: 13, callback: v => 'T' + v }
        },
        y: {
          grid: { color: 'rgba(13,31,60,0.05)', drawTicks: false },
          border: { color: 'transparent' },
          ticks: { color: '#9AAABE', font: { family: 'DM Mono', size: 10 }, callback: v => formatShort(v) }
        }
      }
    }
  });
}

function updateChart(loan, depositAmount, depRate) {
  if (!STATE.chart) return;
  const maxMonths = loan.settleMonths;
  const contractMonths = loan.months;
  const depMonths = parseInt(document.getElementById('dep-months').value) || 1;
  const r = (loan.annualRate / 100) / 12;
  const monthlyPrincipal = loan.principal / contractMonths;

  const labels = [], depData = [], loanData = [], settleData = [];

  const tiers = [];
  document.querySelectorAll('.tier-block').forEach(block => {
    const amtInput = block.querySelector('.tier-amount-input');
    const rateInput = block.querySelector('.tier-rate-input');
    const monthsInput = block.querySelector('.tier-months-input');
    if (amtInput && rateInput && monthsInput) {
      const amt = parseInt(amtInput.getAttribute('data-raw')) || parseVNInput(amtInput.value) || 0;
      const rate = parseFloat(rateInput.value) || 0;
      const months = parseInt(monthsInput.value) || 0;
      tiers.push({ amt, rate, months });
    }
  });

  for (let m = 0; m <= maxMonths; m++) {
    labels.push(m);
    const validDepM = Math.min(m, depMonths);
    let mDepInterest = depositAmount * (depRate / 100) * (validDepM / 12);
    tiers.forEach(t => {
      if (t.amt > 0 && t.rate > 0 && t.months > 0) {
        const validM = Math.min(m, t.months);
        mDepInterest += t.amt * (t.rate / 100) * (validM / 12);
      }
    });
    depData.push(mDepInterest);

    let cumInterest = 0;
    if (STATE.loanMode === 'flat') {
      cumInterest = loan.monthlyInterestCost * m;
    } else {
      for (let i = 1; i <= m; i++) {
        const openBal = loan.principal - monthlyPrincipal * (i - 1);
        cumInterest += openBal * r;
      }
    }
    loanData.push(cumInterest);
    settleData.push(m === maxMonths ? mDepInterest : null);
  }

  STATE.chart.data.labels = labels;
  STATE.chart.data.datasets[0].data = depData;
  STATE.chart.data.datasets[1].data = loanData;
  STATE.chart.data.datasets[2].data = settleData;
  STATE.chart.update();
}

// ── MAIN ORCHESTRATOR ────────────────────────────────

function calcAll() {
  const depPrincipal = getMoneyRaw('dep-amount');
  const depRate = parseFloat(document.getElementById('dep-rate').value) || 0;
  const depMonths = parseInt(document.getElementById('dep-months').value) || 1;
  const loanPrincipal = getMoneyRaw('loan-amount');
  const loanRate = parseFloat(document.getElementById('loan-rate').value) || 0;
  const loanContractMths = parseInt(document.getElementById('loan-months').value) || 240;
  const loanSettleMths = parseInt(document.getElementById('loan-settle').value) || 12;

  const dep = calcDeposit(depPrincipal, depRate, depMonths);
  const loan = STATE.loanMode === 'flat'
    ? calcLoanFlat(loanPrincipal, loanRate, loanContractMths, loanSettleMths)
    : calcLoanReducing(loanPrincipal, loanRate, loanContractMths, loanSettleMths);

  const tiers = calcTiers();
  dep.totalInterest = tiers.totalInterest;
  dep.totalMonthly = tiers.totalMonthly;
  dep.totalPrincipal = tiers.totalPrincipal;

  renderDepositResult(dep);
  renderLoanResult(loan);
  renderKPIs(dep, loan);
  renderBreakeven(dep, loan);
  renderCompareCards(dep, loan);
  renderTrafficLight(dep, loan);
  renderScenarios(dep);

  if (STATE.chart) updateChart(loan, depPrincipal, depRate);

  // Mobile sticky bar
  const settleN = loan.settleMonths;
  const depositInterestForLoan = depPrincipal * (depRate / 100) * (settleN / 12);
  const netProfit = depositInterestForLoan - loan.totalInterest;
  const stickyVal = document.getElementById('sticky-net');
  if (stickyVal) {
    stickyVal.textContent = formatVND(netProfit);
    stickyVal.style.color = netProfit >= 0 ? '#fff' : '#ff8080';
  }
}

// ── CLOCK ─────────────────────────────────────────────

function startClock() {
  const clockEl = document.getElementById('topbar-clock');
  function tick() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    if (clockEl) clockEl.textContent = h + ':' + m + ':' + s;
  }
  tick();
  setInterval(tick, 1000);
}

// ── UTILITY ───────────────────────────────────────────

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── PHÂN TẦNG TIẾT KIỆM ─────────────────────────────

function handleTierInput(el) {
  const raw = el.value.replace(/[^0-9]/g, '');
  const parsed = parseInt(raw) || 0;
  el.setAttribute('data-raw', parsed);
  el.value = raw === '' ? '' : parsed.toLocaleString('vi-VN');
  calcAll();
}

let tierCount = 0;

function addTier() {
  tierCount++;
  const container = document.getElementById('tier-container');
  const tierBlock = document.createElement('div');
  tierBlock.className = 'tier-block';
  tierBlock.id = `tier-block-${tierCount}`;
  tierBlock.innerHTML = `
    <div class="tier-block-header">
      <span class="tier-block-label tier-label-1">Tầng ${tierCount}</span>
      <button onclick="removeTier(${tierCount})" style="background:transparent;border:none;color:var(--red);cursor:pointer;font-size:14px;line-height:1;">
        <i class="ti ti-trash"></i>
      </button>
    </div>
    <div class="tier-block-inputs">
      <div class="tier-field">
        <label>Số tiền</label>
        <div class="tier-input-row">
          <input type="text" id="t${tierCount}-amount" class="tier-input tier-amount-input" placeholder="0" oninput="handleTierInput(this)" data-raw="0">
          <span class="input-unit">đ</span>
        </div>
      </div>
      <div class="tier-field">
        <label>Lãi (%/năm)</label>
        <input type="number" id="t${tierCount}-rate" class="tier-input tier-rate-input" placeholder="0" step="0.1" min="0" max="30" oninput="calcAll()">
      </div>
      <div class="tier-field">
        <label>Kỳ hạn (th)</label>
        <input type="number" id="t${tierCount}-months" class="tier-input tier-months-input" placeholder="0" step="1" min="1" max="360" oninput="calcAll()">
      </div>
    </div>
  `;
  container.appendChild(tierBlock);
  updateTierIndexes();
  calcAll();
}

function removeTier(id) {
  const block = document.getElementById(`tier-block-${id}`);
  if (block) { block.remove(); updateTierIndexes(); calcAll(); }
}

function updateTierIndexes() {
  document.querySelectorAll('#tier-container .tier-block').forEach((block, index) => {
    const label = block.querySelector('.tier-block-label');
    if (label) label.textContent = `Tầng ${index + 1}`;
  });
}

function calcTiers() {
  const mainPrincipal = getMoneyRaw('dep-amount');
  const mainRate = parseFloat(document.getElementById('dep-rate').value) || 0;
  const mainMonths = parseInt(document.getElementById('dep-months').value) || 1;
  const mainInterest = mainPrincipal * (mainRate / 100) * (mainMonths / 12);
  const mainMonthlyInterest = mainMonths > 0 ? mainInterest / mainMonths : 0;

  let tierPrincipal = 0, tierInterest = 0, tierMonthlyInterest = 0;

  document.querySelectorAll('.tier-block').forEach(block => {
    const amtInput = block.querySelector('.tier-amount-input');
    const rateInput = block.querySelector('.tier-rate-input');
    const monthsInput = block.querySelector('.tier-months-input');
    if (amtInput) {
      const amt = parseInt(amtInput.getAttribute('data-raw')) || parseVNInput(amtInput.value) || 0;
      const rate = parseFloat(rateInput.value) || 0;
      const months = parseInt(monthsInput.value) || 0;
      tierPrincipal += amt;
      if (amt > 0 && rate > 0 && months > 0) {
        const tInt = amt * (rate / 100) * (months / 12);
        tierInterest += tInt;
        tierMonthlyInterest += tInt / months;
      }
    }
  });

  const totalPrincipal = mainPrincipal + tierPrincipal;
  const totalInterest = mainInterest + tierInterest;
  const totalMonthly = mainMonthlyInterest + tierMonthlyInterest;
  const totalReceive = totalPrincipal + totalInterest;

  setText('tier-total-principal', formatVND(totalPrincipal));
  setText('tier-total-interest', formatVND(totalInterest));
  setText('tier-total-monthly', formatVND(totalMonthly));
  setText('tier-total-receive', formatVND(totalReceive));

  return { totalPrincipal, totalInterest, totalMonthly, totalReceive };
}

// ── INIT ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Default loan (đang active)
  const loanEl = document.getElementById('loan-amount');
  if (loanEl) {
    loanEl.value = (20_000_000_000).toLocaleString('vi-VN');
    loanEl.setAttribute('data-raw', '20000000000');
  }

  // Default deposit
  const depEl = document.getElementById('dep-amount');
  if (depEl) {
    depEl.value = (21_000_000_000).toLocaleString('vi-VN');
    depEl.setAttribute('data-raw', '21000000000');
  }

  initChart();
  calcAll();
  calcTiers();
  startClock();
});