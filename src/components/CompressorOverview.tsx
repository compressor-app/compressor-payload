'use client'

import { Banner, Button, toast, useConfig } from '@payloadcms/ui'
import React, { useCallback, useEffect, useRef, useState } from 'react'

import { formatBytes, formatPercent } from './format.js'

type Overview = {
  account: {
    key: { name: string; prefix: string }
    quota: { limit: number; remaining: number; resets_at: null | number; used: number } | null
  } | null
  accountError: null | string
  collections: {
    complete: boolean
    counts: Record<string, number>
    label: string
    originalBytes: number
    pending: number
    savedBytes: number
    slug: string
    total: number
  }[]
  settings: {
    imageSizes: boolean
    levels: Record<string, false | string>
    onUpload: boolean
  }
}

type Progress = { done: number; failed: number; saved: number; total: number }

const card: React.CSSProperties = {
  background: 'var(--theme-elevation-50)',
  border: '1px solid var(--theme-elevation-150)',
  borderRadius: 'var(--style-radius-m)',
  flex: '1 1 14rem',
  padding: '1rem 1.25rem',
}

const cell: React.CSSProperties = {
  borderBottom: '1px solid var(--theme-elevation-150)',
  padding: '0.6rem 0.75rem',
  textAlign: 'left',
}

const Stat: React.FC<{ label: string; note?: string; value: string }> = ({
  label,
  note,
  value,
}) => (
  <div style={card}>
    <div style={{ opacity: 0.7 }}>{label}</div>
    <div style={{ fontSize: '1.6rem', fontWeight: 600, lineHeight: 1.3 }}>{value}</div>
    {note && <div style={{ opacity: 0.7 }}>{note}</div>}
  </div>
)

