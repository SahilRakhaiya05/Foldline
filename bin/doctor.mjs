import { executable } from '../src/integrations/tools.mjs'
import { execFile } from 'node:child_process'
import { chromium } from 'playwright'
import { AgentWorkflowRunner } from '@future-agi/omega-core'
import { revision } from '../src/integrations/revision.mjs'
import { readGate } from '../src/integrations/gate.mjs'

async function check() {
  const results = {
    node: false,
    chrome: false,
    fitz: false,
    tirion: false,
  }

  const [major, minor] = process.versions.node.split('.').map(Number)
  results.node = major > 22 || (major === 22 && minor >= 18)

  try {
    const browser = await chromium.launch({ channel: 'chrome', headless: true })
    await browser.close()
    results.chrome = true
  } catch {
    results.chrome = false
  }

  results.fitz = await new Promise((resolve) => {
    execFile(
      executable('python'),
      ['-c', 'import fitz;print(fitz.VersionBind)'],
      { windowsHide: true, timeout: 20000 },
      (err) => {
        resolve(!err)
      },
    )
  })

  const tirionOut = await new Promise((resolve) => {
    execFile(
      executable('tirion'),
      ['--version'],
      { windowsHide: true, timeout: 20000 },
      (err, stdout) => {
        resolve(err ? '' : stdout)
      },
    )
  })

  const authOut = await new Promise((resolve) => {
    execFile(
      executable('tirion'),
      ['auth', 'status'],
      { windowsHide: true, timeout: 20000 },
      (err, stdout) => {
        resolve(err ? '' : stdout)
      },
    )
  })
  results.tirion = !!tirionOut && authOut.includes('+ ok')

  results.omega = typeof AgentWorkflowRunner === 'function'
  for (const [name, ok] of Object.entries(results)) console.log(name, ok ? 'OK' : 'MISSING')
  const current = revision()
  const gate = await readGate(current)
  console.log(
    'SonarQube',
    ['OK', 'ERROR', 'STALE', 'UNAVAILABLE'].find((v) => v === gate.status) || 'UNKNOWN',
  )
  if (Object.values(results).includes(false)) process.exitCode = 1
}

await check()
