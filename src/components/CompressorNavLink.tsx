'use client'

import { Link, useConfig } from '@payloadcms/ui'
import { usePathname } from 'next/navigation.js'
import React from 'react'

/** The link to the overview page, under the collections in the navigation. */
export const CompressorNavLink: React.FC = () => {
  const { config } = useConfig()
  const pathname = usePathname()
  const href = `${config.routes.admin}/compressor`
  const active = pathname === href

  return (
    <Link className={`nav__link${active ? ' active' : ''}`} href={href} id="nav-compressor">
      {active && <div className="nav__link-indicator" />}
      <span className="nav__link-label">Compressor</span>
    </Link>
  )
}
