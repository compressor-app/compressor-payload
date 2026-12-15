import type { CollectionBeforeValidateHook } from 'payload'

import fs from 'fs/promises'

import type { BulkRun, CompressorData, PendingFile, ResolvedOptions } from '../types.js'

import { getClient, isAccountError, messageOf } from '../core/client.js'
import { compress, mapLimit } from '../core/compress.js'
import { kindOf } from '../core/kinds.js'
import { CONTEXT_BULK, CONTEXT_FILES, CONTEXT_FORCE, CONTEXT_SKIP } from '../types.js'

type SizeData = { filename?: null | string; filesize?: null | number; mimeType?: null | string }

/**
 * Compresses an uploaded file after Payload has processed it (resize, crop,
 * format, image sizes) and before it is stored. The smaller bytes are put where
 * storage adapters read them; a later hook writes them to local storage.
 */
export const beforeValidateHook =
  (options: ResolvedOptions): CollectionBeforeValidateHook =>
  async ({ context, data, req }) => {
    const file = req.file

    if (!file || !data || context[CONTEXT_SKIP]) {
      return data
    }

    // Set by the endpoints: "all" compresses every kind of file, "pending"
    // follows the settings for uploads.
    const forced = context[CONTEXT_FORCE] as 'all' | 'pending' | undefined

    if (!forced && !options.onUpload) {
      return data
    }

    // Only set while existing files are compressed.
    const bulk = context[CONTEXT_BULK] as BulkRun | undefined

    const record = (result: CompressorData) => {
      data.compressor = {
        compressedAt: new Date().toISOString(),
        compressedSize: null,
        error: null,
        files: null,
        originalSize: null,
        savedBytes: null,
        savedPercent: null,
        ...result,
      }

      return data
    }

    const client = getClient(options)

    if (!client) {
      return record({ error: 'No API key is set.', status: 'skipped' })
    }

    // A file the browser sent straight to cloud storage never reaches the server.
    if (file.clientUploadContext) {
      return record({ error: 'The file was uploaded directly to storage.', status: 'skipped' })
    }

    const mimeType = (data.mimeType as string | undefined) ?? file.mimetype
    const kind = kindOf(mimeType)
    const level = kind ? options.levels[kind] || (forced === 'all' ? 'high' : false) : false

    if (!kind || !level) {
      return record({ status: 'skipped' })
    }

    const filename = (data.filename as string | undefined) ?? file.name

    try {
      const original = file.tempFilePath ? await fs.readFile(file.tempFilePath) : file.data
      const pending: PendingFile[] = []

      const main = await compress({
        buffer: original,
        client,
        filename,
        kind,
        level,
        timeout: options.timeout,
      })

      if (main.changed) {
        if (file.tempFilePath) {
          await fs.writeFile(file.tempFilePath, main.buffer)
          file.size = main.size
        } else {
          req.file = { ...file, data: main.buffer, size: main.size }
        }

        data.filesize = main.size
        pending.push({ buffer: main.buffer, filename })
      }

      let before = main.originalSize
      let after = main.size
      let files = main.changed ? 1 : 0

      const uploadSizes = req.payloadUploadSizes
      const sizes = data.sizes as Record<string, SizeData> | undefined

      if (options.imageSizes && kind === 'image' && uploadSizes && sizes) {
        const names = Object.keys(uploadSizes).filter((name) => sizes[name]?.filename)

        const results = await mapLimit(names, 4, async (name) => {
          const size = sizes[name]

          try {
            return await compress({
              buffer: uploadSizes[name],
              client,
              filename: size.filename as string,
              kind: kindOf(size.mimeType) ?? kind,
              level,
              timeout: options.timeout,
            })
          } catch (error) {
            if (bulk && isAccountError(error)) {
              bulk.stopped = messageOf(error)
            }

            req.payload.logger.warn(
              `Compressor: the size "${name}" of ${filename} was not compressed: ${messageOf(error)}`,
            )

            return null
          }
        })

        results.forEach((result, index) => {
          const name = names[index]
          const size = sizes[name]

          if (!result) {
            return
          }

          before += result.originalSize
          after += result.size

          if (result.changed) {
            uploadSizes[name] = result.buffer
            size.filesize = result.size
            pending.push({ buffer: result.buffer, filename: size.filename as string })
            files += 1
          }
        })
      }

      context[CONTEXT_FILES] = pending

      const savedBytes = before - after

      return record({
        compressedSize: main.size,
        files,
        originalSize: main.originalSize,
        savedBytes,
        savedPercent: before > 0 ? Math.round((savedBytes / before) * 1000) / 10 : 0,
        status: files > 0 ? 'compressed' : 'unchanged',
      })
    } catch (error) {
      // The upload goes on with the file as it is.
      req.payload.logger.warn(`Compressor: ${filename} was not compressed: ${messageOf(error)}`)

      // Without a status the file stays "not compressed yet". This must not
      // throw: Payload has already deleted the stored file and writes it again
      // after this hook, so the update has to go through.
      if (bulk && isAccountError(error)) {
        bulk.stopped = messageOf(error)

        return record({ compressedAt: null, status: null })
      }

      return record({ error: messageOf(error), status: 'failed' })
    }
  }
