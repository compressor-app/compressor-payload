# Compressor for Payload

[![npm](https://img.shields.io/npm/v/@compressor-app/payload-plugin.svg)](https://www.npmjs.com/package/@compressor-app/payload-plugin) [![CI](https://github.com/compressor-app/compressor-payload/actions/workflows/ci.yml/badge.svg)](https://github.com/compressor-app/compressor-payload/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **Try Compressor free.** Every account starts with 200 MB of compression and full API access. No credit card needed. [Create a free account](https://app.compressor.app/signup?utm_source=github&utm_medium=readme&utm_campaign=compressor-payload)

[![Watch the 32-second video: Compressor for Payload](https://compressor.app/assets/images/videos/payload-play.jpg)](https://compressor.app/videos/payload)

The official [Payload](https://payloadcms.com) plugin for the [Compressor API](https://compressor.app/docs/api/getting-started).
Files are compressed when they are uploaded to a collection: the file itself and every image size Payload generates from it. Images, PDF documents, audio and video, on local disk and with storage adapters.

- **On upload.** The file is compressed after Payload has resized, cropped or converted it, and before it is stored. An upload never fails because of the plugin: if a file cannot be compressed, it is stored as it is and the reason is recorded.
- **Image sizes too.** The sizes in `imageSizes` are the files your pages serve. Each of them is compressed, not only the original.
- **Nothing to install on the server.** The work is done by the API. The plugin has one dependency, the Compressor SDK.
- **In the admin panel.** A Compression panel on every file, a Compression column in the list, and a Compressor page with what was saved, what is left of your quota and a button that compresses the files you already have.
- **Existing files.** One button compresses what was uploaded before the plugin. It needs no job runner.

## Requirements

- Payload 3.95 or later
- Node.js 22 or later
- A Compressor API key

## Installation

```sh
pnpm add @compressor-app/payload-plugin
```

Add the plugin to your Payload config:

```ts
import { compressor } from '@compressor-app/payload-plugin'
import { buildConfig } from 'payload'

export default buildConfig({
  // ...
  plugins: [compressor()],
})
```

Give it your API key, which is on the API Keys page of the [dashboard](https://app.compressor.app), in the environment:

```ini
COMPRESSOR_API_KEY=your-api-key
```

Then let Payload pick up the admin components and the new fields:

```sh
pnpm payload generate:importmap
pnpm payload generate:types
```

The plugin adds a `compressor` group to each collection it compresses. With Postgres or SQLite in production, create a migration for it (`pnpm payload migrate:create`).

That is all: new uploads are compressed from now on. Without an API key the plugin stores files as they are.

## Options

Every option is optional.

```ts
compressor({
  // Only these upload collections. By default every upload collection.
  collections: { media: true },

  // Compression per kind of file: 'medium', 'high' or 'ultra', or false to
  // leave that kind alone.
  image: 'high',
  document: 'high',
  audio: 'high',
  video: false,

  // Also compress the image sizes Payload generates.
  imageSizes: true,

  // Compress files when they are uploaded. With false, files are only
  // compressed from the admin panel.
  onUpload: true,

  // The longest an upload waits for one file, in milliseconds.
  timeout: 120_000,

  // Defaults to the environment variable COMPRESSOR_API_KEY.
  apiKey: process.env.COMPRESSOR_API_KEY,

  // Turns the plugin off and keeps its fields, so the schema does not change.
  disabled: false,
})
```

| Option | Default | What it does |
| --- | --- | --- |
| `collections` | every upload collection | `{ media: true }` compresses only `media`. `{ avatars: false }` compresses every upload collection but `avatars`. |
| `image` | `'high'` | Compression of images. |
| `document` | `'high'` | Compression of PDF documents. |
| `audio` | `'high'` | Compression of audio. |
| `video` | `false` | Compression of video. Off by default, because a video can take minutes and the upload waits for it. Videos can still be compressed from the admin panel. |
| `imageSizes` | `true` | Compress the generated image sizes as well. |
| `onUpload` | `true` | Compress files when they are uploaded. |
| `timeout` | `120000` | The longest an upload waits for one file. After that the file is stored as it is. |
| `apiKey` | `COMPRESSOR_API_KEY` | The API key. |
| `disabled` | `false` | Turns the plugin off. |

The format of a file is never changed. To serve WebP or AVIF, use Payload's own `formatOptions`; the plugin then compresses the converted file.

## Admin panel

### Compression panel

Every file has a **Compression** panel in the sidebar: what was saved, the size before and after, and how many files were compressed (the original plus its image sizes). A file that is not compressed has a **Compress now** button, and a file that failed shows the reason and **Try again**.

### List column

The list of an upload collection has a **Compression** column: the saving, or "Not compressed", "Already optimal", "Skipped" or "Failed".

### Compressor page

**Compressor** in the navigation opens a page with:

- what compression saved in total, how many files are compressed, what is left of your quota, and the API key in use,
- for every collection how many files are compressed, already optimal, skipped, failed or not compressed yet,
- **Compress existing files**, which compresses the files that were uploaded before the plugin, a few at a time, with a progress bar. Keep the page open while it runs. You can stop it and continue later. If your quota runs out it stops, and the files that are left stay "Not compressed".

## What is stored

Each compressed collection gets a `compressor` group:

| Field | Example |
| --- | --- |
| `status` | `compressed`, `unchanged` (the file could not be made smaller), `skipped` or `failed` |
| `originalSize`, `compressedSize` | The size of the file before and after, in bytes |
| `savedBytes`, `savedPercent` | What was saved, with the image sizes included |
| `files` | How many files were compressed |
| `error` | Why a file failed or was skipped |
| `compressedAt` | When it was processed |

`filesize`, and the `filesize` of every image size, are the sizes after compression.

## How it works

Payload processes an upload first: it resizes, crops and converts the file and builds the image sizes. The plugin then sends each resulting file to the API and stores the smaller one in its place. This order matters: a file that was compressed before Payload re-encodes it would lose the saving.

With a storage adapter, the adapter uploads the files the plugin has already made smaller. The order of the plugins does not matter.

A file that Payload did not see, because the browser sent it straight to storage (`clientUploads`), is skipped.

Editing a document without a new file, such as changing its alt text, does not compress anything again.

## Endpoints

The admin panel uses three endpoints. They need a logged-in user and follow the access control of your collections.

| Endpoint | What it does |
| --- | --- |
| `POST /api/compressor/compress` | Compresses the file of one document. Body: `{ "collection": "media", "id": 1 }` |
| `POST /api/compressor/compress-pending` | Compresses the next files that were never processed. Body: `{ "limit": 3 }`. Returns how many are left. |
| `GET /api/compressor/overview` | The account, and counts and savings per collection |

## Development

```sh
pnpm install
pnpm test     # runs the plugin inside a real Payload with SQLite; the API is replaced by a stand-in
pnpm dev      # the admin panel on http://localhost:3000, with COMPRESSOR_API_KEY from dev/.env
```

## Support

Questions and bug reports are welcome in this repository's issues, or write to support@compressor.app. The plugin is built and maintained by the team behind Compressor.

## License

MIT. See [LICENSE](LICENSE).
