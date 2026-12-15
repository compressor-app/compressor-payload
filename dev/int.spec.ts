import type { Payload } from 'payload'

import config from '@payload-config'
import fs from 'fs/promises'
import path from 'path'
import { createPayloadRequest, getPayload } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'

import { compress } from '../src/core/compress.js'
import { bucket } from './helpers/memoryStorage.js'

const api = vi.hoisted(() => ({
  calls: [] as { filename: string; options: unknown; size: number }[],
  /** How many more calls the quota allows. */
  left: Infinity,
  mode: 'half' as 'fail' | 'half' | 'same',
}))

// The API is replaced by one that returns the first half of every file.
vi.mock('@compressor-app/sdk', () => ({
  Compressor: class {
    account = {
      get: () =>
        Promise.resolve({
          account: { max_file_size: null },
          key: { name: 'test', prefix: 'abcd1234' },
          quota: { limit: 1000, remaining: 400, resets_at: null, used: 600 },
        }),
    }

    upload(buffer: Buffer, options: unknown, request: { filename: string }) {
      api.calls.push({ filename: request.filename, options, size: buffer.length })

      if (api.mode === 'fail') {
        return Promise.reject(new Error('Your quota is used up.'))
      }

      if (api.left-- <= 0) {
        return Promise.reject(Object.assign(new Error('Your quota is used up.'), { status: 402 }))
      }

      const result = api.mode === 'half' ? buffer.subarray(0, Math.floor(buffer.length / 2)) : buffer

      return Promise.resolve({
        output: { size: result.length },
        toBuffer: () => Promise.resolve(Buffer.from(result)),
      })
    }
  },
}))

const dirname = path.dirname(fileURLToPath(import.meta.url))
const mediaDir = path.resolve(dirname, 'media-test')

let payload: Payload
let png: Buffer

const upload = (name: string, data: Buffer, mimetype: string, context = {}) =>
  payload.create({
    collection: 'media',
    context,
    data: {},
    file: { name, data, mimetype, size: data.length },
  })

const post = async (route: string, body: unknown, user = true) => {
  const request = new Request(`http://localhost:3000/api${route}`, {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })

  const req = await createPayloadRequest({ config, request })

  if (user) {
    const { docs } = await payload.find({ collection: 'users', limit: 1 })

    req.user = { ...docs[0], collection: 'users' } as typeof req.user
  }

  const endpoint = payload.config.endpoints.find((item) => item.path === route)

  return endpoint!.handler(req)
}

beforeAll(async () => {
  process.env.COMPRESSOR_API_KEY = 'test-key'

  await fs.rm(path.resolve(dirname, 'test.db'), { force: true })
  await fs.rm(mediaDir, { force: true, recursive: true })

  payload = await getPayload({ config })

  // Noise, so that the PNG and its sizes are large enough to halve.
  const pixels = Buffer.alloc(900 * 700 * 3)

  for (let index = 0; index < pixels.length; index++) {
    pixels[index] = (index * 7919) % 251
  }

  png = await sharp(pixels, { raw: { channels: 3, height: 700, width: 900 } })
    .png()
    .toBuffer()
})

beforeEach(() => {
  api.calls.length = 0
  api.left = Infinity
  api.mode = 'half'
})

afterAll(async () => {
  await payload.destroy()
})

