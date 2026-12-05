import { JPEG_QUALITY, MAX_IMAGE_EDGE, ScanError, type ScanInput } from './types'

/**
 * Re-encodes the photo through a canvas. This downsizes it for the provider and
 * drops all metadata (EXIF, GPS, device model) because only pixels survive.
 */
export async function prepareImage(file: Blob): Promise<ScanInput> {
  if (!file.type.startsWith('image/')) throw new ScanError('unsupported-image')

  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    throw new ScanError('unsupported-image', 'image pipeline unavailable')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ScanError('unsupported-image')
  }

  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new ScanError('unsupported-image')
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()

  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  return { dataUrl, mimeType: 'image/jpeg' }
}

export function base64FromDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',')
  return comma === -1 ? dataUrl : dataUrl.slice(comma + 1)
}
