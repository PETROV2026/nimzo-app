export const reportPdfStyles = `
@page {
  size: letter;
  margin: 20mm 16mm 18mm;
  @top-left { font: 8.5pt sans-serif; color: #555; }
  @top-center { font: 8.5pt sans-serif; color: #555; }
  @top-right { font: 700 8.5pt sans-serif; color: #1a1a1a; }
  @bottom-left { font: 8.5pt sans-serif; color: #555; }
  @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8.5pt sans-serif; color: #555; }
}
@page :first {
  @top-left { content: none; }
  @top-center { content: none; }
  @top-right { content: none; }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Inter, Roboto, 'Helvetica Neue', Arial, sans-serif;
  font-size: 10pt;
  line-height: 1.4;
  color: #1a1a1a;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
p { margin: 0; }
.muted { color: #777; }
.brand { padding-bottom: 12px; border-bottom: 1px solid #e3e3e3; }
.brand-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.brand-logo { flex: none; width: 220px; height: 72px; }
.brand-logo img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: left center; }
.brand-top + .who { margin-top: 10px; }
.who { flex: 1; display: flex; flex-direction: column; }
.who span, .folio span { font-size: 9pt; color: #555; }
.folio { display: flex; flex-direction: column; text-align: right; }
h1 { font-size: 26pt; margin: 22px 0 2px; }
.subtitle { font-size: 13pt; font-weight: 600; color: #17807a; margin-bottom: 16px; }
.result { display: flex; border: 1px solid #333; border-radius: 8px; overflow: hidden; margin-bottom: 18px; }
.result-text { flex: 1; padding: 14px 16px; }
.eyebrow { font-size: 8.5pt; color: #555; }
.result-text strong { display: block; font-size: 15pt; margin: 4px 0; }
.result-text p { font-size: 9pt; color: #555; }
.tally { width: 64px; display: flex; flex-direction: column; align-items: center; justify-content: center; border-left: 1px solid #ddd; }
.tally b { font-size: 18pt; }
.tally span { font-size: 8pt; font-weight: 700; }
.tally.ok { background: #e6f3f2; color: #17807a; }
.tally.x { background: #fbe9e4; color: #c2452d; }
.tally.na { color: #555; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 28px; margin-bottom: 16px; }
.card h3, .attention h3, h4 { font-size: 10pt; margin: 0 0 6px; padding-bottom: 4px; border-bottom: 1px solid #e3e3e3; }
.pairs { display: grid; grid-template-columns: 72px 1fr; gap: 3px 10px; margin: 0; }
.pairs dt { color: #555; }
.pairs dd { margin: 0; font-weight: 600; }
.attention-row { display: grid; grid-template-columns: 150px 1fr 190px; gap: 12px; padding: 7px 0; border-bottom: 1px solid #eee; }
.where { font-size: 9pt; color: #555; }
.chip { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 8pt; font-weight: 700; background: #e5e5e5; white-space: nowrap; }
.chip.ok { background: #17807a; color: #fff; }
.chip.x, .chip.critical_deficiency { background: #c2452d; color: #fff; }
.chip.impairment { background: #8f1d1d; color: #fff; }
.measure { margin-right: 6px; }
.parts-legend { break-before: page; display: flex; gap: 14px; align-items: center; font-size: 9pt; color: #555; margin-bottom: 8px; }
.part { margin-bottom: 18px; }
.part-head { display: flex; align-items: center; gap: 10px; margin: 6px 0 8px; break-after: avoid; }
.part-number { width: 24px; height: 24px; border-radius: 50%; background: #1a1a1a; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; }
.part-head h2 { flex: 1; font-size: 15pt; margin: 0; }
h3 { font-size: 11pt; margin: 12px 0 6px; break-after: avoid; }
.group { margin: 10px 0; }
table { width: 100%; border-collapse: collapse; margin: 4px 0 12px; }
thead th { text-align: left; font-size: 8.5pt; font-weight: 600; color: #1a1a1a; background: #f2f2f2; padding: 6px; }
td, tbody th { padding: 6px; border-bottom: 1px solid #e3e3e3; vertical-align: top; color: #1a1a1a; }
tr { break-inside: avoid; }
.grid.dense { table-layout: fixed; font-size: 7pt; }
.grid.dense th, .grid.dense td { padding: 4px 3px; overflow-wrap: break-word; hyphens: auto; }
.grid.dense th { font-size: 6.5pt; }
.checks .num { width: 38px; color: #555; }
.checks .result-cell { width: 110px; text-align: right; white-space: nowrap; }
tr.fail td { background: #fbe9e4; font-weight: 600; }
tr.strong td { font-weight: 700; }
.facts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin: 8px 0 12px; }
.facts dt { font-size: 8.5pt; color: #555; }
.facts dd { margin: 0; font-weight: 500; white-space: pre-wrap; }
.fact.wide { grid-column: 1 / -1; }
.observation { padding: 10px 0; border-bottom: 1px solid #e3e3e3; break-inside: avoid; }
.observation-head { display: flex; gap: 8px; align-items: center; margin-bottom: 4px; }
.observation-where { font-size: 9pt; color: #555; margin: 0 0 4px; }
.chart-block { break-inside: avoid; }
.chart { margin: 4px 0 6px; }
.chart svg { display: block; width: 100%; max-width: 620px; height: auto; }
.chart-legend { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 8.5pt; margin-bottom: 10px; }
.chart-key { display: inline-flex; align-items: center; gap: 6px; }
.chart-line { display: inline-block; width: 26px; border-top: 3px solid; }
.chart-line.dashed { border-top-style: dashed; }
.fact { break-inside: avoid; }
tbody th { text-align: left; font-weight: 600; }
.minimum { color: #B64524; font-weight: 600; }
.edited { margin: 0 0 12px; padding: 8px 10px; border-left: 3px solid #c2452d; background: #fbe9e4; font-size: 9pt; font-weight: 600; }
.verdict { margin: 8px 0 0; padding: 8px 10px; border-radius: 4px; font-weight: 600; }
.verdict.acceptable { background: #eaf3ea; }
.verdict.not_acceptable { background: #fbece7; }
.photos { display: flex; flex-wrap: wrap; gap: 10px; margin: 8px 0; }
figure { margin: 0; width: 170px; break-inside: avoid; }
figure img, .photo-missing { display: block; width: 170px; height: 115px; object-fit: cover; border: 1px solid #ddd; border-radius: 4px; background: #f5f5f5; }
.photo-missing { display: flex; align-items: center; justify-content: center; font-size: 8.5pt; color: #777; }
figcaption { font-size: 8pt; color: #555; margin-top: 3px; }
.legend-box { margin: 12px 0; }
.legend-row { display: grid; grid-template-columns: 150px 1fr; gap: 12px; padding: 4px 0; font-size: 9pt; }
.note { font-size: 8pt; color: #666; margin-top: 4px; }
.plain { font-size: 15pt; margin: 18px 0 8px; padding-bottom: 6px; border-bottom: 1.5px solid #1a1a1a; }
.comments p { white-space: pre-wrap; }
.signatures { break-inside: avoid; }
.lead { font-size: 9.5pt; color: #444; margin-bottom: 12px; }
.signature-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.signature { border: 1px solid #d8d8d8; border-radius: 8px; overflow: hidden; padding-bottom: 10px; }
.role { display: block; background: #f5f5f5; font-size: 8pt; letter-spacing: 0.4px; text-transform: uppercase; color: #555; padding: 5px 10px; }
.ink { height: 80px; margin: 0 14px; border-bottom: 1px solid #1a1a1a; display: flex; align-items: center; justify-content: center; }
.ink img { max-width: 100%; max-height: 72px; object-fit: contain; }
.signature strong { display: block; padding: 6px 10px 0; text-align: center; }
.card.service { grid-column: 1 / -1; }
.card.service .facts { grid-template-columns: repeat(3, 1fr); }
tbody th { font-size: 10pt; font-weight: 500; color: #1a1a1a; }
`;
