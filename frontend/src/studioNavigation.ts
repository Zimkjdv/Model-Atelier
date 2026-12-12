import type { ComputedRef, InjectionKey } from 'vue'

export type Architecture = 'checkpoint' | 'flux' | 'krea2'
export const studioNavigation: InjectionKey<{
  architecture: ComputedRef<Architecture>
  destination: (family: Architecture) => string
  switchTo: (family: Architecture) => boolean
}> = Symbol('studioNavigation')
