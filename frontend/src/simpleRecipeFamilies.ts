import { computed, reactive, ref, type Ref } from 'vue'
import { apiJson } from './apiClient'
import { newCreation, type CreationForm } from './creationSettings'
import { newFlux, type FluxCatalog, type FluxForm } from './fluxSettings'
import { krea2WorkflowId, newKrea2, type Krea2Form, type Krea2Readiness } from './krea2Settings'
import { newReference, type ReferenceForm, type ReferenceCatalog } from './adapterSettings'
import type { EngineReport } from './environmentTypes'
import type { FieldLimits } from './generationPreflight'
import { validateProfile, type ModelProfile } from './modelProfiles'
import {
  matchSimpleModel,
  simpleFluxComponents,
  simpleTemplates,
  simpleReferenceParts,
  type ListedModel,
  type SimpleFamily,
  type SimpleTemplateId,
  type SimpleTemplate,
} from './simpleCreation'
import type { TemplateContext } from './templateContext'
import type { createRequestScope } from './requestScope'

type Catalog = {
  engine_url: string
  models: ListedModel[]
  synced_at: string | null
  sync_error: string | null
}
type Capabilities = {
  engine_url: string
  engine_matches: boolean
  available: boolean
  stale: boolean
  sampler_names: string[]
  schedulers: string[]
  bounds?: FieldLimits['bounds']
}
type Read = ReturnType<ReturnType<typeof createRequestScope>['begin']>
export type SimpleForm = CreationForm | FluxForm | ReferenceForm | Krea2Form
type Category = 'checkpoint' | 'flux' | 'lora' | 'reference'
const workflow = {
  checkpoint: undefined,
  flux: 'flux',
  reference: 'reference',
  krea2: 'krea2',
} as const
const restorePrefix = { checkpoint: '', flux: 'flux/', reference: '', krea2: 'krea2/' } as const

export function restoreSimpleRecipe(family: SimpleFamily, id: string, signal: AbortSignal) {
  return apiJson<{ settings: SimpleForm; template_context?: TemplateContext | null }>(
    restorePrefix[family] + 'jobs/' + id + '/creation-settings',
    { signal },
  )
}

