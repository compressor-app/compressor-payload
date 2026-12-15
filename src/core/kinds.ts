import type { FileKind } from '../types.js'

/** The kind of file the API options are chosen by, from a MIME type. */
export const kindOf = (mimeType: null | string | undefined): FileKind | null => {
  if (!mimeType) {
    return null
  }

  if (mimeType.startsWith('image/')) {
    return 'image'
  }

  if (mimeType.startsWith('video/')) {
    return 'video'
  }

  if (mimeType.startsWith('audio/')) {
    return 'audio'
  }

  if (mimeType === 'application/pdf') {
    return 'document'
  }

  return null
}
