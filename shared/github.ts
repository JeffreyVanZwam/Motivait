export type GithubRepo = {
  owner: string
  name: string
  fullName: string
  private: boolean
  defaultBranch: string
  canPush: boolean
}

export type GithubStatus = {
  connected: boolean
  login: string | null
  active: string | null
  repos: GithubRepo[]
}

export function isRepoName(value: string) {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)
}