export function useSimpleRecipeFamilies(selected: Ref<SimpleTemplate>) {
  const checkpoint = reactive(newCreation())
  const flux = reactive(newFlux())
  const krea2 = reactive(newKrea2())
  const reference = reactive(newReference())
  const kreaReadiness = ref<Krea2Readiness | null>()
  const needsProfile = computed(
    () => selected.value.family === 'checkpoint' || selected.value.family === 'reference',
  )
  const forms = { checkpoint, flux, reference, krea2 }
  const form = computed(() => forms[selected.value.family])
  function prefillDescription() {
    Object.assign(form.value, {
      title: selected.value.title,
      prompt: selected.value.prompt,
      seed: selected.value.seed,
    })
    if ('negative_prompt' in form.value) form.value.negative_prompt = selected.value.negative
  }
  const aspectRatios = computed(() =>
    selected.value.family === 'krea2'
      ? (kreaReadiness.value?.sizes || []).map(([width, height]) => ({
          label: width === height ? '1:1' : width < height ? '4:5' : '5:4',
          width,
          height,
        }))
      : [
          {
            label: '1:1',
            width: selected.value.family === 'flux' ? 512 : 1024,
            height: selected.value.family === 'flux' ? 512 : 1024,
          },
          { label: '3:4', width: 768, height: 1024 },
          { label: '16:9', width: 1280, height: 720 },
        ],
  )
  const loraCatalog = ref<{
    engine_url: string
    loras: ListedModel[]
    synced_at: string | null
    sync_error: string | null
  } | null>()
  const referenceCatalog = ref<ReferenceCatalog | null>()
  const catalog = ref<Catalog | null>()
  const fluxCatalog = ref<FluxCatalog | null>()
  const engine = ref<EngineReport | null>(null)
  const capabilities = ref<Capabilities | null>(null)
  const engineUrl = ref('')
  const profile = ref<ModelProfile | null>(null)
  function modelFor(id: SimpleTemplateId) {
    const template = simpleTemplates.find((item) => item.id === id)!
    return template.manifest && catalog.value?.engine_url === engineUrl.value
      ? matchSimpleModel(catalog.value.models, template.manifest, 'sdxl')
      : undefined
  }
  const fluxMatches = computed(() =>
    simpleFluxComponents.map((part) => ({
      ...part,
      model:
        fluxCatalog.value?.engine_url === engineUrl.value
          ? matchSimpleModel(
              fluxCatalog.value.groups[part.category] || [],
              part,
              part.role === 'diffusion_model' ? 'flux' : undefined,
            )
          : undefined,
    })),
  )
  function loraFor(template: SimpleTemplate) {
    return template.lora && loraCatalog.value?.engine_url === engineUrl.value
      ? matchSimpleModel(loraCatalog.value.loras, template.lora, 'sdxl')
      : undefined
  }
  const styleLora = computed(() => loraFor(selected.value))
  function referencesFor(template: SimpleTemplate) {
    return simpleReferenceParts(template).map((part) => ({
      ...part,
      model:
        referenceCatalog.value?.engine_url === engineUrl.value
          ? matchSimpleModel(
              referenceCatalog.value.components
                .filter((item) => item.role === part.role && item.family === part.family)
                .map((item) => ({ ...item, listed: item.listed === true })),
              part,
              part.architecture,
            )
          : undefined,
    }))
  }
  const referenceMatches = computed(() => referencesFor(selected.value))
  function availability(id: SimpleTemplateId): string {
    if (!engine.value || engine.value.url !== engineUrl.value) return '狀態未知'
    if (!engine.value.connected) return '引擎離線'
    const template = simpleTemplates.find((item) => item.id === id)!
    if (template.family === 'krea2') {
      const status = kreaReadiness.value
      if (status === undefined) return '選取後檢查'
      if (!status || status.engine_url !== engineUrl.value || status.id !== krea2WorkflowId)
        return '元件待檢查'
      return status.ready ? '可載入配方' : '元件或節點未就緒'
    }
    if (template.family === 'flux') {
      if (fluxCatalog.value === undefined) return '選取後檢查'
      if (!fluxCatalog.value?.synced_at || fluxCatalog.value.sync_error) return '元件清單待同步'
      return fluxMatches.value.every((part) => part.model) ? '可載入配方' : '缺少相符元件登記'
    }
    if (catalog.value === undefined) return '選取後檢查'
    if (!catalog.value?.synced_at || catalog.value.sync_error) return '模型清單待同步'
    if (!modelFor(id)) return '缺少相符模型登記'
    if (template.task === 'lora' && loraCatalog.value === undefined) return '選取後檢查'
    if (template.task === 'reference' && referenceCatalog.value === undefined) return '選取後檢查'
    if (
      template.task === 'lora' &&
      (!loraCatalog.value?.synced_at || loraCatalog.value.sync_error || !loraFor(template))
    )
      return '缺少相符 LoRA 登記'
    if (
      template.task === 'reference' &&
      (!referenceCatalog.value?.synced_at ||
        referenceCatalog.value.sync_error ||
        referencesFor(template).some((item) => !item.model))
    )
      return '缺少相符參考元件'
    return '可載入配方'
  }
  function requirements() {
    const status = availability(selected.value.id)
    if (!engine.value || engine.value.url !== engineUrl.value || !engine.value.connected)
      return [
        {
          key: 'engine',
          label: '先啟動 ComfyUI，確認連線後按「重新檢查」。',
          action: 'settings' as const,
        },
      ]
    if (selected.value.family === 'krea2')
      return status === '可載入配方'
        ? []
        : [
            {
              key: 'krea2',
              label: kreaReadiness.value?.message || '請重新檢查 Krea 2 的固定模型元件與節點。',
              action: 'refresh' as const,
            },
          ]
    const inventory = selected.value.family === 'flux' ? fluxCatalog.value : catalog.value
    const items: { key: string; label: string; action: 'models' | 'refresh' | 'settings' }[] = []
    if (!inventory?.synced_at || inventory.sync_error)
      items.push({
        key: 'sync',
        label: '清單尚未同步或更新失敗，請到模型庫同步此分類。',
        action: 'models',
      })
    const expected =
      selected.value.family === 'flux'
        ? fluxMatches.value.map((part) => ({
            key: part.role,
            filename: part.filename,
            found: !!part.model,
            listed: fluxCatalog.value?.groups[part.category]?.some(
              (item) => item.listed && item.name === part.filename,
            ),
          }))
        : [
            {
              key: 'checkpoint',
              filename: selected.value.manifest!.filename,
              found: !!modelFor(selected.value.id),
              listed: catalog.value?.models.some(
                (item) => item.listed && item.name === selected.value.manifest!.filename,
              ),
            },
          ]
    for (const part of expected)
      if (!part.found)
        items.push({
          key: part.key,
          label: part.listed
            ? `${part.filename}：已列在清單，請核對版本與模型登記。`
            : `${part.filename}：清單中尚未找到相符項目，請先安裝並同步。`,
          action: 'models',
        })
    if (selected.value.task === 'lora' && !styleLora.value)
      items.push({
        key: 'lora',
        label: selected.value.lora!.filename + '：請安裝固定原生鍵名版本、同步 LoRA 並核對登記。',
        action: 'models',
      })
    if (selected.value.task === 'reference')
      for (const part of referenceMatches.value)
        if (!part.model)
          items.push({
            key: part.role,
            label: part.filename + '：請同步參考元件並核對雜湊及相容系列。',
            action: 'models',
          })
    if (!items.length && status !== '可載入配方')
      items.push({ key: 'unknown', label: status + '，請重新檢查。', action: 'refresh' })
    return items
  }
  function repairCategory(): Category {
    if (selected.value.family === 'flux') return 'flux'
    if (!modelFor(selected.value.id)) return 'checkpoint'
    return selected.value.task ?? 'checkpoint'
  }

  function clearInventory() {
    engine.value = null
    catalog.value = undefined
    fluxCatalog.value = undefined
    loraCatalog.value = undefined
    referenceCatalog.value = undefined
    kreaReadiness.value = undefined
    capabilities.value = null
  }

  async function refreshInventory(explicit: boolean, read: Read) {
    const { family, task } = selected.value
    const { signal } = read
    const { comfy_url: url } = await apiJson<{ comfy_url: string }>('settings', { signal })
    if (!read.isCurrent()) return
    const checkpointBased = family === 'checkpoint' || family === 'reference'
    let failed = false
    function get<T>(path: string, method: 'GET' | 'POST' = 'GET') {
      return apiJson<T>(path, { signal, method }).catch(() => {
        failed = true
        return null
      })
    }
    const [report, models, sampling, fluxParts, loras, references, krea] = await Promise.all([
      get<EngineReport>('engine'),
      checkpointBased ? get<Catalog>('models') : undefined,
      checkpointBased
        ? get<Capabilities>(
            explicit ? 'engine/capabilities/sync' : 'engine/capabilities',
            explicit ? 'POST' : 'GET',
          )
        : undefined,
      family === 'flux' ? get<FluxCatalog>('flux/components') : undefined,
      task === 'lora' ? get<NonNullable<typeof loraCatalog.value>>('loras') : undefined,
      family === 'reference' ? get<ReferenceCatalog>('reference-components') : undefined,
      family === 'krea2' ? get<Krea2Readiness>('krea2/readiness') : undefined,
    ])
    if (!read.isCurrent()) return
    const latest = await apiJson<{ comfy_url: string }>('settings', { signal })
    if (!read.isCurrent()) return
    if (latest.comfy_url !== url) throw new Error('引擎設定已變更，請重新檢查；目前描述已保留。')
    if (engineUrl.value !== url) clearInventory()
    engineUrl.value = url
    engine.value =
      report?.url === url && report.diagnostics?.matches_selected_engine !== false ? report : null
    if (models !== undefined) catalog.value = models?.engine_url === url ? models : null
    if (sampling !== undefined) capabilities.value = sampling?.engine_url === url ? sampling : null
    if (fluxParts !== undefined)
      fluxCatalog.value = fluxParts?.engine_url === url ? fluxParts : null
    if (loras !== undefined) loraCatalog.value = loras?.engine_url === url ? loras : null
    if (references !== undefined)
      referenceCatalog.value = references?.engine_url === url ? references : null
    if (krea !== undefined) kreaReadiness.value = krea?.engine_url === url ? krea : null
    return failed ? '部分可用狀態讀取失敗，請重新檢查；無法確認的項目不會視為就緒。' : ''
  }

  async function readProfile(read: Read) {
    const template = selected.value
    const model = modelFor(template.id)
    const url = engineUrl.value
    profile.value = null
    if (!model) return null
    const query = new URLSearchParams({ engine_url: url, name: model.name })
    const result = validateProfile(
      await apiJson<ModelProfile>('models/profile?' + query, { signal: read.signal }),
    )
    if (!read.isCurrent()) return null
    if (
      result.engine_url !== url ||
      result.name !== model.name ||
      result.preset?.id !== template.presetId ||
      !result.compatibility.allows_submission
    )
      throw new Error('模型預設與此配方不符，請到模型庫核對登記；目前內容已保留。')
    profile.value = result
    return result
  }

  function applyRecipe(template: SimpleTemplate, preset?: ModelProfile | null) {
    if (template.family === 'flux') {
      const parts = Object.fromEntries(
        fluxMatches.value.map((part) => [part.role, part.model!.name]),
      )
      Object.assign(flux, newFlux(engineUrl.value), parts, {
        title: template.title,
        prompt: template.prompt,
        seed: template.seed,
        weight_dtype: 'fp8_e4m3fn',
        encoder_device: 'cpu',
      })
    } else if (template.family === 'krea2') {
      const [width, height] = kreaReadiness.value!.sizes[0]!
      Object.assign(krea2, newKrea2(engineUrl.value), {
        title: template.title,
        prompt: template.prompt,
        seed: template.seed,
        width,
        height,
      })
    } else {
      if (!preset?.preset) throw new Error('模型預設尚未確認。')
      const target = template.family === 'reference' ? reference : checkpoint
      const inputId = reference.image_asset_id
      Object.assign(
        target,
        template.family === 'reference' ? newReference() : newCreation(),
        preset.preset.settings,
        {
          engine_url: engineUrl.value,
          checkpoint: preset.name,
          title: template.title,
          prompt: template.prompt,
          negative_prompt: template.negative,
          seed: template.seed,
        },
      )
      if (template.task === 'lora') {
        checkpoint.loras = [
          { name: styleLora.value!.name, enabled: true, strength_model: 1, strength_clip: 1 },
        ]
      }
      if (template.task === 'reference') {
        reference.image_asset_id = inputId
        reference.reference_ids = inputId ? [inputId] : []
        for (const part of referenceMatches.value)
          reference[part.role === 'ipadapter' ? 'ipadapter_name' : 'clip_vision_name'] =
            part.model!.name
      }
    }
  }
  return {
    form,
    checkpoint,
    flux,
    reference,
    kreaReadiness,
    needsProfile,
    engine,
    engineUrl,
    capabilities,
    profile,
    modelFor,
    styleLora,
    fluxMatches,
    referenceMatches,
    availability,
    requirements,
    repairCategory,
    prefillDescription,
    aspectRatios,
    applyRecipe,
    readProfile,
    refreshInventory,
    clearInventory,
    generationWorkflow: computed(() => workflow[selected.value.family]),
    advancedForm: (): SimpleForm => JSON.parse(JSON.stringify(form.value)),
  }
}
