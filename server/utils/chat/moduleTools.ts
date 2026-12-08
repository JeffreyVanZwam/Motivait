import { tool } from 'ai'
import { z } from 'zod'
import { platformLimits, socialPlatforms } from '~~/shared/platforms'
import { recentPerformance } from '../social/history'
import { accountDuplicate, comparableTargets } from '../social/posts'
import { createCampaign, createDraft, createPost, createStep, createTarget, listSiteArticles, listSocialAccounts } from '../store'

export function socialTools(userId: string, brandId: string, conversationId: string) {
  return {
    listAccounts: tool({
      description: 'Toon gekoppelde social accounts. Dit publiceert niets.',
      inputSchema: z.object({}),
      execute: async () => {
        const accounts = await listSocialAccounts(userId, brandId)
        return accounts.map(account => ({ platform: account.platform, name: account.displayName }))
      },
    }),
    getRecentPosts: tool({
      description: 'Lees recente geplaatste posts per account, met een prestatielabel dat alleen binnen dat account geldt.',
      inputSchema: z.object({}),
      execute: async () => recentPerformance(userId, brandId),
    }),
    proposePost: tool({
      description: 'Sla een conceptpost op met platformspecifieke tekst. Een bijna-duplicaat op één account wordt overgeslagen. Publiceert niets.',
      inputSchema: z.object({
        body: z.string(),
        imagePrompt: z.string().optional(),
        targets: z.array(z.object({
          platform: z.enum(socialPlatforms),
          body: z.string(),
          title: z.string().optional(),
        })).min(1),
      }),
      execute: async (input) => {
        const accounts = await listSocialAccounts(userId, brandId)
        const corpus = await comparableTargets(userId, brandId)
        const missing: string[] = []
        const skipped: Array<{ platform: string, reason: string }> = []
        const accepted: Array<{ accountId: string, platform: typeof input.targets[number]['platform'], body: string, title: string | null }> = []
        for (const target of input.targets) {
          const account = accounts.find(item => item.platform === target.platform)
          if (!account) {
            missing.push(target.platform)
            continue
          }
          const limit = platformLimits[target.platform]
          const body = target.body.slice(0, limit.body)
          const reason = accountDuplicate(body, account.id, corpus)
          if (reason) {
            skipped.push({ platform: target.platform, reason })
            continue
          }
          accepted.push({
            accountId: account.id,
            platform: target.platform,
            body,
            title: target.title?.slice(0, limit.title || 150) || null,
          })
        }
        const warning = skipped.map(item => `${item.platform}: ${item.reason}`).join('\n') || null
        if (!accepted.length) return { postId: null, duplicateWarning: warning, skippedPlatforms: skipped, missingPlatforms: missing }
        const postId = await createPost({
          userId,
          brandId,
          conversationId,
          body: input.body,
          status: 'draft',
          source: 'local',
          duplicateWarning: warning,
        })
        for (const target of accepted) {
          await createTarget({
            postId,
            accountId: target.accountId,
            platform: target.platform,
            body: target.body,
            title: target.title,
            status: 'draft',
          })
        }
        return { postId, duplicateWarning: warning, skippedPlatforms: skipped, missingPlatforms: missing }
      },
    }),
  }
}

export function seoTools(userId: string, brandId: string, conversationId: string) {
  return {
    listArticles: tool({
      description: 'Toon artikelen die al op de site staan.',
      inputSchema: z.object({}),
      execute: async () => {
        const articles = await listSiteArticles(userId, brandId)
        return articles.map(article => ({ title: article.title, url: article.url, excerpt: article.excerpt }))
      },
    }),
    saveArticleDraft: tool({
      description: 'Sla een SEO/GEO-artikelconcept op. Publiceert niets naar de website.',
      inputSchema: z.object({
        title: z.string(),
        slug: z.string(),
        metaTitle: z.string(),
        metaDescription: z.string(),
        markdown: z.string(),
        faq: z.array(z.object({ question: z.string(), answer: z.string() })),
        keywords: z.array(z.string()),
        internalLinks: z.array(z.object({ title: z.string(), url: z.string() })),
        geoNotes: z.string(),
        jsonLd: z.record(z.string(), z.unknown()),
      }),
      execute: async (input) => {
        const draftId = await createDraft({
          userId,
          brandId,
          conversationId,
          title: input.title,
          slug: input.slug,
          metaTitle: input.metaTitle,
          metaDescription: input.metaDescription,
          markdown: input.markdown,
          faq: input.faq,
          jsonLd: input.jsonLd,
          keywords: input.keywords,
          internalLinks: input.internalLinks,
          geoNotes: input.geoNotes,
        })
        return { draftId, title: input.title }
      },
    }),
  }
}

export function outreachTools(userId: string, brandId: string, conversationId: string) {
  return {
    saveOutreachPlan: tool({
      description: 'Sla een acquisitiecampagne met voorbeeldmails op als concept. Verstuurt niets.',
      inputSchema: z.object({
        name: z.string(),
        goal: z.string(),
        audience: z.string(),
        offer: z.string(),
        steps: z.array(z.object({
          delayHours: z.number().min(0),
          subject: z.string(),
          body: z.string(),
        })).min(1).max(6),
      }),
      execute: async (input) => {
        const campaignId = await createCampaign({
          userId,
          brandId,
          conversationId,
          name: input.name,
          goal: input.goal,
          audience: input.audience,
          offer: input.offer,
          status: 'draft',
        })
        for (const [index, step] of input.steps.entries()) {
          await createStep({
            campaignId,
            position: index,
            delayHours: step.delayHours,
            subject: step.subject,
            body: step.body,
          })
        }
        return { campaignId, steps: input.steps.length }
      },
    }),
  }
}
