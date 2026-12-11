// The calculator's maths. Plain functions with no DOM access, so they can be
// unit-tested in Node and reused by the page and the PDF.
//
// How the money flows (the assumptions are spelled out on the page too):
//   1. Investors commit the "amount raised".
//   2. SPV costs (set-up, annual costs for the whole holding period, and
//      per-investor costs) plus any upfront fee are taken out of that amount.
//   3. Whatever is left is invested in the company.
//   4. At exit the investment is worth (amount invested x exit multiple).
//   5. Investors get their full commitment back first. The lead's carry is a
//      percentage of the profit above that (no hurdle). If there is no
//      profit, there is no carry.

import * as defaultConfig from './config.js';

export const LIMITS = {
  amountRaised: { min: 1000, max: 1_000_000_000 },
  numInvestors: { min: 1, max: 10_000 },
  carryPct: { min: 0, max: 50 },
  upfrontFeePct: { min: 0, max: 20 },
  exitMultiple: { min: 0, max: 100 },
};

export const DEFAULT_INPUTS = {
  currency: 'GBP',
  jurisdiction: 'UK',
  amountRaised: 250000,
  numInvestors: 20,
  carryPct: 20,
  upfrontFeePct: 0,
  exitMultiple: 3,
};

// Returns a list of human-readable problems with the inputs (empty if fine).
export function validateInputs(inputs, config = defaultConfig) {
  const errors = [];
  if (!['GBP', 'USD'].includes(inputs.currency)) errors.push('Choose GBP or USD.');
  if (!config.JURISDICTIONS[inputs.jurisdiction]) errors.push('Choose UK or US.');

  const labels = {
    amountRaised: 'Amount being raised',
    numInvestors: 'Number of investors',
    carryPct: 'Carry',
    upfrontFeePct: 'Upfront fee',
    exitMultiple: 'Exit multiple',
  };
  for (const [key, { min, max }] of Object.entries(LIMITS)) {
    const value = inputs[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push(`${labels[key]} must be a number.`);
    } else if (value < min || value > max) {
      errors.push(`${labels[key]} must be between ${min.toLocaleString('en-GB')} and ${max.toLocaleString('en-GB')}.`);
    }
  }
  if (Number.isFinite(inputs.numInvestors) && !Number.isInteger(inputs.numInvestors)) {
    errors.push('Number of investors must be a whole number.');
  }
  return errors;
}

// Multiplier that turns an amount in `from` currency into `to` currency.
function fxRate(from, to, config) {
  if (from === to) return 1;
  if (from === 'GBP' && to === 'USD') return config.FX_GBP_TO_USD;
  if (from === 'USD' && to === 'GBP') return 1 / config.FX_GBP_TO_USD;
  throw new Error(`No exchange rate for ${from} to ${to}`);
}

function sumAmounts(items) {
  return items.reduce((total, item) => total + item.amount, 0);
}

