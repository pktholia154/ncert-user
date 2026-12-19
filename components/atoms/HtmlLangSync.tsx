'use client';

import { useEffect } from 'react';

interface HtmlLangSyncProps {
  lang: string;
  dir?: 'ltr' | 'rtl';
}

/**
 * Synchronizes `<html lang="..." dir="...">` on client-side route transitions
 * so language-subject (`medium: 'nil'`) chapters and regional medium pages
 * always expose the accurate BCP-47 content language and text direction.
 */
export function HtmlLangSync({ lang, dir = 'ltr' }: HtmlLangSyncProps) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    if (lang && html.lang !== lang) {
      html.lang = lang;
    }
    if (dir && html.dir !== dir) {
      html.dir = dir;
    }
  }, [lang, dir]);

  return null;
}
