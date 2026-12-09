import { findGithub, listRemoteRepos } from '../../utils/github/client'
import { decrypt } from '../../utils/crypto'
import { apiError } from '../../utils/http'
import { requireBrand } from '../../utils/scope'

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const row = await findGithub(user.id, brand.id)
  if (!row?.tokenEnc) apiError(400, 'Koppel eerst GitHub.')
  const repos = await listRemoteRepos(decrypt(row.tokenEnc))
  return {
    repos: repos.map(repo => ({
      fullName: repo.fullName,
      private: repo.private,
      defaultBranch: repo.defaultBranch,
      canPush: repo.canPush,
      description: repo.description,
    })),
  }
})
