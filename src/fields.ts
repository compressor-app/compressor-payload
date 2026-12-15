import type { Field } from 'payload'

export const PACKAGE = '@compressor-app/payload-plugin'

/**
 * The fields added to every compressed collection: a group with the result of
 * the compression, and a panel in the sidebar that shows it.
 */
export const compressorFields = (): Field[] => [
  {
    name: 'compressorPanel',
    type: 'ui',
    admin: {
      components: {
        Cell: `${PACKAGE}/client#CompressorCell`,
        Field: `${PACKAGE}/client#CompressorField`,
      },
      position: 'sidebar',
    },
    label: 'Compression',
  },
  {
    name: 'compressor',
    type: 'group',
    admin: {
      hidden: true,
      readOnly: true,
    },
    fields: [
      {
        name: 'status',
        type: 'select',
        index: true,
        options: [
          { label: 'Compressed', value: 'compressed' },
          { label: 'Already optimal', value: 'unchanged' },
          { label: 'Skipped', value: 'skipped' },
          { label: 'Failed', value: 'failed' },
        ],
      },
      { name: 'originalSize', type: 'number' },
      { name: 'compressedSize', type: 'number' },
      { name: 'savedBytes', type: 'number' },
      { name: 'savedPercent', type: 'number' },
      { name: 'files', type: 'number' },
      { name: 'error', type: 'text' },
      { name: 'compressedAt', type: 'date' },
    ],
    label: 'Compressor',
  },
]
