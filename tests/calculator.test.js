// Run with: npm test
// Uses a small fixed test config so the expected numbers don't change when
// the placeholder figures in js/config.js are updated.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, validateInputs, formatMoney, DEFAULT_INPUTS } from '../js/calculator.js';
import * as realConfig from '../js/config.js';

const testConfig = {
  HOLDING_PERIOD_YEARS: 5,
  FX_GBP_TO_USD: 1.25,
  JURISDICTIONS: {
    UK: {
      label: 'United Kingdom',
      homeCurrency: 'GBP',
      oneOffCosts: [{ label: 'Set-up', amount: 3000 }],
      annualCosts: [{ label: 'Admin', amount: 1000 }],
      perInvestorOneOff: [{ label: 'KYC', amount: 50 }],
      perInvestorAnnual: [{ label: 'Reporting', amount: 10 }],
      timeline: [
        { step: 'A', minWeeks: 1, maxWeeks: 2 },
        { step: 'B', minWeeks: 2, maxWeeks: 4 },
      ],
      documents: ['Doc'],
    },
  },
};

const baseInputs = {
  currency: 'GBP',
  jurisdiction: 'UK',
  amountRaised: 100000,
  numInvestors: 10,
  carryPct: 20,
  upfrontFeePct: 0,
  exitMultiple: 3,
};

test('adds up set-up, annual and per-investor costs', () => {
  const r = calculate(baseInputs, testConfig);
  assert.equal(r.setupCosts, 3000);
  assert.equal(r.annualCostsTotal, 5000); // 1000 x 5 years
  assert.equal(r.perInvestorCostsTotal, 1000); // 50 x 10 + 10 x 10 x 5
  assert.equal(r.spvCostsTotal, 9000);
  assert.equal(r.costLines.length, 4);
  assert.equal(r.costLines.reduce((t, c) => t + c.total, 0), 9000);
});

test('cost per investor in money and as a % of commitment', () => {
  const r = calculate(baseInputs, testConfig);
  assert.equal(r.costPerInvestor, 900);
  assert.equal(r.averageCommitment, 10000);
  assert.equal(r.costPctOfCommitment, 9);
});

test('upfront fee is taken from the raise and counted as a cost', () => {
  const r = calculate({ ...baseInputs, upfrontFeePct: 2 }, testConfig);
  assert.equal(r.upfrontFee, 2000);
  assert.equal(r.totalDeductions, 11000);
  assert.equal(r.amountInvested, 89000);
  assert.equal(r.costPerInvestor, 1100);
  assert.equal(r.leadTotalEarnings, r.carry + 2000);
});

test('exit scenario: carry is charged only on profit above commitments', () => {
  const r = calculate(baseInputs, testConfig);
  assert.equal(r.amountInvested, 91000);
  assert.equal(r.exitProceeds, 273000);
  assert.equal(r.profit, 173000);
  assert.equal(r.carry, 34600);
  assert.equal(r.investorsTakeHome, 238400);
  assert.equal(r.investorsProfit, 138400);
  assert.equal(r.investorsNetMultiple, 2.384);
});

test('no carry when the exit loses money', () => {
  const r = calculate({ ...baseInputs, exitMultiple: 1 }, testConfig);
  assert.ok(r.profit < 0);
  assert.equal(r.carry, 0);
  assert.equal(r.investorsTakeHome, r.exitProceeds);
});

test('converts costs when currency differs from the jurisdiction', () => {
  const r = calculate({ ...baseInputs, currency: 'USD' }, testConfig);
  assert.equal(r.setupCosts, 3750); // 3000 GBP x 1.25
  assert.equal(r.spvCostsTotal, 11250);
  assert.equal(r.fxApplied, true);
});

test('amount invested never goes below zero', () => {
  const r = calculate({ ...baseInputs, amountRaised: 5000 }, testConfig);
  assert.equal(r.amountInvested, 0);
  assert.equal(r.costsExceedRaise, true);
  assert.equal(r.carry, 0);
});

test('timeline totals add up the steps', () => {
  const r = calculate(baseInputs, testConfig);
  assert.equal(r.totalWeeksMin, 3);
  assert.equal(r.totalWeeksMax, 6);
});

test('validation catches bad inputs', () => {
  assert.deepEqual(validateInputs(baseInputs, testConfig), []);
  assert.equal(validateInputs({ ...baseInputs, numInvestors: 2.5 }, testConfig).length, 1);
  assert.equal(validateInputs({ ...baseInputs, carryPct: 80 }, testConfig).length, 1);
  assert.equal(validateInputs({ ...baseInputs, amountRaised: NaN }, testConfig).length, 1);
  assert.equal(validateInputs({ ...baseInputs, jurisdiction: 'FR' }, testConfig).length, 1);
});

test('real config: both jurisdictions calculate with the default inputs', () => {
  for (const jurisdiction of ['UK', 'US']) {
    for (const currency of ['GBP', 'USD']) {
      const inputs = { ...DEFAULT_INPUTS, jurisdiction, currency };
      assert.deepEqual(validateInputs(inputs, realConfig), []);
      const r = calculate(inputs, realConfig);
      assert.ok(r.spvCostsTotal > 0);
      assert.ok(r.timeline.length > 0);
      assert.ok(r.documents.length > 0);
    }
  }
});

test('money formatting', () => {
  assert.equal(formatMoney(250000, 'GBP'), '£250,000');
  assert.equal(formatMoney(1234.6, 'USD'), '$1,235');
});