/** The overview page: the account, the savings, and the button for existing files. */
export const CompressorOverview: React.FC = () => {
  const { config } = useConfig()
  const api = `${config.serverURL}${config.routes.api}/compressor`
  const [overview, setOverview] = useState<null | Overview>(null)
  const [error, setError] = useState<null | string>(null)
  const [progress, setProgress] = useState<null | Progress>(null)
  const stop = useRef(false)

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${api}/overview`, { credentials: 'include' })
      const body = (await response.json()) as { error?: string } & Overview

      if (!response.ok) {
        throw new Error(body.error || 'The overview could not be loaded.')
      }

      setOverview(body)
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The overview could not be loaded.')
    }
  }, [api])

  useEffect(() => {
    void load()
  }, [load])

  const pending = overview?.collections.reduce((sum, item) => sum + item.pending, 0) ?? 0
  const saved = overview?.collections.reduce((sum, item) => sum + item.savedBytes, 0) ?? 0
  const original = overview?.collections.reduce((sum, item) => sum + item.originalBytes, 0) ?? 0
  const total = overview?.collections.reduce((sum, item) => sum + item.total, 0) ?? 0
  const compressed =
    overview?.collections.reduce((sum, item) => sum + (item.counts.compressed ?? 0), 0) ?? 0

  const compressAll = async () => {
    stop.current = false

    const state: Progress = { done: 0, failed: 0, saved: 0, total: pending }

    setProgress({ ...state })

    try {
      for (;;) {
        const response = await fetch(`${api}/compress-pending`, {
          body: JSON.stringify({ limit: 2 }),
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })

        const body = (await response.json()) as {
          error?: string
          failed: number
          lastError: null | string
          processed: number
          remaining: number
          savedBytes: number
          stopped: null | string
        }

        if (!response.ok) {
          throw new Error(body.error || 'The files could not be compressed.')
        }

        state.done += body.processed
        state.failed += body.failed
        state.saved += body.savedBytes
        setProgress({ ...state })

        if (body.stopped) {
          throw new Error(
            `Stopped after ${state.done} file(s): ${body.stopped} The files that are left can be compressed later.`,
          )
        }

        if (body.remaining === 0 || body.processed + body.failed === 0 || stop.current) {
          break
        }
      }

      toast.success(`${state.done} file(s) processed, ${formatBytes(state.saved)} saved.`)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'The files could not be compressed.')
    } finally {
      setProgress(null)
      await load()
    }
  }

  if (error) {
    return <Banner type="error">{error}</Banner>
  }

  if (!overview) {
    return <p>Loading...</p>
  }

  const { account, accountError, collections, settings } = overview
  const quota = account?.quota
  const levels = Object.entries(settings.levels)
    .map(([kind, level]) => `${kind}: ${level || 'off'}`)
    .join(', ')

  return (
    <div className="compressor-overview">
      {accountError && (
        <Banner type="error">
          {accountError} Set <code>COMPRESSOR_API_KEY</code> in the environment, or pass{' '}
          <code>apiKey</code> to the plugin. Keys are on the API Keys page of the Compressor
          dashboard.
        </Banner>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', margin: '1.5rem 0' }}>
        <Stat
          label="Saved"
          note={original > 0 ? `${formatPercent((saved / original) * 100)} smaller` : undefined}
          value={formatBytes(saved)}
        />
        <Stat label="Files compressed" note={`of ${total}`} value={String(compressed)} />
        <Stat
          label="Quota left"
          note={
            quota
              ? `of ${formatBytes(quota.limit, 1000)}${
                  quota.resets_at
                    ? `, resets ${new Date(quota.resets_at * 1000).toLocaleDateString()}`
                    : ''
                }`
              : account
                ? 'Billed by usage'
                : undefined
          }
          value={quota ? formatBytes(quota.remaining, 1000) : '-'}
        />
        <Stat
          label="API key"
          note={account ? `${account.key.prefix}...` : undefined}
          value={account ? account.key.name : 'Not connected'}
        />
      </div>

      <h3>Collections</h3>
      <table style={{ borderCollapse: 'collapse', margin: '0.75rem 0 1.5rem', width: '100%' }}>
        <thead>
          <tr>
            {['Collection', 'Files', 'Compressed', 'Already optimal', 'Skipped', 'Failed', 'Not compressed yet', 'Saved'].map(
              (heading) => (
                <th key={heading} style={{ ...cell, fontWeight: 600 }}>
                  {heading}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {collections.map((item) => (
            <tr key={item.slug}>
              <td style={cell}>
                <a href={`${config.routes.admin}/collections/${item.slug}`}>{item.label}</a>
              </td>
              <td style={cell}>{item.total}</td>
              <td style={cell}>{item.counts.compressed ?? 0}</td>
              <td style={cell}>{item.counts.unchanged ?? 0}</td>
              <td style={cell}>{item.counts.skipped ?? 0}</td>
              <td style={cell}>{item.counts.failed ?? 0}</td>
              <td style={cell}>{item.pending}</td>
              <td style={cell}>
                {formatBytes(item.savedBytes)}
                {item.complete ? '' : ' or more'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Existing files</h3>
      {progress ? (
        <div style={{ margin: '0.75rem 0 1.5rem' }}>
          <p>
            {progress.done + progress.failed} of {progress.total} processed,{' '}
            {formatBytes(progress.saved)} saved
            {progress.failed > 0 ? `, ${progress.failed} failed` : ''}. Keep this page open.
          </p>
          <progress
            max={Math.max(progress.total, 1)}
            style={{ width: '100%' }}
            value={progress.done + progress.failed}
          />
          <Button
            buttonStyle="secondary"
            onClick={() => {
              stop.current = true
            }}
            size="small"
            type="button"
          >
            Stop
          </Button>
        </div>
      ) : (
        <div style={{ margin: '0.75rem 0 1.5rem' }}>
          <p>
            {pending > 0
              ? `${pending} file(s) were uploaded before the plugin and are not compressed yet.`
              : 'Every file has been processed.'}
          </p>
          <Button
            disabled={pending === 0 || Boolean(accountError)}
            onClick={() => void compressAll()}
            type="button"
          >
            Compress existing files
          </Button>
        </div>
      )}

      <h3>Settings</h3>
      <p style={{ margin: '0.75rem 0' }}>
        Uploads are {settings.onUpload ? 'compressed when they are saved' : 'not compressed'}.
        Image sizes are {settings.imageSizes ? 'compressed too' : 'left as they are'}. Levels:{' '}
        {levels}. The settings are the options of the plugin in your Payload config.
      </p>
    </div>
  )
}
