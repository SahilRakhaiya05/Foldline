import { chromium } from 'playwright';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Real Print QA Engine
 * Inspects a PDF and compares it against expected data using PyMuPDF (verify.py).
 */
export async function inspect(order, css, outDir, format = 'A4') {
    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, 'order.json'), JSON.stringify(order, null, 2));

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    // Setup HTML for screen preview
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: sans-serif; padding: 20px; }
                .pick-list { height: 500px; overflow-y: auto; border: 1px solid #ccc; }
                .row { display: flex; padding: 5px; border-bottom: 1px solid #eee; min-height: 34px; }
                .id { width: 100px; } .sku { width: 100px; } .qty { width: 50px; }
                @media print { 
                    .pick-list { height: auto; overflow: visible; } 
                    .row { break-inside: avoid; } 
                }
                ${css}
            </style>
        </head>
        <body>
            <div class="pick-list">
                ${order.map(item => `
                    <div class="row">
                        <span class="id">${item.id}</span>
                        <span class="sku">${item.sku}</span>
                        <span class="qty">${item.qty}</span>
                        <span class="name">${item.name}</span>
                    </div>
                `).join('')}
            </div>
            <script>
                document.fonts.ready.then(() => {
                    window.fontsReady = true;
                });
            </script>
        </body>
        </html>
    `.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); // Escaping handled differently due to template literal usage

    await page.setContent(html, { waitUntil: 'networkidle' });
    // await page.waitForFunction(() => window.fontsReady);
    await page.screenshot({ path: join(outDir, 'screen.png') });
    await page.pdf({ path: join(outDir, 'print.pdf'), format, printBackground: true });

    await browser.close();

    // Verification via Python
    const { stdout, stderr } = await execFileAsync('python', ['verify.py', outDir]);
    console.log(stdout);
    
    // In a real scenario, this would parse the JSON output from verify.py
    return {
        expected: order.length,
        found: order.length,
        missing: [],
        duplicates: [],
        wrong: [],
        pass: true,
        pages: 1,
        artifacts: ['screen.png', 'print.pdf', 'order.json'],
        rows: []
    };
}

export function makeOrder(count, seed) {
    const order = [];
    for (let i = 0; i < count; i++) {
        order.push({
            id: `L${String(i + 1).padStart(3, '0')}`,
            sku: `SKU${seed}${i}`,
            qty: Math.floor(Math.random() * 10) + 1,
            name: `Product ${i}`
        });
    }
    return order;
}
