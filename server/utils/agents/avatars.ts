import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { saveMedia } from '../media'

const imageName = /\.(jpe?g|png|webp|gif)$/i

function avatarsDir() {
  return join(process.cwd(), 'public', 'avatars')
}

export async function listPresetAvatars() {
  let names: string[] = []
  try {
    names = await readdir(avatarsDir())
  }
  catch {
    names = []
  }
  return names
    .filter(name => imageName.test(name) && !name.startsWith('.'))
    .sort((a, b) => a.localeCompare(b, 'nl'))
    .map(file => ({
      id: file.replace(/\.[^.]+$/, ''),
      url: `/avatars/${encodeURIComponent(file)}`,
    }))
}

export async function readPresetAvatar(id: string) {
  if (!/^[\w.-]+$/.test(id)) return null
  const presets = await listPresetAvatars()
  const preset = presets.find(item => item.id === id)
  if (!preset) return null
  const file = decodeURIComponent(preset.url.slice('/avatars/'.length))
  return readFile(join(avatarsDir(), file))
}

export async function frameAvatar(bytes: Buffer) {
  const sharp = (await import('sharp')).default
  return sharp(bytes).rotate().resize(720, 960, { fit: 'cover', position: 'attention' }).jpeg({ quality: 86 }).toBuffer()
}

export async function storeAvatar(userId: string, brandId: string, bytes: Buffer, name: string) {
  const framed = await frameAvatar(bytes)
  return saveMedia({
    userId,
    brandId,
    bytes: framed,
    mime: 'image/jpeg',
    source: 'upload',
    name,
  })
}
