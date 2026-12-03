import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readRecipeCatalog } from './recipeCatalog.mjs'

const temp = mkdtempSync(join(tmpdir(), 'atelier-recipes-'))
try {
  cpSync(new URL('../models/', import.meta.url), temp, { recursive: true })
  const file = join(temp, 'simple-creation-extra-templates-v1.json')
  const original = JSON.parse(readFileSync(file, 'utf8'))
  assert.ok(readRecipeCatalog(temp).some(({ id }) => id === 'krea2'))
  for (const invalid of [{ descripton: 'unknown' }, { task: '' }, { model_id: '' }]) {
    const edited = structuredClone(original)
    Object.assign(edited.templates[0], invalid)
    writeFileSync(file, JSON.stringify(edited))
    const field = Object.keys(invalid)[0]
    assert.throws(
      () => readRecipeCatalog(temp),
      new RegExp('simple-creation-extra-templates-v1.json template #1: .*' + field),
    )
  }
  const serialized = JSON.stringify(original)
  writeFileSync(file, serialized.replace('"version":1', '"version":1.0'))
  assert.throws(() => readRecipeCatalog(temp), /version must use a JSON integer/)
  writeFileSync(file, serialized.replace('"schema_version":1', '"schema_version":1e0'))
  assert.throws(() => readRecipeCatalog(temp), /schema_version must use a JSON integer/)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
console.log('Recipe catalog checks passed')
