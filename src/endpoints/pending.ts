import type { PayloadHandler, Where } from 'payload'

import type { BulkRun, ResolvedOptions } from '../types.js'

import { getClient, messageOf } from '../core/client.js'
import { processDocument } from '../core/process.js'

export const NOT_PROCESSED: Where = {
  and: [{ 'compressor.status': { exists: false } }, { filename: { exists: true } }],
}

type Body = { limit?: unknown }

/**
 * POST /api/compressor/compress-pending: compresses the next few files that
 * were never processed, and says how many are left. The admin panel calls it
 * until nothing is left, so no job runner is needed. When the account is the
 * problem (no quota left, for example), it stops and `stopped` says why.
 */
export const pendingEndpoint =
  (options: ResolvedOptions): PayloadHandler =>
  async (req) => {
    if (!req.user) {
      return Response.json({ error: 'You must be logged in.' }, { status: 401 })
    }

    if (!getClient(options)) {
      return Response.json({ error: 'No API key is set.' }, { status: 400 })
    }

    let body: Body = {}

    try {
      body = (await req.json?.()) as Body
    } catch {
      // The defaults apply.
    }

    const limit = Math.min(Math.max(Number(body.limit) || 3, 1), 10)

    let processed = 0
    let failed = 0
    let savedBytes = 0
    let remaining = 0
    let lastError: null | string = null
    const bulk: BulkRun = { stopped: null }

    for (const slug of options.collections) {
      const collection = slug
      const room = limit - processed - failed

      const { docs, totalDocs } = await req.payload.find({
        collection,
        depth: 0,
        limit: Math.max(room, 1),
        overrideAccess: false,
        select: {},
        user: req.user,
        where: NOT_PROCESSED,
      })

      let handled = 0

      for (const doc of room > 0 ? docs : []) {
        if (bulk.stopped) {
          break
        }

        try {
          const result = await processDocument({ id: doc.id, slug, bulk, mode: 'pending', req })

          // Not handled: the file is still waiting to be compressed.
          if (bulk.stopped && !result.status) {
            break
          }

          // A document without a status would be found again and again.
          if (!result.status) {
            throw new Error('The file was not processed.')
          }

          savedBytes += result.savedBytes ?? 0
          processed += 1
        } catch (error) {
          lastError = messageOf(error)
          failed += 1

          await req.payload
            .update({
              id: doc.id,
              collection,
              context: { compressorSkip: true },
              data: { compressor: { error: lastError, status: 'failed' } },
              depth: 0,
            })
            .catch(() => undefined)
        }

        handled += 1
      }

      remaining += totalDocs - handled
    }

    return Response.json({ failed, lastError, processed, remaining, savedBytes, stopped: bulk.stopped })
  }
