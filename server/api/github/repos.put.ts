import { z } from 'zod'
import { isRepoName } from '~~/shared/github'
import { saveGithubRepos } from '../../utils/github/client'
import { parseInput } from '../../utils/http'
import { requireBrand } from '../../utils/scope'

const schema = z.object({
  fullNames: z.array(z.string().refine(isRepoName)).max(30),
  active: z.string().refine(value => value === '' || isRepoName(value)),
})

export default defineEventHandler(async (event) => {
  const { user, brand } = await requireBrand(event)
  const input = parseInput(schema, await readBody(event))
  return saveGithubRepos(user.id, brand.id, input.fullNames, input.active)
})
