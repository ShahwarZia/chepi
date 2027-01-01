import { shallowReactive } from 'vue'

/** Photos are stored as JPEGs, cut-outs as PNGs. The first byte tells them apart. */
export function toBlob(picture: ArrayBuffer): Blob {
  const isPng = new Uint8Array(picture, 0, 1)[0] === 0x89
  return new Blob([picture], { type: isPng ? 'image/png' : 'image/jpeg' })
}

/** Gives pictures an address that the page can show, and frees the memory afterwards. */
export class PictureUrls {
  private readonly urls = shallowReactive(new Map<string, string>())

  readonly get = (id: string): string | undefined => this.urls.get(id)

  add(id: string, picture: ArrayBuffer): void {
    if (!this.urls.has(id)) this.urls.set(id, URL.createObjectURL(toBlob(picture)))
  }

  clear(): void {
    for (const url of this.urls.values()) URL.revokeObjectURL(url)
    this.urls.clear()
  }
}
