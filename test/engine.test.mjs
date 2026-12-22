import { inspect, makeOrder } from '../engine.mjs';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';

async function runTests() {
    const outDir = './test-output-tmp';
    await rm(outDir, { recursive: true, force: true });
    await mkdir(outDir, { recursive: true });

    const order = makeOrder(50, 'B');
    const css = '.row { color: black; }';
    
    console.log('Running Print QA Engine Test with 50 items...');
    const result = await inspect(order, css, outDir);
    
    if (result.pass) {
        console.log('Test Passed:', JSON.stringify(result, null, 2));
    } else {
        console.error('Test Failed:', JSON.stringify(result, null, 2));
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