describe('uploads', () => {
  test('the file and its image sizes are compressed and stored', async () => {
    const doc = await upload('photo.png', png, 'image/png')

    expect(doc.compressor?.status).toBe('compressed')
    expect(doc.compressor?.files).toBe(3)
    expect(doc.compressor?.originalSize).toBe(png.length)
    expect(doc.filesize).toBe(Math.floor(png.length / 2))
    expect(doc.compressor?.savedPercent).toBeGreaterThan(49)

    const stored = await fs.readFile(path.join(mediaDir, doc.filename!))

    expect(stored.length).toBe(doc.filesize)
    expect(stored.equals(png.subarray(0, stored.length))).toBe(true)

    for (const name of ['thumbnail', 'card'] as const) {
      const size = doc.sizes![name]!
      const file = await fs.stat(path.join(mediaDir, size.filename!))

      expect(file.size).toBe(size.filesize)
    }

    expect(api.calls.map((call) => call.options)).toEqual(
      Array.from({ length: 3 }, () => ({ image: { compression: 'high' } })),
    )
  })

  test('a failure keeps the original file and records the reason', async () => {
    api.mode = 'fail'

    const doc = await upload('failed.png', png, 'image/png')

    expect(doc.compressor?.status).toBe('failed')
    expect(doc.compressor?.error).toBe('Your quota is used up.')
    expect(doc.filesize).toBe(png.length)
    expect((await fs.stat(path.join(mediaDir, doc.filename!))).size).toBe(png.length)
  })

  test('a file that cannot be made smaller is left alone', async () => {
    api.mode = 'same'

    const doc = await upload('same.png', png, 'image/png')

    expect(doc.compressor?.status).toBe('unchanged')
    expect(doc.compressor?.savedBytes).toBe(0)
    expect(doc.filesize).toBe(png.length)
  })

  test('video is skipped by default, and other files are never sent', async () => {
    const video = await upload('clip.mp4', Buffer.alloc(2048, 1), 'video/mp4')
    const text = await upload('notes.txt', Buffer.from('hello'), 'text/plain')

    expect(video.compressor?.status).toBe('skipped')
    expect(text.compressor?.status).toBe('skipped')
    expect(api.calls).toHaveLength(0)
  })

  test('a change without a new file leaves the result as it is', async () => {
    const doc = await upload('edit.png', png, 'image/png')
    const edited = await payload.update({ id: doc.id, collection: 'media', data: { alt: 'A' } })

    expect(edited.compressor?.status).toBe('compressed')
    expect(edited.compressor?.savedBytes).toBe(doc.compressor?.savedBytes)
    expect(api.calls).toHaveLength(3)
  })

  test('a file Payload converts to WebP is compressed after the conversion', async () => {
    const doc = await payload.create({
      collection: 'converted',
      data: {},
      file: { name: 'convert.png', data: png, mimetype: 'image/png', size: png.length },
    })

    expect(doc.mimeType).toBe('image/webp')
    expect(doc.filename).toMatch(/\.webp$/)
    expect(api.calls).toHaveLength(1)
    expect(api.calls[0]?.filename).toBe(doc.filename)
    expect(doc.compressor?.originalSize).toBe(api.calls[0]?.size)
    expect(doc.filesize).toBe(Math.floor(api.calls[0].size / 2))

    const stored = await fs.stat(path.resolve(dirname, 'media-test-converted', doc.filename))

    expect(stored.size).toBe(doc.filesize)
  })

  test('the timeout covers the whole call, with its retries', async () => {
    let signal: AbortSignal | undefined
    const client = {
      upload: (_buffer: Buffer, _options: unknown, request: { signal: AbortSignal }) => {
        signal = request.signal

        return new Promise(() => {})
      },
    } as unknown as Parameters<typeof compress>[0]['client']

    await expect(
      compress({
        buffer: png,
        client,
        filename: 'slow.png',
        kind: 'image',
        level: 'high',
        timeout: 50,
      }),
    ).rejects.toThrow('longer than 0.05 seconds')
    expect(signal?.aborted).toBe(true)
  })

  test('collections that were not chosen get no fields and no hook', async () => {
    const doc = await payload.create({
      collection: 'documents',
      data: {},
      file: { name: 'plain.png', data: png, mimetype: 'image/png', size: png.length },
    })

    expect('compressor' in doc).toBe(false)
    expect(api.calls).toHaveLength(0)
  })
})

describe.each(['remote-before', 'remote-after'] as const)('storage adapter: %s', (collection) => {
  const create = (name: string, context = {}) =>
    payload.create({
      collection,
      context,
      data: {},
      file: { name, data: png, mimetype: 'image/png', size: png.length },
    })

  test('the adapter receives the compressed file and image size', async () => {
    const doc = await create(`${collection}.png`)
    const size = doc.sizes!.thumbnail!

    expect(doc.compressor?.status).toBe('compressed')
    expect(doc.compressor?.files).toBe(2)
    expect(doc.filesize).toBe(Math.floor(png.length / 2))
    expect(bucket.get(doc.filename)?.length).toBe(doc.filesize)
    expect(bucket.get(size.filename)?.length).toBe(size.filesize)
  })

  test('an existing file is read from the adapter, compressed and replaced', async () => {
    const doc = await create(`${collection}-old.png`, { compressorSkip: true })

    expect(bucket.get(doc.filename)?.length).toBe(png.length)

    const response = await post('/compressor/compress', { id: doc.id, collection })
    const body = await response.json()

    expect(body.error).toBeUndefined()
    expect(body.compressor.status).toBe('compressed')

    const updated = await payload.findByID({ id: doc.id, collection })

    expect(updated.filename).toBe(doc.filename)
    expect(updated.filesize).toBe(Math.floor(png.length / 2))
    expect(bucket.get(doc.filename)?.length).toBe(updated.filesize)
    expect(bucket.get(updated.sizes!.thumbnail!.filename)?.length).toBe(
      updated.sizes!.thumbnail!.filesize,
    )
  })
})

