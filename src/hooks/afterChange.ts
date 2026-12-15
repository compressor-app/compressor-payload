import type { CollectionAfterChangeHook } from 'payload'

import fs from 'fs/promises'
import path from 'path'

import type { PendingFile } from '../types.js'

import { messageOf } from '../core/client.js'
import { CONTEXT_FILES } from '../types.js'

/**
 * Local storage is written from buffers Payload prepared before the upload
 * hook ran, so the compressed files are written over them here. Storage
 * adapters need nothing: they read the bytes the upload hook replaced.
 */
export const afterChangeHook: CollectionAfterChangeHook = async ({
  collection,
  context,
  doc,
  req,
}) => {
  const pending = context[CONTEXT_FILES] as PendingFile[] | undefined

  delete context[CONTEXT_FILES]

  if (!pending?.length || collection.upload.disableLocalStorage) {
    return doc
  }

  const directory = path.resolve(collection.upload.staticDir || collection.slug)

  await Promise.all(
    pending.map(async ({ buffer, filename }) => {
      try {
        await fs.writeFile(path.join(directory, path.basename(filename)), buffer)
      } catch (error) {
        req.payload.logger.error(
          `Compressor: ${filename} could not be written to ${directory}: ${messageOf(error)}`,
        )
      }
    }),
  )

  return doc
}
