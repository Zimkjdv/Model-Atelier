import { computed, nextTick, ref, watch, type Ref } from 'vue'

type Size = { width: number; height: number }

export function useCanvasZoom(viewport: Ref<HTMLElement | undefined>, actual: Ref<Size | null>) {
  const bounds = ref<Size>()
  // A null scale follows the viewport. Explicit zoom stays in original pixel units.
  const manual = ref<number | null>(null)
  const fit = computed(() => {
    const area = bounds.value,
      image = actual.value
    if (!area?.width || !area.height || !image?.width || !image.height) return 0
    return Math.min(area.width / image.width, area.height / image.height)
  })
  const scale = computed(() => manual.value ?? fit.value)
  const min = computed(() => Math.min(1, fit.value))
  const max = computed(() => Math.max(1, fit.value) * 5)
  const pixels = computed(() => {
    const image = actual.value
    if (!image || !scale.value) return
    return { width: image.width * scale.value + 'px', height: image.height * scale.value + 'px' }
  })
  const canPan = computed(() => scale.value > fit.value + 0.00001)
  const dragging = ref(false)
  let drag: { id: number; x: number; y: number; left: number; top: number } | undefined
  function stop(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.id)) return
    const id = drag.id
    drag = undefined
    dragging.value = false
    if (viewport.value?.hasPointerCapture(id)) viewport.value.releasePointerCapture(id)
  }
  function start(event: PointerEvent) {
    const area = viewport.value
    if (!area || !canPan.value || !event.isPrimary || event.button !== 0) return
    area.setPointerCapture(event.pointerId)
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: area.scrollLeft,
      top: area.scrollTop,
    }
    dragging.value = true
  }
  function pan(event: PointerEvent) {
    const area = viewport.value
    if (!area || !drag || drag.id !== event.pointerId) return
    if (!(event.buttons & 1)) return stop(event)
    area.scrollLeft = drag.left + drag.x - event.clientX
    area.scrollTop = drag.top + drag.y - event.clientY
  }
  watch(
    viewport,
    (area, _, cleanup) => {
      bounds.value = undefined
      manual.value = null
      if (!area) return
      function measure() {
        bounds.value = { width: area!.clientWidth, height: area!.clientHeight }
      }
      measure()
      const observer = new ResizeObserver(measure)
      observer.observe(area)
      cleanup(() => {
        observer.disconnect()
        stop()
      })
    },
    { flush: 'post' },
  )
  function change(value: number | null) {
    const area = viewport.value
    if (!area || !actual.value) return
    stop()
    const x = (area.scrollLeft + area.clientWidth / 2) / area.scrollWidth
    const y = (area.scrollTop + area.clientHeight / 2) / area.scrollHeight
    manual.value = value
    nextTick(() => {
      area.scrollLeft = area.scrollWidth * x - area.clientWidth / 2
      area.scrollTop = area.scrollHeight * y - area.clientHeight / 2
    })
  }
  function step(direction: number) {
    const next = Math.max(min.value, Math.min(max.value, scale.value * 1.25 ** direction))
    change(Math.abs(next - fit.value) < 0.00001 ? null : next)
  }
  return {
    scale,
    pixels,
    canPan,
    dragging,
    start,
    pan,
    stop,
    change,
    step,
    canZoomOut: computed(() => scale.value > min.value + 0.00001),
    canZoomIn: computed(() => scale.value < max.value - 0.00001),
  }
}
