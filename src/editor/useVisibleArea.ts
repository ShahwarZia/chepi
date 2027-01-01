import { onUnmounted, shallowRef, watch } from 'vue'

/** So long a keyboard needs at most to appear, in milliseconds. */
const PATIENCE = 600

/**
 * The part of the page that the keyboard leaves free, or null while there is no keyboard. Only the
 * visual viewport knows it: on iOS, the page itself stays as high as before.
 */
export function useVisibleArea(isWriting: () => boolean) {
  const area = shallowRef<{ height: number; top: number } | null>(null)
  const viewport = window.visualViewport
  let timer: ReturnType<typeof setTimeout> | undefined

  function measure() {
    area.value = viewport ? { height: viewport.height, top: viewport.offsetTop } : { height: window.innerHeight, top: 0 }
  }
  function moved() {
    if (area.value) measure()
  }

  function stop() {
    clearTimeout(timer)
    viewport?.removeEventListener('resize', measure)
    viewport?.removeEventListener('scroll', moved)
    area.value = null
  }

  watch(isWriting, (writing) => {
    stop()
    if (!writing) return
    viewport?.addEventListener('resize', measure)
    viewport?.addEventListener('scroll', moved)
    // With a real keyboard nothing appears on the screen.
    timer = setTimeout(measure, PATIENCE)
  })
  onUnmounted(stop)

  return area
}
