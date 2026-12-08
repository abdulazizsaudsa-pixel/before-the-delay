'use client';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { navigate, toHash } from './navigation';

/** Replacement for next/link: plain #hash anchors. */
export default function Link({ href, children, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode }) {
  return (
    <a {...rest} href={`#${toHash(href)}`} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) { e.preventDefault(); navigate(href); } }}>
      {children}
    </a>
  );
}
