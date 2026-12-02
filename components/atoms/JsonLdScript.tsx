import React from 'react';
import { serializeJsonLd } from '@/lib/seo/structured-data';

interface JsonLdScriptProps {
  data: Record<string, unknown>;
  id?: string;
}

export function JsonLdScript({ data, id }: JsonLdScriptProps) {
  return (
    <script
      id={id}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
