// Tests the /api/lead function against a fake Supabase server running locally.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import handler from '../api/lead.js';

let fakeSupabase;
let received = [];

before(async () => {
  fakeSupabase = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    received.push({ url: req.url, headers: req.headers, body: JSON.parse(raw) });
    res.statusCode = 201;
    res.end();
  });
  await new Promise((resolve) => fakeSupabase.listen(0, resolve));
  process.env.SUPABASE_URL = `http://localhost:${fakeSupabase.address().port}`;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
});

after(() => fakeSupabase.close());

// Calls the handler with a fake Vercel request/response.
async function call(body, method = 'POST') {
  const result = { status: null, json: null };
  const res = {
    setHeader() {},
    status(code) { result.status = code; return res; },
    json(data) { result.json = data; return res; },
  };
  await handler({ method, body }, res);
  return result;
}

const validBody = {
  name: '  Test Person ',
  email: 'Test@Example.com',
  role: 'syndicate_lead',
  dealTiming: '1_3m',
  consent: true,
  website: '',
  inputs: {
    currency: 'GBP', jurisdiction: 'UK', amountRaised: 250000, numInvestors: 20,
    carryPct: 20, upfrontFeePct: 0, exitMultiple: 3,
  },
  utm: { utm_source: 'linkedin', utm_medium: 'social', utm_campaign: null },
};

test('saves a valid lead to Supabase with the right columns', async () => {
  received = [];
  const r = await call(validBody);
  assert.equal(r.status, 200);
  assert.equal(received.length, 1);
  assert.equal(received[0].url, '/rest/v1/leads');
  assert.equal(received[0].headers.apikey, 'sb_secret_test');
  assert.equal(received[0].headers.authorization, undefined);
  const row = received[0].body;
  assert.equal(row.name, 'Test Person');
  assert.equal(row.email, 'test@example.com');
  assert.equal(row.deal_timing, '1_3m');
  assert.equal(row.amount_raised, 250000);
  assert.equal(row.utm_source, 'linkedin');
  assert.equal(row.utm_campaign, null);
  assert.ok(row.consent_text.length > 0);
});

test('rejects a lead without consent', async () => {
  received = [];
  const r = await call({ ...validBody, consent: false });
  assert.equal(r.status, 400);
  assert.equal(received.length, 0);
});

test('rejects bad email, role or inputs', async () => {
  assert.equal((await call({ ...validBody, email: 'nope' })).status, 400);
  assert.equal((await call({ ...validBody, role: 'admin' })).status, 400);
  assert.equal((await call({ ...validBody, inputs: { ...validBody.inputs, carryPct: 99 } })).status, 400);
});

test('honeypot: pretends to succeed but saves nothing', async () => {
  received = [];
  const r = await call({ ...validBody, website: 'http://spam.example' });
  assert.equal(r.status, 200);
  assert.equal(received.length, 0);
});

test('only accepts POST', async () => {
  assert.equal((await call(null, 'GET')).status, 405);
});
