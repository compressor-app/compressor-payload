import { Compressor } from '@compressor-app/sdk'

import type { ResolvedOptions } from '../types.js'

const clients = new Map<string, Compressor>()

/** The API client, or `null` when no API key is configured. */
export const getClient = (options: ResolvedOptions): Compressor | null => {
  const apiKey = options.apiKey ?? process.env.COMPRESSOR_API_KEY

  if (!apiKey) {
    return null
  }

  const cacheKey = `${apiKey}|${options.baseUrl ?? ''}`
  let client = clients.get(cacheKey)

  if (!client) {
    client = new Compressor({ apiKey, ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}) })
    clients.set(cacheKey, client)
  }

  return client
}

/**
 * Whether the API refused because of the account (the key, the quota, the rate
 * limit) or is unavailable: the next file would fail for the same reason.
 */
export const isAccountError = (error: unknown): boolean =>
  [401, 402, 403, 429, 503].includes((error as { status?: number } | null)?.status ?? 0)

/** A short message for the admin panel from whatever was thrown. */
export const messageOf = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error)

  return message.length > 300 ? `${message.slice(0, 297)}...` : message
}
