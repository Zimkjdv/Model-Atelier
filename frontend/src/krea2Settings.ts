import type { TemplateContext, TemplateSelection } from './templateContext'

export const krea2WorkflowId = 'krea2-turbo-text2image-v1'
export const krea2PendingKey = 'atelier-pending-krea2-submission'

export type Krea2Form = {
  workflow_id: typeof krea2WorkflowId
  engine_url: string
  title: string
  prompt: string
  seed: string
  width: number
  height: number
  template_selection?: TemplateSelection
}

export type Krea2Workflow = {
  id: string
  sizes: [number, number][]
  sampling: { steps: number; cfg: number; sampler_name: string; scheduler: string }
  components: { name: string }[]
}

export type Krea2Readiness = Krea2Workflow & {
  engine_url: string
  ready: boolean
  message: string | null
}

export type Krea2RestoredSettings = {
  settings: Krea2Form
  template_context?: TemplateContext | null
}

export const newKrea2 = (engine_url = ''): Krea2Form => ({
  workflow_id: krea2WorkflowId,
  engine_url,
  title: 'Krea 2 草稿',
  prompt: '',
  seed: '0',
  width: 1024,
  height: 1024,
})