describe('endpoints', () => {
  test('they need a logged-in user', async () => {
    const response = await post('/compressor/compress-pending', {}, false)

    expect(response.status).toBe(401)
  })

  test('existing files are compressed in batches until none is left', async () => {
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })

    for (const name of ['one.png', 'two.png', 'three.png']) {
      await upload(name, png, 'image/png', { compressorSkip: true })
    }

    const first = await (await post('/compressor/compress-pending', { limit: 2 })).json()

    expect(first).toMatchObject({ failed: 0, processed: 2, remaining: 1 })
    expect(first.savedBytes).toBeGreaterThan(0)

    const second = await (await post('/compressor/compress-pending', { limit: 2 })).json()

    expect(second).toMatchObject({ processed: 1, remaining: 0 })

    const { docs } = await payload.find({ collection: 'media' })

    expect(docs.map((doc) => doc.compressor?.status)).toEqual([
      'compressed',
      'compressed',
      'compressed',
    ])
    expect(docs.map((doc) => doc.filename).sort()).toEqual(['one.png', 'three.png', 'two.png'])
  })

  // In the local folder and in a storage adapter: the stored file must survive.
  test.each(['media', 'remote-before'] as const)(
    'it stops when the quota runs out and leaves the files that are left: %s',
    async (collection) => {
      for (const slug of ['media', 'remote-before', 'remote-after'] as const) {
        await payload.delete({ collection: slug, where: { id: { exists: true } } })
      }

      for (const name of ['q1.png', 'q2.png', 'q3.png']) {
        await payload.create({
          collection,
          context: { compressorSkip: true },
          data: {},
          file: { name, data: png, mimetype: 'image/png', size: png.length },
        })
      }

      const stored = (name: string) =>
        collection === 'media' ? fs.readFile(path.join(mediaDir, name)) : bucket.get(name)!

      // Enough for the first file with its image sizes.
      api.left = collection === 'media' ? 3 : 2

      const first = await (await post('/compressor/compress-pending', { limit: 10 })).json()

      expect(first).toMatchObject({
        failed: 0,
        processed: 1,
        remaining: 2,
        stopped: 'Your quota is used up.',
      })
      // One refused call, not one for every file.
      expect(api.calls).toHaveLength(collection === 'media' ? 4 : 3)

      const { docs } = await payload.find({ collection, where: { 'compressor.status': { exists: false } } })

      expect(docs).toHaveLength(2)

      for (const doc of docs) {
        expect(doc.compressor?.error ?? null).toBeNull()
        expect(doc.filesize).toBe(png.length)
        expect((await stored(doc.filename!)).equals(png)).toBe(true)
        expect((await stored(doc.sizes!.thumbnail!.filename!)).length).toBe(
          doc.sizes!.thumbnail!.filesize,
        )
      }

      api.left = Infinity

      const second = await (await post('/compressor/compress-pending', { limit: 10 })).json()

      expect(second).toMatchObject({ failed: 0, processed: 2, remaining: 0, stopped: null })
    },
  )

  test('other errors are recorded, and the run goes on', async () => {
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })
    await upload('bad1.png', png, 'image/png', { compressorSkip: true })
    await upload('bad2.png', png, 'image/png', { compressorSkip: true })
    api.mode = 'fail'

    const body = await (await post('/compressor/compress-pending', { limit: 10 })).json()

    expect(body).toMatchObject({ remaining: 0, stopped: null })

    const { docs } = await payload.find({ collection: 'media' })

    expect(docs.map((doc) => doc.compressor?.status)).toEqual(['failed', 'failed'])
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })

    api.mode = 'half'
    for (const name of ['a.png', 'b.png', 'c.png']) {
      await upload(name, png, 'image/png')
    }
    api.calls.length = 0
  })

  test('one document can be compressed, video included', async () => {
    const doc = await upload('later.mp4', Buffer.alloc(4096, 1), 'video/mp4')

    expect(doc.compressor?.status).toBe('skipped')

    const response = await post('/compressor/compress', { id: doc.id, collection: 'media' })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.compressor.status).toBe('compressed')
    expect(api.calls[0]?.options).toEqual({ video: { compression: 'high' } })
    expect((await fs.stat(path.join(mediaDir, 'later.mp4'))).size).toBe(2048)
  })

  test('a collection that is not compressed is refused', async () => {
    const response = await post('/compressor/compress', { id: 1, collection: 'documents' })

    expect(response.status).toBe(400)
  })

  test('the overview counts files and savings', async () => {
    const request = new Request('http://localhost:3000/api/compressor/overview')
    const req = await createPayloadRequest({ config, request })
    const { docs } = await payload.find({ collection: 'users', limit: 1 })

    req.user = { ...docs[0], collection: 'users' } as typeof req.user

    const endpoint = payload.config.endpoints.find((item) => item.path === '/compressor/overview')
    const body = await (await endpoint!.handler(req)).json()

    expect(body.account.key.name).toBe('test')
    const media = body.collections.find((item: { slug: string }) => item.slug === 'media')

    expect(body.collections).toHaveLength(4)
    expect(media).toMatchObject({ pending: 0, total: 4 })
    expect(media.counts.compressed).toBe(4)
    expect(media.savedBytes).toBeGreaterThan(0)
  })
})