export function calculate(inputs, config = defaultConfig) {
  const j = config.JURISDICTIONS[inputs.jurisdiction];
  const years = config.HOLDING_PERIOD_YEARS;
  const rate = fxRate(j.homeCurrency, inputs.currency, config);
  const n = inputs.numInvestors;

  // Convert every line item into the chosen currency.
  const convert = (items) => items.map((item) => ({ label: item.label, amount: item.amount * rate }));
  const oneOff = convert(j.oneOffCosts);
  const annual = convert(j.annualCosts);
  const perInvestorOneOff = convert(j.perInvestorOneOff);
  const perInvestorAnnual = convert(j.perInvestorAnnual);

  // Each cost line, expanded to its total over the life of the SPV.
  const costLines = [
    ...oneOff.map((c) => ({ ...c, basis: 'one-off', total: c.amount })),
    ...annual.map((c) => ({ ...c, basis: `per year × ${years} years`, total: c.amount * years })),
    ...perInvestorOneOff.map((c) => ({ ...c, basis: `per investor × ${n}`, total: c.amount * n })),
    ...perInvestorAnnual.map((c) => ({ ...c, basis: `per investor per year × ${n} × ${years} years`, total: c.amount * n * years })),
  ];

  const setupCosts = sumAmounts(oneOff);
  const annualCostsTotal = sumAmounts(annual) * years;
  const perInvestorCostsTotal = sumAmounts(perInvestorOneOff) * n + sumAmounts(perInvestorAnnual) * n * years;
  const spvCostsTotal = setupCosts + annualCostsTotal + perInvestorCostsTotal;

  const upfrontFee = inputs.amountRaised * (inputs.upfrontFeePct / 100);
  const totalDeductions = spvCostsTotal + upfrontFee;
  const amountInvested = Math.max(inputs.amountRaised - totalDeductions, 0);

  // Investors are assumed to commit equal amounts.
  const averageCommitment = inputs.amountRaised / n;
  const costPerInvestor = totalDeductions / n;
  const costPctOfCommitment = (totalDeductions / inputs.amountRaised) * 100;

  // Illustrative exit.
  const exitProceeds = amountInvested * inputs.exitMultiple;
  const profit = exitProceeds - inputs.amountRaised;
  const carry = Math.max(profit, 0) * (inputs.carryPct / 100);
  const investorsTakeHome = exitProceeds - carry;
  const investorsProfit = investorsTakeHome - inputs.amountRaised;
  const investorsNetMultiple = investorsTakeHome / inputs.amountRaised;

  // Timeline: steps run one after another, so add up the week ranges.
  const timeline = j.timeline;
  const totalWeeksMin = timeline.reduce((total, t) => total + t.minWeeks, 0);
  const totalWeeksMax = timeline.reduce((total, t) => total + t.maxWeeks, 0);

  return {
    inputs,
    jurisdictionLabel: j.label,
    holdingPeriodYears: years,
    fxApplied: rate !== 1,
    fxRate: config.FX_GBP_TO_USD,

    costLines,
    setupCosts,
    annualCostsTotal,
    perInvestorCostsTotal,
    spvCostsTotal,
    upfrontFee,
    totalDeductions,
    amountInvested,
    costsExceedRaise: totalDeductions > inputs.amountRaised,

    averageCommitment,
    costPerInvestor,
    spvCostPerInvestor: spvCostsTotal / n,
    upfrontFeePerInvestor: upfrontFee / n,
    costPctOfCommitment,

    exitProceeds,
    profit,
    carry,
    investorsTakeHome,
    investorsProfit,
    investorsNetMultiple,
    takeHomePerInvestor: investorsTakeHome / n,
    leadTotalEarnings: carry + upfrontFee,

    timeline,
    totalWeeksMin,
    totalWeeksMax,

    documents: j.documents,
  };
}

// Formatting helpers shared by the page and the PDF.
export function formatMoney(amount, currency) {
  // en-US for dollars so they show as "$1,000" rather than "US$1,000".
  return new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'en-GB', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatPct(value) {
  return `${value.toLocaleString('en-GB', { maximumFractionDigits: 1 })}%`;
}

export function formatMultiple(value) {
  return `${value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}x`;
}

// Plain-English list of the assumptions behind a result, used on the page
// and in the PDF so both say exactly the same thing.
export function assumptionNotes(r) {
  const notes = [
    'All fee and timeline figures are placeholder assumptions for illustration, not any provider\'s real pricing.',
    `The SPV is assumed to hold the investment for ${r.holdingPeriodYears} years, so annual costs are counted ${r.holdingPeriodYears} times.`,
    'SPV costs and any upfront fee are taken out of the amount raised; the rest is invested in the company.',
    'Investors are assumed to commit equal amounts.',
    'Carry is a share of the profit after investors get their full commitment back. No hurdle rate, and no carry if there is no profit.',
    'Taxes, deal-specific legal costs and the effect of dilution in later rounds are not included.',
  ];
  if (r.fxApplied) {
    notes.push(`Costs are converted at an assumed rate of £1 = $${r.fxRate}.`);
  }
  return notes;
}
