import { compressor } from '@compressor-app/payload-plugin'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { cloudStoragePlugin } from '@payloadcms/plugin-cloud-storage'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { devUser } from './helpers/credentials.js'
import { memoryStorage } from './helpers/memoryStorage.js'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)
const test = process.env.NODE_ENV === 'test'

if (!process.env.ROOT_DIR) {
  process.env.ROOT_DIR = dirname
}

export default buildConfig({
  admin: {
    importMap: {
      baseDir: path.resolve(dirname),
    },
    user: 'users',
  },
  collections: [
    {
      slug: 'users',
      auth: true,
      fields: [],
    },
    {
      slug: 'media',
      access: { read: () => true },
      fields: [{ name: 'alt', type: 'text' }],
      upload: {
        imageSizes: [
          { name: 'thumbnail', width: 320 },
          { name: 'card', height: 480, width: 640 },
        ],
        staticDir: path.resolve(dirname, test ? 'media-test' : 'media'),
      },
    },
    {
      slug: 'documents',
      fields: [],
      upload: {
        staticDir: path.resolve(dirname, test ? 'media-test-documents' : 'media-documents'),
      },
    },
    {
      slug: 'converted',
      fields: [],
      upload: {
        formatOptions: { format: 'webp', options: { quality: 90 } },
        staticDir: path.resolve(dirname, test ? 'media-test-converted' : 'media-converted'),
      },
    },
    // Two collections on a storage adapter: its plugin runs before the
    // compressor plugin for the first, and after it for the second.
    ...['remote-before', 'remote-after'].map((slug) => ({
      slug,
      fields: [],
      upload: { imageSizes: [{ name: 'thumbnail', width: 320 }] },
    })),
  ],
  db: sqliteAdapter({
    client: { url: `file:${path.resolve(dirname, test ? 'test.db' : 'dev.db')}` },
  }),
  editor: lexicalEditor(),
  onInit: async (payload) => {
    const { totalDocs } = await payload.count({ collection: 'users' })

    if (totalDocs === 0) {
      await payload.create({ collection: 'users', data: devUser })
    }
  },
  plugins: [
    cloudStoragePlugin({ collections: { 'remote-before': { adapter: memoryStorage } } }),
    compressor({
      collections: { converted: true, media: true, 'remote-after': true, 'remote-before': true },
      video: false,
    }),
    cloudStoragePlugin({ collections: { 'remote-after': { adapter: memoryStorage } } }),
  ],
  secret: process.env.PAYLOAD_SECRET || 'test-secret_key',
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
