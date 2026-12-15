# Changelog

## [0.1.2](https://github.com/compressor-app/compressor-payload/compare/v0.1.1...v0.1.2) (2026-12-15)


### Bug Fixes

* compressing existing files stops when the quota runs out and leaves the remaining files for later ([79b60e8](https://github.com/compressor-app/compressor-payload/commit/79b60e81909e57db846e1a28a2e8a21fcbc64b5f))

## [0.1.1](https://github.com/compressor-app/compressor-payload/compare/v0.1.0...v0.1.1) (2026-12-15)


### Bug Fixes

* the timeout limits the whole wait for a file, including retries ([b939d08](https://github.com/compressor-app/compressor-payload/commit/b939d08cc335852be32283232b6904e35c8e1b9d))

## 0.1.0 (2026-12-15)


### Features

* Payload plugin for Compressor, which compresses uploads and their image sizes, with an admin panel ([1acdc6c](https://github.com/compressor-app/compressor-payload/commit/1acdc6c9368095de15d65bcc89adae7588481573))


### Bug Fixes

* existing files in cloud storage are read through the storage adapter ([0d46ff6](https://github.com/compressor-app/compressor-payload/commit/0d46ff63850f9b8c65f2fd8751ae35b80e075838))
* file sizes are shown in the same units as the rest of the admin panel ([0b62166](https://github.com/compressor-app/compressor-payload/commit/0b6216672627395656337ae9abce2bd895985415))
