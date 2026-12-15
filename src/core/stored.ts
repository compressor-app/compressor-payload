import type { PayloadRequest, SanitizedCollectionConfig } from 'payload'

import fs from 'fs/promises'
import path from 'path'

type StoredDoc = { filename?: null | string; url?: null | string }

/** Reads the bytes of a file that is already stored, from disk or through its URL. */
export const readStored = async ({
  collection,
  doc,
  req,
}: {
  collection: SanitizedCollectionConfig
  doc: StoredDoc
  req: PayloadRequest
}): Promise<Buffer> => {
  if (!doc.filename) {
    throw new Error('The document has no file.')
  }

  if (!collection.upload.disableLocalStorage) {
    const directory = path.resolve(collection.upload.staticDir || collection.slug)

    return fs.readFile(path.join(directory, path.basename(doc.filename)))
  }

  if (!doc.url) {
    throw new Error('The document has no URL to read the file from.')
  }

  const origin = req.payload.config.serverURL || (req.url ? new URL(req.url).origin : '')
  const headers = new Headers()

  for (const name of ['authorization', 'cookie']) {
    const value = req.headers.get(name)

    if (value) {
      headers.set(name, value)
    }
  }

  const target = new URL(doc.url, origin || undefined)
  const response = await fetch(target, {
    // Credentials only go to the site itself.
    headers: origin && target.origin === new URL(origin).origin ? headers : undefined,
  })

  if (!response.ok) {
    throw new Error(`The file could not be read (HTTP ${response.status}).`)
  }

  return Buffer.from(await response.arrayBuffer())
}
