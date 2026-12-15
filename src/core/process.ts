import type { PayloadRequest } from 'payload'

import type { BulkRun, CompressorData } from '../types.js'

import { CONTEXT_BULK, CONTEXT_FORCE } from '../types.js'
import { readStored } from './stored.js'

type UploadDoc = {
  compressor?: CompressorData | null
  filename?: null | string
  id: number | string
  mimeType?: null | string
  prefix?: null | string
  url?: null | string
}

/**
 * Compresses a file that is already stored: the file is given to Payload
 * again, so the upload hook compresses it and its image sizes are rebuilt.
 * With `bulk`, a problem with the account is reported there and not recorded.
 */
export const processDocument = async ({
  id,
  slug,
  bulk,
  mode,
  req,
}: {
  bulk?: BulkRun
  id: number | string
  mode: 'all' | 'pending'
  req: PayloadRequest
  slug: string
}): Promise<CompressorData> => {
  const { payload } = req
  const collection = payload.collections[slug]?.config

  if (!collection) {
    throw new Error(`Unknown collection "${slug}".`)
  }

  const doc = (await payload.findByID({
    id,
    collection: slug,
    depth: 0,
    overrideAccess: false,
    user: req.user,
  })) as UploadDoc

  const data = await readStored({ collection, doc, req })

  const updated = (await payload.update({
    id,
    collection: slug,
    context: { [CONTEXT_FORCE]: mode, ...(bulk ? { [CONTEXT_BULK]: bulk } : {}) },
    data: {},
    depth: 0,
    file: {
      name: doc.filename as string,
      data,
      mimetype: doc.mimeType || 'application/octet-stream',
      size: data.length,
    },
    overrideAccess: false,
    overwriteExistingFiles: true,
    user: req.user,
  })) as UploadDoc

  return updated.compressor ?? {}
}
