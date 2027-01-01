/** Photos are stored as JPEGs, cut-outs as PNGs. The first byte tells them apart. */
export function toBlob(picture: ArrayBuffer): Blob {
  const isPng = new Uint8Array(picture, 0, 1)[0] === 0x89
  return new Blob([picture], { type: isPng ? 'image/png' : 'image/jpeg' })
}
