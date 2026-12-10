import { useAdminPb } from '../utils/pb'

export default defineNitroPlugin(async () => {
  if (process.env.NODE_ENV === 'production') {
    const config = useRuntimeConfig()
    const password = String(config.pocketbaseAdminPassword || '')
    const key = String(config.encryptionKey || '')
    if (!password || password === 'motivait-local-admin' || password.length < 16) {
      throw new Error('POCKETBASE_ADMIN_PASSWORD moet in productie een eigen geheim van minstens 16 tekens zijn.')
    }
    if (key.length < 32 || key.startsWith('replace-with')) {
      throw new Error('ENCRYPTION_KEY moet in productie een eigen geheim van minstens 32 tekens zijn.')
    }
  }
  try {
    await useAdminPb()
  }
  catch (error) {
    console.error('PocketBase is niet bereikbaar. Lokaal start je met pnpm dev. In productie moet de pocketbase-service draaien.')
    throw error
  }
})