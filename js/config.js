// =============================================================================
// CONFIG: every assumption the calculator uses lives in this one file.
//
// IMPORTANT: The figures below are rough PLACEHOLDERS for illustration only.
// They are NOT any provider's real pricing. Check each one marked
// "PLACEHOLDER – VERIFY" before relying on it.
//
// Each jurisdiction's money figures are in its own home currency
// (UK in GBP, US in USD). If the user picks the other currency, the
// calculator converts using FX_GBP_TO_USD below.
// =============================================================================


// -----------------------------------------------------------------------------
// Site settings (not fee assumptions)
// -----------------------------------------------------------------------------

// Shown in the privacy note so people know where to send data requests.
// TODO: replace with your real contact email before going live.
export const CONTACT_EMAIL = 'hello@example.com';

// The exact consent wording. It is stored with each lead as a record of what
// the person agreed to, so if you change it, older leads keep the old text.
export const CONSENT_TEXT =
  'I agree to Archie Thorpe storing my details to send me this breakdown and contact me about it.';


// -----------------------------------------------------------------------------
// General assumptions
// -----------------------------------------------------------------------------

// How many years the SPV is assumed to hold the investment before exit.
// Annual costs are multiplied by this. PLACEHOLDER – VERIFY
export const HOLDING_PERIOD_YEARS = 5;

// Exchange rate used when the chosen currency differs from the jurisdiction's
// home currency: 1 GBP = this many USD. PLACEHOLDER – VERIFY
export const FX_GBP_TO_USD = 1.27;


// -----------------------------------------------------------------------------
// Jurisdiction-specific assumptions
//
// Every cost is a list of { label, amount } line items so the full breakdown
// can show each one. Add, remove or rename lines freely: the calculator just
// adds them up.
//
//   oneOffCosts        paid once, when the SPV is set up
//   annualCosts        paid every year the SPV is held
//   perInvestorOneOff  paid once per investor (e.g. onboarding checks)
//   perInvestorAnnual  paid per investor, every year
//   timeline           steps from setting up the SPV to closing the deal,
//                      in order, with a min-max number of weeks each
//   documents          the checklist of documents typically needed
// -----------------------------------------------------------------------------

export const JURISDICTIONS = {

  UK: {
    label: 'United Kingdom',
    homeCurrency: 'GBP',

    oneOffCosts: [
      { label: 'SPV formation and constitutional documents', amount: 1500 }, // PLACEHOLDER – VERIFY
      { label: 'Deal legal documents (subscription agreement, investor terms)', amount: 2000 }, // PLACEHOLDER – VERIFY
    ],

    annualCosts: [
      { label: 'Accounts, tax return and Companies House filings', amount: 1200 }, // PLACEHOLDER – VERIFY
      { label: 'Administration, registered office and bank account', amount: 600 }, // PLACEHOLDER – VERIFY
    ],

    perInvestorOneOff: [
      { label: 'KYC/AML check', amount: 30 }, // PLACEHOLDER – VERIFY
    ],

    perInvestorAnnual: [
      { label: 'Investor reporting', amount: 20 }, // PLACEHOLDER – VERIFY
    ],

    timeline: [
      { step: 'Agree headline terms and term sheet with the company', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Write the investor memo and open the deal to your syndicate', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Set up the SPV and prepare its documents', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Onboard investors: KYC/AML checks and signed subscription agreements', minWeeks: 1, maxWeeks: 3 }, // PLACEHOLDER – VERIFY
      { step: 'Collect investor funds into the SPV bank account', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Complete the investment and issue shares to the SPV', minWeeks: 1, maxWeeks: 1 }, // PLACEHOLDER – VERIFY
    ],

    documents: [
      'Term sheet agreed with the company',
      'Investor memo (deal summary, risks, terms)',
      'SPV constitutional documents (e.g. articles of association or nominee/LP agreement)',
      'Companies House incorporation documents',
      'Subscription agreement signed by each investor',
      'KYC/AML checks for each investor',
      'Investor self-certification (high net worth or sophisticated investor statement)',
      'SEIS/EIS advance assurance, if the deal relies on tax relief',
      'Investment agreement / shareholders\' agreement with the company',
      'SPV bank account and proof of funds received',
    ],
  },

  US: {
    label: 'United States',
    homeCurrency: 'USD',

    oneOffCosts: [
      { label: 'Delaware LLC formation, EIN and registered agent (year 1)', amount: 1500 }, // PLACEHOLDER – VERIFY
      { label: 'Deal legal documents (operating agreement, subscription agreement)', amount: 3000 }, // PLACEHOLDER – VERIFY
      { label: 'Form D and state "blue sky" filings', amount: 1000 }, // PLACEHOLDER – VERIFY
    ],

    annualCosts: [
      { label: 'Tax return (Form 1065) and accounting', amount: 2000 }, // PLACEHOLDER – VERIFY
      { label: 'Delaware franchise tax and registered agent', amount: 600 }, // PLACEHOLDER – VERIFY
    ],

    perInvestorOneOff: [
      { label: 'KYC/AML and accredited investor check', amount: 40 }, // PLACEHOLDER – VERIFY
    ],

    perInvestorAnnual: [
      { label: 'Schedule K-1 tax form', amount: 25 }, // PLACEHOLDER – VERIFY
    ],

    timeline: [
      { step: 'Agree headline terms and term sheet with the company', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Write the investor memo and open the deal to your syndicate', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Form the LLC, get an EIN and open a bank account', minWeeks: 1, maxWeeks: 3 }, // PLACEHOLDER – VERIFY
      { step: 'Onboard investors: KYC/AML, accreditation and signed subscription agreements', minWeeks: 1, maxWeeks: 3 }, // PLACEHOLDER – VERIFY
      { step: 'Collect investor funds into the SPV bank account', minWeeks: 1, maxWeeks: 2 }, // PLACEHOLDER – VERIFY
      { step: 'Close the investment; file Form D within 15 days of the first sale', minWeeks: 1, maxWeeks: 1 }, // PLACEHOLDER – VERIFY
    ],

    documents: [
      'Term sheet agreed with the company',
      'Investor memo (deal summary, risks, terms)',
      'SPV constitutional documents (Delaware certificate of formation and LLC operating agreement)',
      'EIN confirmation from the IRS',
      'Subscription agreement signed by each investor',
      'KYC/AML checks for each investor',
      'Accredited investor verification for each investor',
      'Form W-9 (US investors) or W-8BEN (non-US investors)',
      'Form D filed with the SEC, plus any state notice filings',
      'SPV bank account and proof of funds received',
    ],
  },
};
