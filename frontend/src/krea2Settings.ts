export const krea2WorkflowId = 'krea2-turbo-text2image-v1'

export type Krea2Form = {
  workflow_id: typeof krea2WorkflowId
  engine_url: string
  title: string
  prompt: string
  seed: string
  width: number
  height: number
}
