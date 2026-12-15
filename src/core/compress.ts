import type { Compressor } from '@compressor-app/sdk'

import type { CompressionLevel, FileKind } from '../types.js'

export type CompressArgs = {
  buffer: Buffer
  client: Compressor
  filename: string
  kind: FileKind
  level: CompressionLevel
  timeout: number
}

export type CompressResult = {
  /** The smaller file, or the input when the API could not make it smaller. */
  buffer: Buffer
  changed: boolean
  originalSize: number
  size: number
}

/**
 * Sends one file to the API and returns the result. The format is never
 * changed, because Payload has already decided the name of the file.
 */
export const compress = async ({
  buffer,
  client,
  filename,
  kind,
  level,
  timeout,
}: CompressArgs): Promise<CompressResult> => {
  const job = await client.upload(
    buffer,
    { [kind]: { compression: level } },
    { filename, timeout },
  )

  const unchanged: CompressResult = {
    buffer,
    changed: false,
    originalSize: buffer.length,
    size: buffer.length,
  }

  if (!job.output || job.output.size >= buffer.length) {
    return unchanged
  }

  const result = await job.toBuffer()

  if (result.length === 0 || result.length >= buffer.length) {
    return unchanged
  }

  return { buffer: result, changed: true, originalSize: buffer.length, size: result.length }
}

/** Runs `task` over `items`, at most `limit` at a time, and keeps the order. */
export const mapLimit = async <T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = new Array<R>(items.length)
  let next = 0

  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index])
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))

  return results
}
