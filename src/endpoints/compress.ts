import type { PayloadHandler } from 'payload'

import type { ResolvedOptions } from '../types.js'

import { getClient, messageOf } from '../core/client.js'
import { processDocument } from '../core/process.js'

type Body = { collection?: unknown; id?: unknown }

/** POST /api/compressor/compress: compresses the file of one document. */
export const compressEndpoint =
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
      // An empty body is reported below.
    }

    const { id, collection } = body

    if (typeof collection !== 'string' || !options.collections.includes(collection)) {
      return Response.json({ error: 'This collection is not compressed.' }, { status: 400 })
    }

    if (typeof id !== 'string' && typeof id !== 'number') {
      return Response.json({ error: 'The document ID is missing.' }, { status: 400 })
    }

    try {
      const result = await processDocument({ id, slug: collection, mode: 'all', req })

      return Response.json({ compressor: result })
    } catch (error) {
      return Response.json({ error: messageOf(error) }, { status: 500 })
    }
  }
