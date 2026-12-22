// Draws the demo bill pictures from src/bill/demo-bills.json and stores each picture's SHA-256 there.
// The app does not need this. To run it: npm i --no-save playwright, then node scripts/make-demo-bills.cjs
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const { chromium } = require('playwright')

const DATA = 'src/bill/demo-bills.json'
const OUT = 'public/samples/bills'
const money = (n) => n.toLocaleString('en-IN')

/** Every bill looks different, like bills from different shops. */
const LOOKS = {
  printout: { desk: '#4b5a4e', paper: 'repeating-linear-gradient(#eef7ec 0 41px,#fbfdf9 41px 82px)', ink: '#1c2b22', font: "'Liberation Mono',monospace", line: '1px dashed #7d9583', turn: 1.1 },
  letterhead: { desk: '#39404d', paper: '#fff', ink: '#16233f', font: "'Liberation Sans',Arial,sans-serif", line: '1px solid #9fb0cc', head: '#1d3f8a', turn: -0.9 },
  pink: { desk: '#6b4a3a', paper: '#fbdfe3', ink: '#3c1f3e', font: "'Liberation Serif',serif", line: '1px solid #b9849b', turn: 1.7 },
  ledger: { desk: '#2f2a26', paper: '#f7efd8', ink: '#2a2118', font: "'Liberation Sans',Arial,sans-serif", line: '1px solid #8d7a55', turn: -1.4 },
  typed: { desk: '#7b7f86', paper: '#fdfdfb', ink: '#222', font: "'Courier 10 Pitch','Liberation Mono',monospace", line: '1px solid #666', turn: 0.8 },
}

function page(bill) {
  const look = LOOKS[bill.look]
  const total = bill.lines.reduce((sum, l, i) => sum + l.quantity * bill.rates[i], 0)
  const tax = Math.round(total * 0.09)
  const row = (cells) => `<tr>${cells.map((c, i) => `<td class="${i > 1 && i !== 3 ? 'r' : ''}">${c}</td>`).join('')}</tr>`
  return `<style>
    body{margin:0;background:${look.desk};padding:70px 90px;width:1320px;font-family:${look.font};color:${look.ink}}
    .paper{background:${look.paper};padding:52px 56px;transform:rotate(${look.turn}deg);box-shadow:0 14px 34px #0009}
    h1{margin:0;font-size:36px;letter-spacing:.5px;${look.head ? `background:${look.head};color:#fff;margin:-52px -56px 22px;padding:30px 56px` : ''}}
    p{font-size:22px;margin:10px 0 18px;display:flex;justify-content:space-between}
    table{border-collapse:collapse;width:100%;font-size:23px}td,th{border:${look.line};padding:9px 12px;text-align:left}.r{text-align:right}
  </style><div class="paper"><h1>${bill.shop} (sample)</h1>
  <p><span>Dispatch bill no. ${bill.number}</span><span>Date: 22-12-2026</span></p>
  <table><tr><th>S.No</th><th>Description of Goods</th><th class="r">Qty</th><th>Unit</th><th class="r">Rate</th><th class="r">Amount</th></tr>
  ${bill.lines.map((l, i) => row([i + 1, l.description, l.quantity, l.unit, money(bill.rates[i]), money(l.quantity * bill.rates[i])])).join('')}
  ${row(['', 'CGST @ 9%', '', '', '', money(tax)])}${row(['', 'SGST @ 9%', '', '', '', money(tax)])}${row(['', '<b>Grand Total</b>', '', '', '', money(total + 2 * tax)])}
  </table><p style="margin-bottom:0">Made-up bill for trying StackSense 3D. Not a real invoice.</p></div>`
}

async function main() {
  const bills = JSON.parse(fs.readFileSync(DATA, 'utf8'))
  const browser = await chromium.launch()
  const tab = await browser.newPage({ viewport: { width: 1500, height: 700 } })
  for (const bill of bills) {
    const file = `${OUT}/${bill.id}.jpg`
    if (bill.look) {
      await tab.setContent(page(bill))
      await tab.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 82 })
    }
    bill.sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  }
  await browser.close()
  fs.writeFileSync(DATA, `${JSON.stringify(bills, null, 2)}\n`)
}
void main()
