/**
 * Strict allowlist-based SVG sanitizer for server & client rendering.
 * Strips scripts, event handlers, foreignObject, external URLs, and unsafe attributes
 * while preserving clean educational geometry, physics, and biology vector diagrams.
 */

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'marker',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'pattern',
  'title',
  'desc',
  'symbol',
  'use',
]);

const FORBIDDEN_SUBTREE_TAGS = [
  'script',
  'style',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'applet',
  'audio',
  'video',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'handler',
  'a',
  'link',
  'meta',
];

const ALLOWED_SVG_ATTRS = new Set([
  'viewbox',
  'width',
  'height',
  'xmlns',
  'xmlns:xlink',
  'preserveaspectratio',
  'id',
  'class',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'opacity',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'dx',
  'dy',
  'points',
  'transform',
  'text-anchor',
  'dominant-baseline',
  'alignment-baseline',
  'font-size',
  'font-family',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-decoration',
  'clip-path',
  'mask',
  'marker-start',
  'marker-mid',
  'marker-end',
  'refx',
  'refy',
  'markerwidth',
  'markerheight',
  'markerunits',
  'orient',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'patternunits',
  'patterntransform',
  'href',
  'xlink:href',
  'role',
  'aria-label',
  'aria-hidden',
]);

// Canonical camelCase attribute names required by SVG parsers
const CANONICAL_ATTR_NAMES: Record<string, string> = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  refx: 'refX',
  refy: 'refY',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  markerunits: 'markerUnits',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod',
  patternunits: 'patternUnits',
  patterntransform: 'patternTransform',
};

const CANONICAL_TAG_NAMES: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath',
};

function isSafeAttributeValue(attrLower: string, value: string): boolean {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase().replace(/[\s\u0000-\u001f]+/g, '');

  // Block scriptable schemes and CSS expressions anywhere
  if (
    lower.includes('javascript:') ||
    lower.includes('vbscript:') ||
    lower.includes('data:') ||
    lower.includes('expression(') ||
    lower.includes('@import')
  ) {
    return false;
  }

  // `href` / `xlink:href` may ONLY reference local `#id` fragments
  if (attrLower === 'href' || attrLower === 'xlink:href') {
    return /^#[A-Za-z0-9_-]+$/.test(trimmed);
  }

  // `url(...)` references (fill, stroke, clip-path, mask, marker-*) may ONLY reference `#id`
  if (/url\s*\(/i.test(trimmed)) {
    const urls = trimmed.match(/url\s*\(([^)]*)\)/gi) ?? [];
    for (const u of urls) {
      const inner = u.replace(/^url\s*\(/i, '').replace(/\)$/, '').trim().replace(/^['"]|['"]$/g, '');
      if (!/^#[A-Za-z0-9_-]+$/.test(inner)) {
        return false;
      }
    }
  }

  // Restrict xmlns to official W3C SVG/XLink namespaces
  if (attrLower === 'xmlns') {
    return trimmed === 'http://www.w3.org/2000/svg';
  }
  if (attrLower === 'xmlns:xlink') {
    return trimmed === 'http://www.w3.org/1999/xlink';
  }

  return true;
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface SanitizedSvgResult {
  markup: string;
  width: number;
  height: number;
}

function extractDimensions(svgOpenTag: string): { width: number; height: number } {
  const vbMatch = svgOpenTag.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vbMatch) {
    const parts = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && Number.isFinite(parts[2]) && Number.isFinite(parts[3]) && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3] };
    }
  }
  const wMatch = svgOpenTag.match(/\bwidth\s*=\s*["']\s*([0-9.]+)/i);
  const hMatch = svgOpenTag.match(/\bheight\s*=\s*["']\s*([0-9.]+)/i);
  const w = wMatch ? Number(wMatch[1]) : 480;
  const h = hMatch ? Number(hMatch[1]) : 260;
  return {
    width: Number.isFinite(w) && w > 0 ? w : 480,
    height: Number.isFinite(h) && h > 0 ? h : 260,
  };
}

/**
 * Strictly sanitizes inline SVG markup using tag & attribute allowlists
 * and extracts explicit intrinsic dimensions to prevent layout shift (CLS = 0).
 */
export function sanitizeInlineSvg(raw: string): SanitizedSvgResult | null {
  if (!raw || typeof raw !== 'string') return null;

  // Extract outermost <svg ...>...</svg>
  const svgMatch = raw.match(/<svg\b[\s\S]*?<\/svg>/i);
  if (!svgMatch) return null;

  let cleaned = svgMatch[0]
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '');

  // Strip entire subtrees of forbidden tags (paired and self-closing)
  for (const tag of FORBIDDEN_SUBTREE_TAGS) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    cleaned = cleaned.replace(paired, '').replace(selfClosing, '');
  }

  // Rebuild every tag strictly via allowlists
  const sanitized = cleaned.replace(
    /<(\/?)([A-Za-z][A-Za-z0-9:_-]*)([^>]*?)(\/?)>/g,
    (_full, closingSlash: string, rawTag: string, rawAttrs: string, selfClose: string) => {
      const tagLower = rawTag.toLowerCase();
      if (!ALLOWED_SVG_TAGS.has(tagLower)) {
        return '';
      }
      const canonicalTag = CANONICAL_TAG_NAMES[tagLower] ?? tagLower;
      if (closingSlash) {
        return `</${canonicalTag}>`;
      }

      const safeAttrs: string[] = [];
      const attrRegex = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrRegex.exec(rawAttrs)) !== null) {
        const attrName = attrMatch[1];
        const attrLower = attrName.toLowerCase();
        if (attrLower.startsWith('on')) continue;
        if (!ALLOWED_SVG_ATTRS.has(attrLower)) continue;
        const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
        if (!isSafeAttributeValue(attrLower, val)) continue;
        const canonicalAttr = CANONICAL_ATTR_NAMES[attrLower] ?? attrLower;
        safeAttrs.push(`${canonicalAttr}="${escapeAttrValue(val)}"`);
      }

      const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
      return `<${canonicalTag}${attrStr}${selfClose ? ' /' : ''}>`;
    },
  );

  const openTagMatch = sanitized.match(/<svg\b[^>]*>/i);
  if (!openTagMatch) return null;
  const { width, height } = extractDimensions(openTagMatch[0]);

  return {
    markup: sanitized,
    width,
    height,
  };
}
