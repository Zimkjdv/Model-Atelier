import { mark, type Model } from './modelMarks'
import { simpleModelTemplates } from './simpleCreation'
import { simpleExamplePreviews } from './simpleExamples'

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
