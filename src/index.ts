import type { Config, Plugin } from 'payload'

import type { CompressorPluginOptions, ResolvedOptions } from './types.js'

import { compressEndpoint } from './endpoints/compress.js'
import { overviewEndpoint } from './endpoints/overview.js'
import { pendingEndpoint } from './endpoints/pending.js'
import { compressorFields, PACKAGE } from './fields.js'
import { afterChangeHook } from './hooks/afterChange.js'
import { beforeValidateHook } from './hooks/beforeValidate.js'

export type {
  CompressionLevel,
  CompressorData,
  CompressorPluginOptions,
  CompressorStatus,
} from './types.js'

/**
 * Compresses the files of upload collections with the Compressor API: the
 * uploaded file and every image size Payload generates from it.
 */
export const compressor =
  (pluginOptions: CompressorPluginOptions = {}): Plugin =>
  (config: Config): Config => {
    const chosen = pluginOptions.collections
    const slugs: string[] = []

    for (const collection of config.collections ?? []) {
      const selected = chosen ? chosen[collection.slug] : undefined
      const wanted = chosen && Object.values(chosen).some(Boolean) ? selected === true : selected !== false

      if (!collection.upload || !wanted) {
        continue
      }

      slugs.push(collection.slug)
      collection.fields = [...collection.fields, ...compressorFields()]
    }

    if (pluginOptions.disabled) {
      return config
    }

    const options: ResolvedOptions = {
      apiKey: pluginOptions.apiKey,
      baseUrl: pluginOptions.baseUrl,
      collections: slugs,
      imageSizes: pluginOptions.imageSizes ?? true,
      levels: {
        audio: pluginOptions.audio ?? 'high',
        document: pluginOptions.document ?? 'high',
        image: pluginOptions.image ?? 'high',
        video: pluginOptions.video ?? false,
      },
      onUpload: pluginOptions.onUpload ?? true,
      timeout: pluginOptions.timeout ?? 120_000,
    }

    for (const collection of config.collections ?? []) {
      if (!slugs.includes(collection.slug)) {
        continue
      }

      collection.hooks = {
        ...collection.hooks,
        afterChange: [...(collection.hooks?.afterChange ?? []), afterChangeHook],
        beforeValidate: [...(collection.hooks?.beforeValidate ?? []), beforeValidateHook(options)],
      }
    }

    config.endpoints = [
      ...(config.endpoints ?? []),
      { handler: compressEndpoint(options), method: 'post', path: '/compressor/compress' },
      { handler: pendingEndpoint(options), method: 'post', path: '/compressor/compress-pending' },
      { handler: overviewEndpoint(options), method: 'get', path: '/compressor/overview' },
    ]

    config.admin = {
      ...config.admin,
      components: {
        ...config.admin?.components,
        afterNavLinks: [
          ...(config.admin?.components?.afterNavLinks ?? []),
          `${PACKAGE}/client#CompressorNavLink`,
        ],
        views: {
          ...config.admin?.components?.views,
          compressor: {
            Component: `${PACKAGE}/rsc#CompressorView`,
            meta: { title: 'Compressor' },
            path: '/compressor',
          },
        },
      },
    }

    return config
  }
