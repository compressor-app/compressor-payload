import type { PayloadRequest, SanitizedCollectionConfig } from 'payload'

import fs from 'fs/promises'
import path from 'path'

type StoredDoc = {
  filename?: null | string
  id: number | string
  prefix?: null | string
  url?: null | string
}

/**
 * Asks the storage adapter for a file, the way Payload does when it serves one.
 * Returns `null` when the collection has no adapter that answers.
 */
const readFromAdapter = async ({
  collection,
  doc,
  req,
}: {
  collection: SanitizedCollectionConfig
  doc: StoredDoc
  req: PayloadRequest
}): Promise<Buffer | null> => {
  for (const handler of collection.upload.handlers ?? []) {
    const response = await handler(req, {
      doc,
      headers: new Headers(),
      params: {
        collection: collection.slug,
        filename: doc.filename as string,
        prefix: doc.prefix ?? undefined,
      },
    })

    if (!(response instanceof Response)) {
      continue
    }

    // Adapters with signed downloads answer with a redirect to the storage.
    const location = response.headers.get('location')
    const file =
      response.status >= 300 && response.status < 400 && location ? await fetch(location) : response

    if (!file.ok) {
      throw new Error(`The file could not be read from storage (HTTP ${file.status}).`)
    }

    return Buffer.from(await file.arrayBuffer())
  }

  return null
}

/** Reads the bytes of a file that is already stored: from disk, the adapter or its URL. */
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

  const stored = await readFromAdapter({ collection, doc, req })

  if (stored) {
    return stored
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
