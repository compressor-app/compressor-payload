import type { Adapter } from '@payloadcms/plugin-cloud-storage/types'

/** What the adapter holds: the bytes of every file by its name. */
export const bucket = new Map<string, Buffer>()

/** A storage adapter that keeps files in memory, for the tests. */
export const memoryStorage: Adapter = () => ({
  name: 'memory',
  handleDelete: ({ filename }) => {
    bucket.delete(filename)
  },
  handleUpload: ({ file }) => {
    bucket.set(file.filename, Buffer.from(file.buffer))
  },
  staticHandler: (_req, { params }) => {
    const file = bucket.get(params.filename)

    return file
      ? new Response(new Uint8Array(file), { status: 200 })
      : new Response(null, { status: 404 })
  },
})
