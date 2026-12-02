import templates from 'virtual:simple-recipes'
import type { TemplateSelection } from './templateContext'
import type { ReferenceForm } from './adapterSettings'
import fluxSource from '../../models/flux1-schnell-plan.json?raw'
import type { CreationForm } from './creationSettings'
import type { FluxForm } from './fluxSettings'
import type { Krea2Form } from './krea2Settings'

type Manifest = { filename: string; sha256: string }
export type SimpleTemplateId = TemplateSelection['template_id']
export type SimpleFamily = 'checkpoint' | 'flux' | 'reference' | 'krea2'
export type SimpleTransfer = {
  token: number
  settings: CreationForm | FluxForm | ReferenceForm | Krea2Form
  templateSelection?: TemplateSelection | null
}
export type SimpleTemplate = {
  id: SimpleTemplateId
  modelId: string
  task?: 'lora' | 'reference'
  version: number
  reference: string
  title: string
  model: string
  description: string
  note: string
  family: SimpleFamily
  presetId?: string
  manifest?: Manifest
  lora?: Manifest
  referenceParts?: [Manifest, Manifest]
  prompt: string
  negative: string
  seed: string
}

export const simpleTemplates = templates
export const simpleModelTemplates = templates.filter(
  (item) => !item.task && item.id === item.modelId,
)
export const simpleStyleTemplates = simpleTemplates.filter((item) => item.task)
export function simpleReferenceParts(template: SimpleTemplate) {
  if (!template.referenceParts) return []
  const [adapter, vision] = template.referenceParts
  return [
    { ...adapter, role: 'ipadapter', family: 'sdxl-plus-vit-h', architecture: 'sdxl' },
    { ...vision, role: 'clip_vision', family: 'clip-vit-h-14', architecture: 'other' },
  ]
}

export const simpleFluxComponents: {
  role: 'diffusion_model' | 'clip_l' | 't5xxl' | 'vae'
  category: string
  filename: string
  sha256: string
}[] = JSON.parse(fluxSource).components

export type ListedModel = {
  name: string
  listed: boolean
  architecture?: string
  sha256?: string
}

// A filename alone must never select another model variant.
export function matchSimpleModel(
  models: ListedModel[],
  expected: Manifest,
  architecture?: string,
): ListedModel | undefined {
  const matches = models.filter(
    (model) =>
      model.listed &&
      model.sha256 === expected.sha256 &&
      (!architecture || model.architecture === architecture),
  )
  return (
    matches.find((model) => model.name === expected.filename) ||
    matches.sort((a, b) => a.name.localeCompare(b.name))[0]
  )
}
