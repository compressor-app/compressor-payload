'use client'

import { Button, toast, useConfig, useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useRouter } from 'next/navigation.js'
import React, { useState } from 'react'

import type { CompressorData } from '../types.js'

import { formatBytes, formatPercent } from './format.js'

const KEYS = [
  'status',
  'originalSize',
  'compressedSize',
  'savedBytes',
  'savedPercent',
  'files',
  'error',
] as const

const row: React.CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  justifyContent: 'space-between',
  padding: '0.2rem 0',
}

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={row}>
    <span style={{ opacity: 0.7 }}>{label}</span>
    <strong>{value}</strong>
  </div>
)

/** The "Compression" panel in the sidebar of an upload document. */
export const CompressorField: React.FC = () => {
  const { id, collectionSlug } = useDocumentInfo()
  const { config } = useConfig()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [fresh, setFresh] = useState<CompressorData | null>(null)

  const stored = useFormFields(([fields]) => {
    const values: Record<string, unknown> = {}

    for (const key of KEYS) {
      values[key] = fields[`compressor.${key}`]?.value
    }

    return values as CompressorData
  })

  const data = fresh ?? stored
  const saved = Boolean(id)

  const run = async () => {
    setBusy(true)

    try {
      const response = await fetch(`${config.serverURL}${config.routes.api}/compressor/compress`, {
        body: JSON.stringify({ id, collection: collectionSlug }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const body = (await response.json()) as { compressor?: CompressorData; error?: string }

      if (!response.ok || !body.compressor) {
        throw new Error(body.error || 'The file could not be compressed.')
      }

      setFresh(body.compressor)

      if (body.compressor.status === 'compressed') {
        toast.success(`Saved ${formatBytes(body.compressor.savedBytes)}.`)
      } else if (body.compressor.status === 'failed') {
        toast.error(body.compressor.error || 'The file could not be compressed.')
      } else {
        toast.info('The file could not be made smaller.')
      }

      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The file could not be compressed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="field-type compressor-field" style={{ marginBottom: 'var(--base)' }}>
      <div className="field-label" style={{ paddingBottom: '0.4rem' }}>
        Compression
      </div>
      {!saved && <p style={{ margin: 0, opacity: 0.7 }}>The file is compressed when it is saved.</p>}
      {saved && data.status === 'compressed' && (
        <div>
          <Row
            label="Saved"
            value={`${formatBytes(data.savedBytes)} (${formatPercent(data.savedPercent)})`}
          />
          <Row
            label="File"
            value={`${formatBytes(data.originalSize)} → ${formatBytes(data.compressedSize)}`}
          />
          <Row label="Files compressed" value={String(data.files ?? 1)} />
        </div>
      )}
      {saved && data.status === 'unchanged' && (
        <p style={{ margin: 0 }}>Already optimal: the file could not be made smaller.</p>
      )}
      {saved && data.status === 'skipped' && (
        <p style={{ margin: 0 }}>{data.error || 'Skipped by the settings of the plugin.'}</p>
      )}
      {saved && data.status === 'failed' && (
        <p style={{ color: 'var(--theme-error-500)', margin: 0 }}>
          {data.error || 'The file could not be compressed.'}
        </p>
      )}
      {saved && !data.status && <p style={{ margin: 0, opacity: 0.7 }}>Not compressed yet.</p>}
      {saved && data.status !== 'compressed' && data.status !== 'unchanged' && (
        <Button
          buttonStyle="secondary"
          disabled={busy}
          margin={false}
          onClick={() => void run()}
          size="small"
          type="button"
        >
          {busy ? 'Compressing...' : data.status === 'failed' ? 'Try again' : 'Compress now'}
        </Button>
      )}
    </div>
  )
}
