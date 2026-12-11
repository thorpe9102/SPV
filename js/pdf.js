// Builds the downloadable PDF with jsPDF (loaded from /vendor by index.html).
// Simple text layout on A4: headings, two-column rows and bullet lists.

import { assumptionNotes, formatMoney, formatPct, formatMultiple } from './calculator.js';

const PAGE_HEIGHT = 297;
const MARGIN = 18;
const WIDTH = 210 - MARGIN * 2;
const VALUE_X = 210 - MARGIN; // right edge, for right-aligned numbers

// The built-in PDF fonts only cover basic Latin characters, so swap out
// any that they can't draw.
function safe(text) {
  return String(text).replaceAll('−', '-').replaceAll('×', 'x');
}

export function buildPdf(r, jsPDF) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const c = r.inputs.currency;
  const money = (v) => formatMoney(v, c);
  const m = formatMultiple(r.inputs.exitMultiple);
  let y = MARGIN;

  function ensureSpace(needed) {
    if (y + needed > PAGE_HEIGHT - MARGIN) {
      doc.addPage();
      y = MARGIN;
    }
  }

  function text(str, { size = 10, bold = false, color = 20, gap = 1.5 } = {}) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...[].concat(color)); // a grey level or [r, g, b]
    const lines = doc.splitTextToSize(safe(str), WIDTH);
    const lineHeight = size * 0.45;
    ensureSpace(lines.length * lineHeight);
    doc.text(lines, MARGIN, y + lineHeight * 0.8);
    y += lines.length * lineHeight + gap;
  }

  function heading(str) {
    y += 4;
    ensureSpace(14);
    text(str, { size: 13, bold: true, gap: 2 });
  }

  function row(label, value, { bold = false, basis = '' } = {}) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(10);
    const labelLines = doc.splitTextToSize(safe(label), WIDTH - 40);
    const basisLines = basis ? doc.splitTextToSize(safe(basis), WIDTH - 40) : [];
    const height = labelLines.length * 4.5 + basisLines.length * 3.8 + 2;
    ensureSpace(height);

    doc.setTextColor(20);
    doc.text(labelLines, MARGIN, y + 3.6);
    doc.text(safe(value), VALUE_X, y + 3.6, { align: 'right' });
    if (basisLines.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(110);
      doc.text(basisLines, MARGIN, y + 3.6 + labelLines.length * 4.5);
    }
    y += height;
    doc.setDrawColor(225);
    doc.line(MARGIN, y - 0.8, VALUE_X, y - 0.8);
  }

  function bullets(items, marker = '-') {
    for (const item of items) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(20);
      const lines = doc.splitTextToSize(safe(item), WIDTH - 8);
      ensureSpace(lines.length * 4.5 + 1);
      doc.text(marker, MARGIN, y + 3.6);
      doc.text(lines, MARGIN + 8, y + 3.6);
      y += lines.length * 4.5 + 1;
    }
  }

  // Title
  text('SPV cost & carry estimate', { size: 20, bold: true, gap: 2 });
  text(
    `${r.jurisdictionLabel} SPV | ${money(r.inputs.amountRaised)} raised from ${r.inputs.numInvestors} investors | ` +
      `${formatPct(r.inputs.carryPct)} carry | ${formatPct(r.inputs.upfrontFeePct)} upfront fee | ${m} illustrative exit`,
    { size: 10, color: 90 }
  );
  text(`Prepared ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, { size: 9, color: 110 });
  text('Estimates only, for illustration. Not financial, legal or tax advice.', { size: 10, bold: true, color: [140, 90, 0] });

  heading('1. Cost of setting up and running the SPV');
  for (const line of r.costLines) {
    row(line.label, money(line.total), { basis: `${money(line.amount)} ${line.basis}` });
  }
  row('Total SPV costs', money(r.spvCostsTotal), { bold: true });

  heading('2. Cost per investor');
  row('Average commitment per investor', money(r.averageCommitment));
  row('Share of SPV costs', money(r.spvCostPerInvestor));
  row(`Upfront fee (${formatPct(r.inputs.upfrontFeePct)})`, money(r.upfrontFeePerInvestor));
  row('All-in cost per investor', money(r.costPerInvestor), { bold: true });
  row('As a % of their commitment', formatPct(r.costPctOfCommitment));

  heading(`3. Illustrative outcome at ${m}`);
  row('Amount raised', money(r.inputs.amountRaised));
  row('Less SPV costs and upfront fee', `-${money(r.totalDeductions)}`);
  row('Invested in the company', money(r.amountInvested));
  row(`Exit proceeds (${m})`, money(r.exitProceeds));
  row('Profit above commitments', money(r.profit));
  row(`Your carry (${formatPct(r.inputs.carryPct)} of profit)`, money(r.carry));
  row('Investors take home', money(r.investorsTakeHome), { bold: true });
  row("Investors' net profit", money(r.investorsProfit));
  row("Investors' net multiple", formatMultiple(r.investorsNetMultiple));
  row('Take-home per investor (average)', money(r.takeHomePerInvestor));
  row('Your total earnings (carry + upfront fee)', money(r.leadTotalEarnings));

  heading(`4. Rough timeline to close: ${r.totalWeeksMin}–${r.totalWeeksMax} weeks`);
  r.timeline.forEach((t, i) => {
    const weeks = t.minWeeks === t.maxWeeks ? `${t.minWeeks}` : `${t.minWeeks}–${t.maxWeeks}`;
    bullets([`${t.step} (${weeks} week${t.maxWeeks > 1 ? 's' : ''})`], `${i + 1}.`);
  });

  heading('5. Documents typically needed');
  bullets(r.documents, '[  ]');

  heading('Assumptions');
  bullets(assumptionNotes(r));

  y += 4;
  text('Built by Archie Thorpe as a concept.', { size: 9, color: 110 });

  return doc;
}

export function downloadPdf(result) {
  if (!window.jspdf) {
    alert('The PDF tool is still loading. Please try again in a moment.');
    return;
  }
  buildPdf(result, window.jspdf.jsPDF).save('spv-cost-and-carry-estimate.pdf');
}
