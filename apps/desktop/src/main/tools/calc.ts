/**
 * A small arithmetic evaluator for the calculator tool. It parses the
 * expression itself (no eval, no Function), so any text the model or a user
 * passes in can only ever produce a number or an error.
 */
const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
  min: Math.min,
  max: Math.max,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

const WORDS: Array<[RegExp, string]> = [
  [/(\d+(?:\.\d+)?)\s*%\s*of\s+/g, '($1/100)*'],
  [/\bdivided by\b/g, '/'],
  [/\bmultiplied by\b/g, '*'],
  [/\bto the power of\b/g, '^'],
  [/\bsquared\b/g, '^2'],
  [/\bcubed\b/g, '^3'],
  [/\bplus\b/g, '+'],
  [/\bminus\b/g, '-'],
  [/\btimes\b/g, '*'],
  [/\bover\b/g, '/'],
  [/(\d)\s*x\s*(\d)/g, '$1*$2'],
  [/[×]/g, '*'],
  [/[÷]/g, '/'],
  [/[−–]/g, '-'],
  [/,(?=\d{3}\b)/g, ''],
];

export function normalizeExpression(raw: string): string {
  let s = raw.toLowerCase().trim().replace(/[?=]+$/, '').replace(/^(what'?s|what is|calculate|compute|how much is)\s+/, '');
  for (const [re, to] of WORDS) s = s.replace(re, to);
  return s.trim();
}

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\.?/i.exec(src.slice(i));
      if (!m) throw new Error('bad number');
      out.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-z]/.test(c)) {
      const m = /^[a-z]+/.exec(src.slice(i))!;
      out.push({ t: 'id', v: m[0] });
      i += m[0].length;
    } else if ('+-*/^%(),'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
    } else {
      throw new Error(`unexpected "${c}"`);
    }
  }
  return out;
}

export function evaluate(expression: string): number {
  const toks = tokenize(normalizeExpression(expression));
  if (toks.length === 0) throw new Error('empty expression');
  let pos = 0;
  const peek = (): Tok | undefined => toks[pos];
  const eat = (v: string): boolean => {
    const t = peek();
    if (t?.t === 'op' && t.v === v) {
      pos++;
      return true;
    }
    return false;
  };

  // expr := term (('+'|'-') term)*
  function expr(): number {
    let v = term();
    for (;;) {
      if (eat('+')) v += term();
      else if (eat('-')) v -= term();
      else return v;
    }
  }
  // term := power (('*'|'/'|'%') power)*
  function term(): number {
    let v = power();
    for (;;) {
      if (eat('*')) v *= power();
      else if (eat('/')) {
        const d = power();
        if (d === 0) throw new Error('division by zero');
        v /= d;
      } else if (eat('%')) v %= power();
      else return v;
    }
  }
  // power := unary ('^' power)?   (right associative)
  function power(): number {
    const b = unary();
    return eat('^') ? Math.pow(b, power()) : b;
  }
  function unary(): number {
    if (eat('-')) return -unary();
    if (eat('+')) return unary();
    return atom();
  }
  function atom(): number {
    const t = peek();
    if (!t) throw new Error('unexpected end');
    pos++;
    if (t.t === 'num') return t.v;
    if (t.t === 'op' && t.v === '(') {
      const v = expr();
      if (!eat(')')) throw new Error('missing )');
      return v;
    }
    if (t.t === 'id') {
      if (t.v in CONSTANTS) return CONSTANTS[t.v]!;
      const fn = FUNCTIONS[t.v];
      if (!fn) throw new Error(`unknown word "${t.v}"`);
      if (!eat('(')) throw new Error(`${t.v} needs ( )`);
      const args: number[] = [];
      if (!eat(')')) {
        do args.push(expr());
        while (eat(','));
        if (!eat(')')) throw new Error('missing )');
      }
      return fn(...args);
    }
    throw new Error(`unexpected "${t.v}"`);
  }

  const result = expr();
  if (pos !== toks.length) throw new Error('could not read the whole expression');
  if (!Number.isFinite(result)) throw new Error('result is not a finite number');
  return result;
}

/** 4 significant decimals at most, no trailing zeros, thousands separators. */
export function formatNumber(n: number): string {
  const rounded = Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-6 && n !== 0) ? n.toExponential(6) : String(Number(n.toFixed(6)));
  if (rounded.includes('e')) return rounded;
  const [int, frac] = rounded.split('.');
  const withCommas = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${withCommas}.${frac}` : withCommas;
}
