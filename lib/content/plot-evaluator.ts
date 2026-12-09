/**
 * Safe, zero-eval recursive-descent mathematical expression evaluator & SVG curve sampler.
 * Supports algebraic, trigonometric, exponential, and logarithmic expressions for `plot` blocks
 * on both Server (SSR byte 1) and Client without `eval` or `new Function`.
 */

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  log: (x) => Math.log(x),
  ln: (x) => Math.log(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  sign: (x) => Math.sign(x),
  pow: (a, b) => Math.pow(a, b),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
};

function tokenizeMathExpression(raw: string): Token[] | null {
  // Normalize `y = ...`, `f(x) = ...`, `**` -> `^`, `Math.sin` -> `sin`
  const cleaned = raw
    .trim()
    .replace(/^[a-zA-Z]\s*(?:\(\s*x\s*\))?\s*=\s*/, '')
    .replace(/\bMath\./g, '')
    .replace(/\*\*/g, '^')
    .replace(/π/g, 'pi');

  const rawTokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dotSeen = false;
      while (j < cleaned.length && (/[0-9]/.test(cleaned[j]) || (cleaned[j] === '.' && !dotSeen))) {
        if (cleaned[j] === '.') dotSeen = true;
        j += 1;
      }
      const num = Number(cleaned.slice(i, j));
      if (!Number.isFinite(num)) return null;
      rawTokens.push({ type: 'number', value: num });
      i = j;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < cleaned.length && /[A-Za-z0-9_]/.test(cleaned[j])) {
        j += 1;
      }
      rawTokens.push({ type: 'ident', value: cleaned.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      rawTokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      rawTokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      rawTokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      rawTokens.push({ type: 'comma' });
      i += 1;
      continue;
    }

    return null;
  }

  // Insert implicit multiplication: `2x`, `2(x+1)`, `(x+1)(x-1)`, `2sin(x)`, `x(x+1)`
  const tokens: Token[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const curr = rawTokens[idx];
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.value in FUNCTIONS));
      const currStartsValue =
        curr.type === 'number' || curr.type === 'ident' || curr.type === 'lparen';
      if (prevIsValue && currStartsValue) {
        tokens.push({ type: 'op', value: '*' });
      }
    }
    tokens.push(curr);
  }

  return tokens;
}

type EvalFn = (x: number) => number;

/**
 * Compiles a safe math expression string (e.g. `"x^2 - 4"`, `"sin(x)"`, `"exp(-x)"`)
 * into a pure numeric evaluator `f(x)` without `eval`.
 */
export function compilePlotExpression(expr: string): EvalFn | null {
  const tokens = tokenizeMathExpression(expr);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  function parseExpression(): EvalFn {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm();
        const prevLeft = left;
        left =
          tok.value === '+'
            ? (x) => prevLeft(x) + right(x)
            : (x) => prevLeft(x) - right(x);
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): EvalFn {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        consume();
        const right = parseUnary();
        const prevLeft = left;
        left =
          tok.value === '*'
            ? (x) => prevLeft(x) * right(x)
            : (x) => prevLeft(x) / right(x);
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): EvalFn {
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const operand = parseUnary();
      return tok.value === '-' ? (x) => -operand(x) : operand;
    }
    return parsePower();
  }

  function parsePower(): EvalFn {
    const base = parsePrimary();
    const tok = peek();
    if (tok && tok.type === 'op' && tok.value === '^') {
      consume();
      const exp = parseUnary(); // Right-associative: `-x^2` -> `-(x^2)` and `2^3^2` -> `2^(3^2)`
      return (x) => Math.pow(base(x), exp(x));
    }
    return base;
  }

  function parsePrimary(): EvalFn {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') {
      consume();
      const val = tok.value;
      return () => val;
    }

    if (tok.type === 'lparen') {
      consume();
      const inner = parseExpression();
      const close = peek();
      if (!close || close.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return inner;
    }

    if (tok.type === 'ident') {
      consume();
      const name = tok.value;
      if (name === 'x') return (x) => x;
      if (name in CONSTANTS) {
        const c = CONSTANTS[name];
        return () => c;
      }
      if (name in FUNCTIONS) {
        const next = peek();
        if (!next || next.type !== 'lparen') {
          throw new Error(`Function ${name} missing arguments`);
        }
        consume();
        const args: EvalFn[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== 'rparen') {
          throw new Error(`Function ${name} unclosed parenthesis`);
        }
        consume();
        const fn = FUNCTIONS[name];
        return (x) => fn(...args.map((a) => a(x)));
      }
      throw new Error(`Unknown identifier: ${name}`);
    }

    throw new Error('Unexpected token');
  }

  try {
    const compiled = parseExpression();
    if (pos !== tokens.length) return null;
    return compiled;
  } catch {
    return null;
  }
}

export interface SampledSvgCurve {
  pathD: string;
  validPoints: number;
}

/**
 * Samples a compiled expression across `[xMin, xMax]` into an SVG `<path d="...">` string
 * with automatic discontinuity / asymptote splitting.
 */
export function sampleCurveToSvgPath(
  fn: EvalFn,
  xDomain: [number, number],
  yDomain: [number, number],
  plotBox: { x: number; y: number; width: number; height: number },
  samples = 300,
): SampledSvgCurve {
  const [xMin, xMax] = xDomain;
  const [yMin, yMax] = yDomain;
  const xSpan = xMax - xMin;
  const ySpan = yMax - yMin;
  if (xSpan <= 0 || ySpan <= 0) return { pathD: '', validPoints: 0 };

  const toPxX = (x: number) => plotBox.x + ((x - xMin) / xSpan) * plotBox.width;
  const toPxY = (y: number) => plotBox.y + plotBox.height - ((y - yMin) / ySpan) * plotBox.height;

  const commands: string[] = [];
  let penDown = false;
  let prevY: number | null = null;
  let validPoints = 0;

  for (let i = 0; i <= samples; i++) {
    const x = xMin + (xSpan * i) / samples;
    let y: number;
    try {
      y = fn(x);
    } catch {
      y = Number.NaN;
    }

    const inBounds =
      Number.isFinite(y) && y >= yMin - ySpan * 0.25 && y <= yMax + ySpan * 0.25;

    if (!inBounds) {
      penDown = false;
      prevY = null;
      continue;
    }

    // Break path across vertical asymptotes (large sudden jump)
    if (prevY !== null && Math.abs(y - prevY) > ySpan * 0.85) {
      penDown = false;
    }

    const px = toPxX(x);
    const py = toPxY(y);
    commands.push(`${penDown ? 'L' : 'M'} ${px.toFixed(1)} ${py.toFixed(1)}`);
    penDown = true;
    prevY = y;
    validPoints += 1;
  }

  return { pathD: commands.join(' '), validPoints };
}
