// Vercel serverless function: POST /api/lead
//
// Checks the lead form, then saves it to the Supabase "leads" table using the
// Supabase REST API. The secret key stays on the server and is never sent to
// the browser.
//
// Needs two environment variables (see README):
//   SUPABASE_URL          e.g. https://abcdefgh.supabase.co
//   SUPABASE_SECRET_KEY   the project's secret key (or legacy service_role key)

import { validateInputs } from '../js/calculator.js';
import { CONSENT_TEXT } from '../js/config.js';

const ROLES = ['syndicate_lead', 'fund_manager', 'vc', 'other'];
const DEAL_TIMINGS = ['lt_1m', '1_3m', '3_6m', 'not_sure'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trims a value to a short string, or null if empty.
function cleanText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed === '' ? null : trimmed;
}

// Turns the request body into a row for the table, or returns { error }.
export function buildLeadRow(body) {
  if (!body || typeof body !== 'object') return { error: 'Invalid request.' };

  const name = cleanText(body.name, 200);
  const email = cleanText(body.email, 320);
  if (!name) return { error: 'Please enter your name.' };
  if (!email || !EMAIL_PATTERN.test(email)) return { error: 'Please enter a valid email address.' };
  if (!ROLES.includes(body.role)) return { error: 'Please choose your role.' };
  if (!DEAL_TIMINGS.includes(body.dealTiming)) return { error: 'Please choose when you are planning your next deal.' };
  if (body.consent !== true) return { error: 'Consent is needed to store your details.' };

  const inputs = body.inputs || {};
  if (validateInputs(inputs).length > 0) return { error: 'The calculator inputs are not valid.' };

  const utm = body.utm || {};

  return {
    row: {
      name,
      email: email.toLowerCase(),
      role: body.role,
      deal_timing: body.dealTiming,
      consent: true,
      consent_text: CONSENT_TEXT,
      currency: inputs.currency,
      jurisdiction: inputs.jurisdiction,
      amount_raised: inputs.amountRaised,
      num_investors: inputs.numInvestors,
      carry_pct: inputs.carryPct,
      upfront_fee_pct: inputs.upfrontFeePct,
      exit_multiple: inputs.exitMultiple,
      utm_source: cleanText(utm.utm_source, 200),
      utm_medium: cleanText(utm.utm_medium, 200),
      utm_campaign: cleanText(utm.utm_campaign, 200),
    },
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const body = req.body;

  // Honeypot: a hidden field people never see. If it's filled in, it's
  // almost certainly a bot. Pretend it worked and save nothing.
  if (body && typeof body.website === 'string' && body.website.trim() !== '') {
    return res.status(200).json({ ok: true });
  }

  const { row, error } = buildLeadRow(body);
  if (error) return res.status(400).json({ error });

  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    console.error('SUPABASE_URL or SUPABASE_SECRET_KEY is not set.');
    return res.status(500).json({ error: 'The server is not set up yet. Please try again later.' });
  }

  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SECRET_KEY,
    Prefer: 'return=minimal',
  };
  // Legacy service_role keys are JWTs (start with "eyJ") and also need to be
  // sent as a Bearer token. Newer "sb_secret_..." keys only need the apikey.
  if (SUPABASE_SECRET_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_SECRET_KEY}`;
  }

  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/leads`, {
      method: 'POST',
      headers,
      body: JSON.stringify(row),
    });
    if (!response.ok) {
      console.error('Supabase insert failed:', response.status, await response.text());
      return res.status(502).json({ error: 'Could not save your details. Please try again.' });
    }
  } catch (err) {
    console.error('Supabase request error:', err);
    return res.status(502).json({ error: 'Could not save your details. Please try again.' });
  }

  return res.status(200).json({ ok: true });
}
