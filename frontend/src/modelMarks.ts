import { reactive, ref, type InjectionKey } from 'vue'
import { simpleModelTemplates, type ListedModel } from './simpleCreation'
import { simpleExamplePreviews } from './simpleExamples'

export type Model = Pick<ListedModel, 'name' | 'architecture' | 'sha256'> & { source_url?: string }
export type ComponentChoice = {
  target: 'control' | 'reference' | 'lora'
  engine: string
  name: string
  role?: string
  identity: string
}
export const applyComponent: InjectionKey<(choice: ComponentChoice) => void> =
  Symbol('applyComponent')
type Mark = { favorite?: boolean; cover?: string }
const cache = reactive(new Map<string, Mark>())
export const marksError = ref('')
export function modelKey(engine: string | undefined, category: string, model: Model) {
  return (
    'atelier-model-v1:' +
    JSON.stringify([engine, category, model.name, model.source_url || '', model.sha256 || ''])
  )
}
export function mark(key: string): Mark {
  if (!cache.has(key)) {
    let value: Mark = {}
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '{}')
      value = {
        favorite: saved.favorite === true,
        cover: typeof saved.cover === 'string' ? saved.cover : undefined,
      }
    } catch {
      marksError.value = '無法讀取模型偏好，暫時使用預設顯示。'
    }
    cache.set(key, value)
  }
  return cache.get(key)!
}
export function changeMark(key: string, patch: Mark) {
  const value = { ...mark(key), ...patch }
  cache.set(key, value)
  try {
    localStorage.setItem(key, JSON.stringify(value))
    marksError.value = ''
  } catch {
    marksError.value = '瀏覽器無法保存模型偏好，目前的變更只在本次有效。'
  }
}
export function coverUrl(key: string, model: Model, checkpoint: boolean) {
  const custom = mark(key).cover
  if (custom !== undefined)
    return custom
      ? '/api/artworks/' + encodeURIComponent(custom) + '/image?thumbnail=true&cover=true'
      : undefined
  if (!checkpoint || !model.sha256 || model.architecture !== 'sdxl') return
  const recipe = simpleModelTemplates.find(
    (item) => item.family === 'checkpoint' && item.manifest?.sha256 === model.sha256,
  )
  return recipe && simpleExamplePreviews[recipe.id]
}
