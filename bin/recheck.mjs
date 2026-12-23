import { executable } from '../src/integrations/tools.mjs'
import { readExample } from '../src/evidence/example.mjs'
import { tmpdir } from 'node:os'
import { mkdtemp, copyFile, rm } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import assert from 'node:assert/strict'

const execFileAsync = promisify(execFile)
const stages = ['before', 'after', 'holdout']
const basePath = 'evidence/crash-1797962768507/C001'

async function runCheck() {
  const { before, after, holdout } = await readExample()
  const data = { before, after, holdout }

  for (const stage of stages) {
    const stageDir = await mkdtemp(path.join(tmpdir(), 'foldline-' + stage + '-'))
    try {
      const srcDir = path.join(process.cwd(), basePath, stage)
      await copyFile(path.join(srcDir, 'print.pdf'), path.join(stageDir, 'print.pdf'))
      await copyFile(path.join(srcDir, 'order.json'), path.join(stageDir, 'order.json'))

      const { stdout } = await execFileAsync(
        executable('python'),
        [path.resolve('src/inspection/verify.py')],
        {
          cwd: stageDir,
          windowsHide: true,
          timeout: 30000,
        },
      )
      const result = JSON.parse(stdout)
      const expected = data[stage]
      for (const key of ['expected', 'found', 'missing', 'pass'])
        assert.deepEqual(result[key], expected[key], stage + ' ' + key)

      assert.strictEqual(result.pass, stage !== 'before')

      const normalize = (rows) => rows.map(({ id, sku, qty, page }) => ({ id, sku, qty, page }))
      assert.deepStrictEqual(normalize(result.rows), normalize(expected.rows))

      console.log(
        stage,
        result.found + '/' + result.expected,
        'lines. Recorded measurements match.',
      )
    } finally {
      await rm(stageDir, { recursive: true, force: true })
    }
  }
}

await runCheck()
