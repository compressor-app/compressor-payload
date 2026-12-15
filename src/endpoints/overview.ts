import type { PayloadHandler } from 'payload'

import type { CompressorData, CompressorStatus, ResolvedOptions } from '../types.js'

import { getClient, messageOf } from '../core/client.js'
import { NOT_PROCESSED } from './pending.js'

const STATUSES: CompressorStatus[] = ['compressed', 'unchanged', 'skipped', 'failed']
const PAGE = 500
const MAX_PAGES = 40

/** GET /api/compressor/overview: the account, and what was saved per collection. */
export const overviewEndpoint =
  (options: ResolvedOptions): PayloadHandler =>
  async (req) => {
    if (!req.user) {
      return Response.json({ error: 'You must be logged in.' }, { status: 401 })
    }

    const { payload, user } = req
    const client = getClient(options)

    let account: unknown = null
    let accountError: null | string = client ? null : 'No API key is set.'

    if (client) {
      try {
        const result = await client.account.get()

        account = { key: result.key, maxFileSize: result.account.max_file_size, quota: result.quota }
      } catch (error) {
        accountError = messageOf(error)
      }
    }

    const collections = await Promise.all(
      options.collections.map(async (slug) => {
        const collection = slug
        const config = payload.collections[collection]?.config
        const count = async (where?: Parameters<typeof payload.count>[0]['where']) =>
          (await payload.count({ collection, overrideAccess: false, user, where })).totalDocs

        const [total, pending, ...byStatus] = await Promise.all([
          count(),
          count(NOT_PROCESSED),
          ...STATUSES.map((status) => count({ 'compressor.status': { equals: status } })),
        ])

        let savedBytes = 0
        let originalBytes = 0
        let complete = true

        for (let page = 1; ; page++) {
          const result = await payload.find({
            collection,
            depth: 0,
            limit: PAGE,
            overrideAccess: false,
            page,
            select: { compressor: true },
            user,
            where: { 'compressor.status': { equals: 'compressed' } },
          })

          for (const doc of result.docs as { compressor?: CompressorData }[]) {
            const saved = doc.compressor?.savedBytes ?? 0
            const percent = doc.compressor?.savedPercent ?? 0

            savedBytes += saved
            originalBytes += percent > 0 ? Math.round((saved / percent) * 100) : 0
          }

          if (!result.hasNextPage) {
            break
          }

          if (page >= MAX_PAGES) {
            complete = false
            break
          }
        }

        const label = config?.labels?.plural

        return {
          slug,
          complete,
          counts: Object.fromEntries(STATUSES.map((status, index) => [status, byStatus[index]])),
          label: typeof label === 'string' ? label : slug,
          originalBytes,
          pending,
          savedBytes,
          total,
        }
      }),
    )

    return Response.json({
      account,
      accountError,
      collections,
      settings: {
        imageSizes: options.imageSizes,
        levels: options.levels,
        onUpload: options.onUpload,
      },
    })
  }
