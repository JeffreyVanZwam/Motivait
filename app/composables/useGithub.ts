import type { GithubStatus } from '~~/shared/github'

export function useGithub() {
  const api = useRequestFetch()
  const status = useState<GithubStatus | null>('github-status', () => null)

  async function refresh() {
    status.value = await api<GithubStatus>('/api/github')
    return status.value
  }

  return { status, refresh }
}
