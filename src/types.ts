import type { CollectionSlug } from 'payload'

export type CompressionLevel = 'high' | 'medium' | 'ultra'

export type FileKind = 'audio' | 'document' | 'image' | 'video'

export type CompressorStatus = 'compressed' | 'failed' | 'skipped' | 'unchanged'

export type CompressorPluginOptions = {
  /** The API key. Defaults to the environment variable `COMPRESSOR_API_KEY`. */
  apiKey?: string
  /** Compression of audio files, or `false` to leave them alone. Defaults to `high`. */
  audio?: CompressionLevel | false
  /** Defaults to `https://api.compressor.app`. */
  baseUrl?: string
  /**
   * The upload collections to compress. By default every collection that has
   * `upload` set when the plugin runs.
   */
  collections?: Partial<Record<CollectionSlug, boolean>>
  /**
   * Turns the plugin off. The fields stay in the collections, so the database
   * schema does not change.
   */
  disabled?: boolean
  /** Compression of PDF documents, or `false` to leave them alone. Defaults to `high`. */
  document?: CompressionLevel | false
  /** Compression of images, or `false` to leave them alone. Defaults to `high`. */
  image?: CompressionLevel | false
  /** Also compress the image sizes Payload generates. Defaults to `true`. */
  imageSizes?: boolean
  /** Compress files when they are uploaded. Defaults to `true`. */
  onUpload?: boolean
  /** The longest an upload waits for one file, in milliseconds. Defaults to 120,000. */
  timeout?: number
  /**
   * Compression of video, or `false` to leave it alone. Defaults to `false`:
   * a video can take minutes, and the upload would wait for it. Videos can
   * still be compressed from the admin panel.
   */
  video?: CompressionLevel | false
}

export type ResolvedOptions = {
  apiKey: string | undefined
  baseUrl: string | undefined
  collections: string[]
  imageSizes: boolean
  levels: Record<FileKind, CompressionLevel | false>
  onUpload: boolean
  timeout: number
}

export type CompressorData = {
  compressedAt?: null | string
  compressedSize?: null | number
  error?: null | string
  files?: null | number
  originalSize?: null | number
  savedBytes?: null | number
  savedPercent?: null | number
  status?: CompressorStatus | null
}

/** What the upload hook leaves for the hook that writes to local storage. */
export type PendingFile = { buffer: Buffer; filename: string }

/** Where the upload hook reports a problem that stops "Compress existing files". */
export type BulkRun = { stopped: null | string }

export const CONTEXT_BULK = 'compressorBulk'
export const CONTEXT_FILES = 'compressorFiles'
export const CONTEXT_FORCE = 'compressorForce'
export const CONTEXT_SKIP = 'compressorSkip'
