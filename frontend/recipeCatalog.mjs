import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const moduleId = 'virtual:simple-recipes'
const resolvedId = '\0' + moduleId
const families = new Set(['checkpoint', 'flux', 'reference', 'krea2'])
const recipeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const recipeText = ['title', 'model', 'description', 'note', 'reference', 'prompt', 'negative']
const recipeFiles = ['manifest_file', 'lora_manifest']
const recipeFields = new Set([
  'id',
  'version',
  'family',
  'seed',
  'model_id',
  'task',
  'presetId',
  'reference_manifests',
  ...recipeText,
  ...recipeFiles,
])

function checkVersionNumber(key, value, context) {
  // JSON.parse otherwise collapses 1.0 and 1e0 to the integer 1.
  if (
    (key === 'version' || key === 'schema_version') &&
    typeof value === 'number' &&
    !/^-?[0-9]+$/.test(context.source)
  )
    throw new Error(key + ' must use a JSON integer')
  return value
}

export function readRecipeCatalog(models, watch = () => {}) {
  function read(name, reviver) {
    if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_.-]*\.json$/.test(name))
      throw new Error('Invalid model JSON filename: ' + name)
    const path = resolve(models, name)
    watch(path)
    try {
      const value = JSON.parse(readFileSync(path, 'utf8'), reviver)
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('expected a JSON object')
      return value
    } catch (error) {
      throw new Error(`models/${name}: ${error.message}`)
    }
  }
  function manifest(name) {
    const value = read(name)
    if (
      typeof value?.filename !== 'string' ||
      !value.filename ||
      typeof value.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(value.sha256)
    )
      throw new Error(`models/${name}: missing filename or SHA256`)
    return { filename: value.filename, sha256: value.sha256 }
  }
  const index = read('simple-recipe-registry.json', checkVersionNumber)
  if (index?.schema_version !== 1 || !Array.isArray(index.sources) || !index.sources.length)
    throw new Error('simple-recipe-registry.json: expected schema_version 1 and sources')
  const keys = new Map()
  const versions = []
  const latest = new Map()
  for (const name of index.sources) {
    const source = read(name, checkVersionNumber)
    if (source?.schema_version !== 1 || !Array.isArray(source.templates))
      throw new Error(`models/${name}: expected schema_version 1 and templates`)
    for (const [position, item] of source.templates.entries()) {
      const location = `models/${name} template #${position + 1}`
      try {
        if (
          typeof item?.id !== 'string' ||
          item.id.length > 100 ||
          !recipeId.test(item.id) ||
          !Number.isSafeInteger(item.version) ||
          item.version < 1
        )
          throw new Error('invalid recipe ID or version')
        const extra = Object.keys(item).filter((field) => !recipeFields.has(field))
        if (extra.length) throw new Error('unknown recipe fields: ' + extra.join(', '))
        if (!families.has(item.family)) throw new Error('unknown family ' + item.family)
        if (recipeText.some((field) => typeof item[field] !== 'string'))
          throw new Error('invalid recipe text')
        if (['title', 'model', 'reference', 'prompt'].some((field) => !item[field]))
          throw new Error('missing required recipe text')
        if (
          typeof item.seed !== 'string' ||
          !/^[0-9]{1,20}$/.test(item.seed) ||
          BigInt(item.seed) > 2n ** 64n - 1n
        )
          throw new Error('invalid unsigned 64-bit seed')
        if (
          item.model_id != null &&
          (typeof item.model_id !== 'string' || !recipeId.test(item.model_id))
        )
          throw new Error('invalid model_id')
        const task = item.task ?? undefined
        if (task !== undefined && task !== 'lora' && task !== 'reference')
          throw new Error('unknown task ' + task)
        if (item.presetId != null && (typeof item.presetId !== 'string' || !item.presetId))
          throw new Error('invalid presetId')
        if (recipeFiles.some((field) => item[field] != null && typeof item[field] !== 'string'))
          throw new Error('invalid recipe manifest filename')
        if (
          item.reference_manifests != null &&
          (!Array.isArray(item.reference_manifests) ||
            item.reference_manifests.some((name) => typeof name !== 'string'))
        )
          throw new Error('invalid reference_manifests')
        const key = `${item.id} v${item.version}`
        if (keys.has(key)) throw new Error(`duplicate recipe ${key}, also in ${keys.get(key)}`)
        keys.set(key, location)
        const checkpoint =
          item.family === 'checkpoint' || item.family === 'reference'
            ? manifest(item.manifest_file)
            : undefined
        if (checkpoint && (typeof item.presetId !== 'string' || !item.presetId))
          throw new Error('checkpoint recipes require presetId')
        let lora
        let referenceParts
        if (task === 'lora' && item.family === 'checkpoint') lora = manifest(item.lora_manifest)
        else if (task === 'reference' && item.family === 'reference') {
          if (!Array.isArray(item.reference_manifests) || item.reference_manifests.length !== 2)
            throw new Error('reference recipes require two component manifests')
          referenceParts = item.reference_manifests.map(manifest)
        } else if (task || item.family === 'reference') {
          throw new Error('unsupported task for family ' + item.family)
        }
        const { model_id, manifest_file, lora_manifest, reference_manifests, ...display } = item
        const template = {
          ...display,
          task,
          modelId: model_id ?? item.id,
          manifest: checkpoint,
          lora,
          referenceParts,
        }
        versions.push(template)
        if ((latest.get(item.id)?.version ?? 0) < item.version) latest.set(item.id, template)
      } catch (error) {
        throw new Error(`${location}: ${error.message}`)
      }
    }
  }
  const templates = [...latest.values()]
  if (!templates.some((item) => !item.task && item.id === item.modelId))
    throw new Error('simple-recipe-registry.json: expected at least one model group')
  for (const item of versions) {
    const group = latest.get(item.modelId)
    if (
      !group ||
      group.modelId !== group.id ||
      item.family !== group.family ||
      item.task !== group.task
    )
      throw new Error(`${keys.get(`${item.id} v${item.version}`)}: unknown group ${item.modelId}`)
  }
  return templates
}

export function recipeCatalog() {
  let models
  return {
    name: 'atelier-recipe-catalog',
    configResolved(config) {
      models = resolve(config.root, '../models')
    },
    resolveId(id) {
      if (id === moduleId) return resolvedId
    },
    load(id) {
      if (id === resolvedId) {
        const templates = readRecipeCatalog(models, (path) => this.addWatchFile(path))
        return 'export default ' + JSON.stringify(templates)
      }
    },
  }
}
