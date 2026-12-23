import { executable } from '../integrations/tools.mjs'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { chromium } from 'playwright'

const execFileAsync = promisify(execFile)

const CATALOG = [
  'Handcrafted Ceramic Stoneware Teapot with Bamboo Handle and Reactive Glaze',
  'Artisan Hand-Woven Alpaca Wool Throw Blanket in Sage and Terracotta',
  'Reclaimed Olive Wood Serving Board with Resin Inlay and Organic Edges',
  'Hammered Solid Copper Measuring Cups with Vintage Brass Rivets',
  'Small-Batch Botanical Lavender & Wild Honey Scented Soy Wax Candle',
  'Hand-Carved Walnut Mortar and Pestle for Spices and Fresh Herbs',
  'Organic Linen Table Runner with Hand-Embroidered Hemstitch Detailing',
  'Blown Glass Decanter with Stopper and Geometric Faceted Cut Pattern',
  'Woven Jute and Organic Cotton Storage Basket with Sturdy Leather Handles',
  'Forged High-Carbon Steel Chef Knife with Rosewood Handle Guard',
]

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function makeOrder(count, seed = 1) {
  const order = []
  for (let i = 0; i < count; i++) {
    const s = seed + i * 1.5
    const rng = Math.abs(Math.sin(s * 9999 + 123))
    const catIdx = i % CATALOG.length
    const idNum = String(i + 1).padStart(3, '0')
    const skuNum = String((i % 99) + 1).padStart(3, '0')
    const qty = 1 + Math.floor(rng * 10)
    order.push({
      id: `L${idNum}`,
      sku: `SKU${skuNum}`,
      qty,
      name: CATALOG[catIdx],
    })
  }
  return order
}

function buildHTML(order, css) {
  const rows = order
    .map(
      (item) => `
    <div class="row">
      <div class="cell id">${escapeHtml(item.id)}</div>
      <div class="cell sku">${escapeHtml(item.sku)}</div>
      <div class="cell qty">${escapeHtml(item.qty)}</div>
      <div class="cell name">${escapeHtml(item.name)}</div>
    </div>
  `,
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Warehouse Dispatch List</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  padding: 24px;
  background: #f8f9fa;
  color: #1a1a1a;
}
.header { margin-bottom: 16px; }
.header h1 { font-size: 22px; font-weight: 700; margin-bottom: 6px; }
.instructions {
  background: #eef2f5;
  border-left: 4px solid #0056b3;
  padding: 12px 16px;
  margin-bottom: 20px;
  font-size: 13px;
  line-height: 1.4;
}
.pick-list {
  height: 500px;
  overflow-y: auto;
  border: 1px solid #ccc;
  background: #fff;
  border-radius: 4px;
}
.row {
  display: flex;
  align-items: flex-start;
  min-height: 36px;
  border-bottom: 1px solid #eee;
  padding: 6px 12px;
}
.row:last-child { border-bottom: none; }
.cell {
  padding: 2px 8px;
  font-size: 13px;
  line-height: 1.4;
}
.cell.id { width: 80px; flex-shrink: 0; font-weight: bold; }
.cell.sku { width: 100px; flex-shrink: 0; color: #333; }
.cell.qty { width: 60px; flex-shrink: 0; text-align: right; margin-right: 12px; font-weight: bold; }
.cell.name { flex: 1; min-width: 0; word-break: break-word; }

@media print {
${css || ''}
}
</style>
</head>
<body>
  <div class="header">
    <h1>Warehouse Dispatch List</h1>
  </div>
  <div class="instructions">
    <strong>Packing Instructions:</strong> Verify item quantities and SKUs before sealing packages. Scan each item ID into system prior to dispatch.
  </div>
  <div class="pick-list">
    ${rows}
  </div>
</body>
</html>`
}

export async function inspect(order, css, outDir, format = 'A4') {
  await fs.mkdir(outDir, { recursive: true })
  await fs.writeFile(path.join(outDir, 'order.json'), JSON.stringify(order, null, 2))

  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const page = await browser.newPage()
    const html = buildHTML(order, css)
    await page.setContent(html, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)

    const screenPass = await page.evaluate(async (expectedOrder) => {
      const pickList = document.querySelector('.pick-list')
      const rows = document.querySelectorAll('.row')
      if (!pickList || rows.length !== expectedOrder.length) return false

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        const item = expectedOrder[i]
        const id = row.querySelector('.id')?.textContent?.trim()
        const sku = row.querySelector('.sku')?.textContent?.trim()
        const qty = row.querySelector('.qty')?.textContent?.trim()
        const name = row.querySelector('.name')?.textContent?.trim()

        if (
          id !== String(item.id) ||
          sku !== String(item.sku) ||
          qty !== String(item.qty) ||
          name !== String(item.name)
        ) {
          return false
        }
      }

      pickList.scrollTop = pickList.scrollHeight
      await new Promise((resolve) => setTimeout(resolve, 50))
      pickList.scrollTop = 0
      return true
    }, order)

    await page.screenshot({ path: path.join(outDir, 'screen.png'), fullPage: true })
    await page.pdf({ path: path.join(outDir, 'print.pdf'), printBackground: true, format })

    const scriptPath = fileURLToPath(new URL('./verify.py', import.meta.url))
    const { stdout } = await execFileAsync(executable('python'), [scriptPath], {
      cwd: outDir,
      windowsHide: true,
    })
    const verifier = JSON.parse(stdout)
    const pass = Boolean(verifier.pass && screenPass)

    return { ...verifier, screenPass, pass }
  } finally {
    if (browser) {
      await browser.close()
    }
  }
}
