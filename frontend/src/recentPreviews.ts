import { shallowReactive } from 'vue'

// Never contact a remote engine just to fill the strip. Keep a small, session-only
// copy of outputs that were actually displayed, keyed by job and output index.
export const recentPreviews = shallowReactive(new Map<string, string>())

export function rememberPreview(id: string, image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, 192 / Math.max(image.naturalWidth, image.naturalHeight))
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
  const context = canvas.getContext('2d')
  if (!context) return
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  recentPreviews.delete(id)
  recentPreviews.set(id, canvas.toDataURL('image/webp', 0.8))
  if (recentPreviews.size > 18) recentPreviews.delete(recentPreviews.keys().next().value!)
}
