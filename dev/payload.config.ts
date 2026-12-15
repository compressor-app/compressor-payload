import { compressor } from '@compressor-app/payload-plugin'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { devUser } from './helpers/credentials.js'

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
  plugins: [compressor({ collections: { media: true }, video: false })],
  secret: process.env.PAYLOAD_SECRET || 'test-secret_key',
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
