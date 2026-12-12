import {
  computed,
  inject,
  onBeforeUnmount,
  onDeactivated,
  provide,
  reactive,
  ref,
  shallowRef,
  type InjectionKey,
} from 'vue'
import { api } from './apiClient'
import type { Job } from './jobEvents'

export type Output = {
  index: number
  filename: string
  saved: boolean
  local_available: boolean
  thumbnail_available: boolean
  artwork_id: string | null
  revision: number | null
  favorite: boolean
  width: number | null
  height: number | null
  seed?: string | null
}

export const openResultArtwork: InjectionKey<(jobId: string, artworkId: string) => void> =
  Symbol('openResultArtwork')
const stageKey: InjectionKey<ReturnType<typeof createStage>> = Symbol('resultStage')

// The canvas and the history panel are siblings. An output index only has meaning
// together with its job, and each cached studio has its own selection.
function createStage(onSelect?: () => void) {
  const selection = ref({ id: '', index: 0 })
  const recent = shallowRef<Job[]>([])
  const manifests = reactive(new Map<string, { revision?: number; items: Output[] }>())
  const pending = new Map<
    string,
    { revision?: number; controller: AbortController; promise: Promise<Output[]> }
  >()
  const entries = computed(() =>
    recent.value.flatMap((job) => {
      const items = manifests.get(job.id)?.items
      return (items?.length ? items : [undefined]).map((output) => ({
        job,
        index: output?.index ?? 0,
        output,
      }))
    }),
  )
  function select(id: string, index = 0) {
    selection.value = { id, index }
    onSelect?.()
  }
  function invalidate(id: string) {
    pending.get(id)?.controller.abort()
    pending.delete(id)
    manifests.delete(id)
  }
  function clear() {
    for (const id of pending.keys()) invalidate(id)
    manifests.clear()
  }
  onBeforeUnmount(clear)
  onDeactivated(clear)
  // The strip may read manifests, never full images. Share an in-flight read with the canvas.
  async function read(job: Job) {
    const { id, revision } = job
    const cached = manifests.get(id)
    if (cached && cached.revision === revision) return cached.items
    const current = pending.get(id)
    if (current && current.revision === revision) return current.promise
    invalidate(id)
    const controller = new AbortController()
    const promise = api<{ job_id?: string; items: Output[] }>(
      'jobs/' + id + '/results',
      'GET',
      undefined,
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) throw new DOMException('讀取已取消', 'AbortError')
        if (
          (result.job_id && result.job_id !== id) ||
          !Array.isArray(result.items) ||
          !result.items.length
        )
          throw new Error('此任務沒有可顯示的結果圖片。')
        const items = result.items.map((output, index) => ({
          ...output,
          index: output.index ?? index,
        }))
        manifests.set(id, { revision, items })
        return manifests.get(id)!.items
      })
      .finally(() => {
        if (pending.get(id)?.controller === controller) pending.delete(id)
      })
    pending.set(id, { revision, controller, promise })
    return promise
  }
  function populate(jobs: Job[], activeId?: string) {
    recent.value = jobs
    const keep = new Set([...jobs.map((job) => job.id), activeId])
    for (const id of [...manifests.keys(), ...pending.keys()]) if (!keep.has(id)) invalidate(id)
    for (const job of jobs)
      void read(job).catch(() => {
        /* The fallback tile still opens the job. */
      })
  }
  return { selection, entries, select, read, populate, manifests }
}
export function provideResultStage(onSelect?: () => void) {
  const stage = createStage(onSelect)
  provide(stageKey, stage)
  return stage
}
export function useResultStage() {
  return inject(stageKey, createStage, true)
}
