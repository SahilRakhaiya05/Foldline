import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const digests = {
  before: '1cd617a271009ab68b0e4a5c25c0ac7af2ecac808a00c2f612e32a0ed431359f',
  after: 'ea215368375c212272f5e6c5a9f482cbd89efbc7f8618c6f8dca367dce419d06',
  holdout: '85487c693cd58f0cbb4e599566dbe7453b46cc743574e0ac7fe68ea4f30ac673',
}
export async function verifyNorthwind() {
  const dir = 'evidence/northwind/'
  const report = JSON.parse(await readFile(dir + 'report.json', 'utf8'))
  assert.equal(report.revision, 'ca0643367e4fee46d2dbf82fa44c34a7b4bb9b7a')
  const row = report.items.find((item) => item.file === 'invoice.html')
  assert.ok(row.verified && row.gate === 'OK')
  for (const [stage, expected] of Object.entries(digests)) {
    const bytes = await readFile(dir + stage + '.pdf')
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected)
    assert.equal(row[stage].artifactHash, expected)
    assert.equal(row[stage].found, stage === 'before' ? 64 : 189)
    assert.equal(row[stage].expected, 189)
  }
  return row
}
