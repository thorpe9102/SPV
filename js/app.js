// Wires the page together: reads the inputs, shows the summary, handles the
// lead form, then shows the full breakdown and the PDF download.

import { CONSENT_TEXT, CONTACT_EMAIL } from './config.js';
import {
  calculate,
  validateInputs,
  assumptionNotes,
  formatMoney,
  formatPct,
  formatMultiple,
} from './calculator.js';
import { downloadPdf } from './pdf.js';

const calcForm = document.getElementById('calc-form');
const leadForm = document.getElementById('lead-form');
const summaryEl = document.getElementById('summary');
const summaryNoteEl = document.getElementById('summary-note');
const calcErrorsEl = document.getElementById('calc-errors');
const leadErrorsEl = document.getElementById('lead-errors');
const gateEl = document.getElementById('gate');
const fullEl = document.getElementById('full');
const breakdownEl = document.getElementById('breakdown');

// Remembers on this device that the form was filled in, so a page refresh
// doesn't lock the breakdown again.
const UNLOCK_KEY = 'spv-calc-unlocked';
const UTM_KEY = 'spv-calc-utm';

let latestResult = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function readInputs() {
  const data = new FormData(calcForm);
  const number = (name) => {
    const raw = String(data.get(name) ?? '').trim();
    return raw === '' ? NaN : Number(raw);
  };
  const upfront = String(data.get('upfrontFeePct') ?? '').trim();
  return {
    currency: data.get('currency'),
    jurisdiction: data.get('jurisdiction'),
    amountRaised: number('amountRaised'),
    numInvestors: number('numInvestors'),
    carryPct: number('carryPct'),
    upfrontFeePct: upfront === '' ? 0 : Number(upfront), // optional, blank means 0
    exitMultiple: number('exitMultiple'),
  };
}

// UTM tags from the URL. Saved for the browser session so they survive a
// refresh or the URL being tidied up.
function getUtm() {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = {
    utm_source: params.get('utm_source'),
    utm_medium: params.get('utm_medium'),
    utm_campaign: params.get('utm_campaign'),
  };
  if (fromUrl.utm_source || fromUrl.utm_medium || fromUrl.utm_campaign) {
    sessionStorage.setItem(UTM_KEY, JSON.stringify(fromUrl));
    return fromUrl;
  }
  const saved = sessionStorage.getItem(UTM_KEY);
  return saved ? JSON.parse(saved) : { utm_source: null, utm_medium: null, utm_campaign: null };
}

function isUnlocked() {
  return localStorage.getItem(UNLOCK_KEY) === '1';
}

