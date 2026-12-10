import { requireBrand } from '../../utils/scope'
import { apiError } from '../../utils/http'
import { saveMedia } from '../../utils/media'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const parts = await readMultipartFormData(event)
  const file = parts?.find(part => part.name === 'file' && part.data?.length)
  if (!file?.data) apiError(400, 'Bestand ontbreekt')
  const mime = sniffedMime(file.data) || ''
  const isImage = mime.startsWith('image/')
  const isVideo = mime.startsWith('video/')
  if (!isImage && !isVideo) apiError(400, 'Alleen afbeeldingen en video\'s')
  const max = isVideo ? 80_000_000 : 8_000_000
  if (file.data.length > max) apiError(400, 'Bestand is te groot')
  const source = String(getQuery(event).source || 'upload')
  const assetId = await saveMedia({
    userId: user.id,
    brandId: brand.id,
    bytes: file.data,
    mime,
    source: source === 'edited' ? 'edited' : 'upload',
    extension: extensionFromName(file.filename || '', mime),
  })
  return { id: assetId }
})

function sniffedMime(bytes: Buffer) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 6 && (bytes.subarray(0, 6).toString() === 'GIF87a' || bytes.subarray(0, 6).toString() === 'GIF89a')) return 'image/gif'
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString() === 'ftyp') {
    const brand = bytes.subarray(8, 12).toString()
    if (brand.startsWith('qt')) return 'video/quicktime'
    return 'video/mp4'
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm'
  return ''
}

function extensionFromName(filename: string, mime: string) {
  const match = filename.match(/\.(png|jpe?g|webp|gif|mp4|mov|webm)$/i)
  const extension = match?.[1]
  if (extension) return `.${extension.toLowerCase().replace('jpeg', 'jpg')}`
  if (mime === 'image/png') return '.png'
  if (mime === 'image/jpeg') return '.jpg'
  if (mime === 'video/mp4') return '.mp4'
  return '.bin'
}
