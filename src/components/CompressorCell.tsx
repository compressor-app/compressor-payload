'use client'

import type { DefaultCellComponentProps } from 'payload'

import React from 'react'

import type { CompressorData } from '../types.js'

import { formatBytes, formatPercent } from './format.js'

const labels: Record<string, string> = {
  failed: 'Failed',
  skipped: 'Skipped',
  unchanged: 'Already optimal',
}

/** The "Compression" column of the list view. */
export const CompressorCell: React.FC<DefaultCellComponentProps> = ({ rowData }) => {
  const data = (rowData as { compressor?: CompressorData } | undefined)?.compressor

  if (!data?.status) {
    return <span style={{ opacity: 0.6 }}>Not compressed</span>
  }

  if (data.status !== 'compressed') {
    return <span title={data.error ?? undefined}>{labels[data.status] ?? data.status}</span>
  }

  return (
    <span title={`${data.files ?? 1} file(s), ${formatBytes(data.savedBytes)} saved`}>
      −{formatPercent(data.savedPercent)} ({formatBytes(data.savedBytes)})
    </span>
  )
}