function showErrors(listEl, errors) {
  listEl.innerHTML = errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('');
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function stat(label, value, sub) {
  return `
    <div class="stat">
      <div class="label">${label}</div>
      <div class="value">${value}</div>
      <div class="sub">${sub}</div>
    </div>`;
}

function renderSummary(r) {
  const c = r.inputs.currency;
  const m = formatMultiple(r.inputs.exitMultiple);

  let costSub = `${formatMoney(r.setupCosts, c)} set-up, plus running costs over ${r.holdingPeriodYears} years`;
  if (r.upfrontFee > 0) costSub += `. Plus a ${formatMoney(r.upfrontFee, c)} upfront fee.`;

  summaryEl.innerHTML = [
    stat('Estimated total SPV cost', formatMoney(r.spvCostsTotal, c), costSub),
    stat(
      'All-in cost per investor',
      formatMoney(r.costPerInvestor, c),
      `${formatPct(r.costPctOfCommitment)} of an average ${formatMoney(r.averageCommitment, c)} commitment`
    ),
    stat(
      `Your carry at ${m}`,
      formatMoney(r.carry, c),
      r.carry > 0 ? `${formatPct(r.inputs.carryPct)} of ${formatMoney(r.profit, c)} profit` : 'No profit, so no carry'
    ),
    stat(
      `Investors take home at ${m}`,
      formatMoney(r.investorsTakeHome, c),
      `${formatMultiple(r.investorsNetMultiple)} net on ${formatMoney(r.inputs.amountRaised, c)} committed`
    ),
  ].join('');

  let note = `Typical time from setting up the SPV to closing: ${r.totalWeeksMin}–${r.totalWeeksMax} weeks.`;
  if (r.costsExceedRaise) {
    note = `<span class="notice">Costs are more than the amount raised. Try a bigger raise or fewer investors.</span> ` + note;
  }
  summaryNoteEl.innerHTML = note;
}

function row(label, value, { basis = '', className = '' } = {}) {
  const basisHtml = basis ? `<span class="basis">${escapeHtml(basis)}</span>` : '';
  return `<tr class="${className}"><td>${escapeHtml(label)}${basisHtml}</td><td class="num">${value}</td></tr>`;
}

function renderBreakdown(r) {
  const c = r.inputs.currency;
  const money = (v) => formatMoney(v, c);
  const m = formatMultiple(r.inputs.exitMultiple);

  const costRows = r.costLines
    .map((line) => row(line.label, money(line.total), { basis: `${money(line.amount)} ${line.basis}` }))
    .join('');

  breakdownEl.innerHTML = `
    <p class="muted small">${escapeHtml(r.jurisdictionLabel)} SPV · ${money(r.inputs.amountRaised)} raised from ${r.inputs.numInvestors} investors · ${formatPct(r.inputs.carryPct)} carry · ${formatPct(r.inputs.upfrontFeePct)} upfront fee</p>

    <h3>1. Cost of setting up and running the SPV</h3>
    <table>
      <thead><tr><th>Item</th><th class="num">Total</th></tr></thead>
      <tbody>
        ${costRows}
        ${row('Total SPV costs', money(r.spvCostsTotal), { className: 'total' })}
      </tbody>
    </table>

    <h3>2. Cost per investor</h3>
    <table>
      <tbody>
        ${row('Average commitment per investor', money(r.averageCommitment))}
        ${row('Share of SPV costs', money(r.spvCostPerInvestor))}
        ${row(`Upfront fee (${formatPct(r.inputs.upfrontFeePct)})`, money(r.upfrontFeePerInvestor))}
        ${row('All-in cost per investor', money(r.costPerInvestor), { className: 'total' })}
        ${row('As a % of their commitment', formatPct(r.costPctOfCommitment))}
      </tbody>
    </table>

    <h3>3. Illustrative outcome at ${m}</h3>
    <table>
      <tbody>
        ${row('Amount raised', money(r.inputs.amountRaised))}
        ${row('Less SPV costs and upfront fee', `−${money(r.totalDeductions)}`)}
        ${row('Invested in the company', money(r.amountInvested))}
        ${row(`Exit proceeds (${m})`, money(r.exitProceeds))}
        ${row('Profit above commitments', money(r.profit))}
        ${row(`Your carry (${formatPct(r.inputs.carryPct)} of profit)`, money(r.carry))}
        ${row('Investors take home', money(r.investorsTakeHome), { className: 'total' })}
        ${row('Investors\' net profit', money(r.investorsProfit))}
        ${row('Investors\' net multiple', formatMultiple(r.investorsNetMultiple))}
        ${row('Take-home per investor (average)', money(r.takeHomePerInvestor))}
        ${row('Your total earnings (carry + upfront fee)', money(r.leadTotalEarnings))}
      </tbody>
    </table>

    <h3>4. Rough timeline to close: ${r.totalWeeksMin}–${r.totalWeeksMax} weeks</h3>
    <ol class="timeline">
      ${r.timeline
        .map((t) => `<li>${escapeHtml(t.step)} <span class="weeks">(${t.minWeeks === t.maxWeeks ? t.minWeeks : `${t.minWeeks}–${t.maxWeeks}`} week${t.maxWeeks > 1 ? 's' : ''})</span></li>`)
        .join('')}
    </ol>

    <h3>5. Documents typically needed</h3>
    <ul class="checklist">
      ${r.documents.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
    </ul>

    <h3>Assumptions</h3>
    <ul class="small muted">
      ${assumptionNotes(r).map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
    </ul>
  `;
}

function update() {
  const inputs = readInputs();
  const errors = validateInputs(inputs);
  showErrors(calcErrorsEl, errors);

  if (errors.length > 0) {
    // Leave the last good numbers on screen, but dim them.
    summaryEl.style.opacity = 0.4;
    return;
  }
  summaryEl.style.opacity = 1;

  latestResult = calculate(inputs);
  renderSummary(latestResult);
  if (isUnlocked()) renderBreakdown(latestResult);
}

function unlock() {
  gateEl.hidden = true;
  fullEl.hidden = false;
  if (latestResult) renderBreakdown(latestResult);
}

// ---------------------------------------------------------------------------
// Lead form
// ---------------------------------------------------------------------------

function validateLead(lead) {
  const errors = [];
  if (!lead.name) errors.push('Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) errors.push('Please enter a valid email address.');
  if (!lead.role) errors.push('Please choose your role.');
  if (!lead.dealTiming) errors.push('Please tell us when you are planning your next deal.');
  if (!lead.consent) errors.push('Please tick the consent box so we can store your details.');
  return errors;
}

async function handleLeadSubmit(event) {
  event.preventDefault();
  if (!latestResult) {
    showErrors(leadErrorsEl, ['Please fix the calculator inputs above first.']);
    return;
  }

  const data = new FormData(leadForm);
  const lead = {
    name: String(data.get('name') ?? '').trim(),
    email: String(data.get('email') ?? '').trim(),
    role: data.get('role') ?? '',
    dealTiming: data.get('dealTiming') ?? '',
    consent: data.get('consent') === 'on',
    website: String(data.get('website') ?? ''), // honeypot
  };

  const errors = validateLead(lead);
  showErrors(leadErrorsEl, errors);
  if (errors.length > 0) return;

  const button = leadForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Saving…';

  try {
    const response = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...lead,
        inputs: latestResult.inputs,
        utm: getUtm(),
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'Something went wrong. Please try again.');
    }
    localStorage.setItem(UNLOCK_KEY, '1');
    unlock();
    fullEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    showErrors(leadErrorsEl, [err.message]);
  } finally {
    button.disabled = false;
    button.textContent = 'Show my full breakdown';
  }
}

// ---------------------------------------------------------------------------
// Start up
// ---------------------------------------------------------------------------

document.getElementById('consent-text').textContent = CONSENT_TEXT;
document.getElementById('privacy-note').innerHTML =
  `We use your details only for this, under UK GDPR, and never sell them. To see or delete your data, email <a href="mailto:${escapeHtml(CONTACT_EMAIL)}">${escapeHtml(CONTACT_EMAIL)}</a>.`;

calcForm.addEventListener('input', () => {
  const symbol = calcForm.elements.currency.value === 'USD' ? '$' : '£';
  document.querySelector('[data-currency-symbol]').textContent = symbol;
  update();
});
leadForm.addEventListener('submit', handleLeadSubmit);
document.getElementById('download-pdf').addEventListener('click', () => {
  if (latestResult) downloadPdf(latestResult);
});

getUtm(); // capture UTM tags as soon as the page loads
update();
if (isUnlocked()) unlock();
