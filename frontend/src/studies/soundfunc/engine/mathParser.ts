export interface SourceSpan {
  start: number;
  end: number;
}

export interface EvalTraceContext {
  activeSpans: Set<number>;
}

type AstNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '-' | '+' | '!'; arg: AstNode }
  | { kind: 'bin'; op: '+' | '-' | '*' | '/' | '^' | '!='; left: AstNode; right: AstNode }
  | { kind: 'cmpChain'; ops: Array<'<' | '<=' | '>' | '>=' | '==' | '!='>; terms: AstNode[] }
  | { kind: 'call'; name: string; args: AstNode[] }
  | { kind: 'piecewise'; pairs: Array<{ cond: AstNode | null; expr: AstNode; spanId: number }> };

export interface ParsedStatement {
  rawLine: string;
  targetName: string;
  paramName: string | null;
  rhsText: string;
  rhsOffset: number;
  ast: AstNode;
  branchSpans: Array<{ spanId: number; start: number; end: number }>;
}

export interface CompiledMathProgram {
  statements: ParsedStatement[];
  hasY2: boolean;
  evalMain: (x: number, trace?: EvalTraceContext) => number | null;
  evalSecondary: (x: number, trace?: EvalTraceContext) => number | null;
  evalPair: (x: number, trace?: EvalTraceContext) => { y: number | null; y2: number | null };
  error: string | null;
}

interface Token {
  kind: 'num' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'pipe' | 'cmp' | 'assign';
  value: string;
  start: number;
  end: number;
}

const KNOWN_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  tau: Math.PI * 2,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
};

const BUILTIN_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot',
  'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh',
  'exp', 'log', 'ln', 'log2', 'log10',
  'sqrt', 'cbrt', 'abs', 'sign', 'floor', 'ceil', 'round',
  'mod', 'min', 'max', 'piecewise',
]);

function normalizeMathUnicode(src: string): string {
  return src
    .replace(/[−–]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/π/g, ' pi ')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')');
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Two-character comparison operators
    const two = input.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
      tokens.push({ kind: 'cmp', value: two, start: i, end: i + 2 });
      i += 2;
      continue;
    }

    if (ch === '<' || ch === '>') {
      tokens.push({ kind: 'cmp', value: ch, start: i, end: i + 1 });
      i += 1;
      continue;
    }

    if (ch === '=') {
      tokens.push({ kind: 'assign', value: '=', start: i, end: i + 1 });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'lparen', value: '(', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', value: ')', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', value: ',', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '|') {
      tokens.push({ kind: 'pipe', value: '|', start: i, end: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '!') {
      tokens.push({ kind: 'op', value: ch, start: i, end: i + 1 });
      i += 1;
      continue;
    }

    // Numbers (integers, decimals, scientific notation like 1e-4)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < n && /[0-9]/.test(input[i + 1]))) {
      const start = i;
      let seenDot = false;
      while (i < n && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') {
          if (seenDot) {
            throw new Error(`Número decimal inválido cerca de "${input.slice(start, i + 1)}".`);
          }
          seenDot = true;
        }
        i++;
      }
      if (i < n && (input[i] === 'e' || input[i] === 'E')) {
        const expPos = i;
        i++;
        if (i < n && (input[i] === '+' || input[i] === '-')) i++;
        if (i < n && /[0-9]/.test(input[i])) {
          while (i < n && /[0-9]/.test(input[i])) i++;
        } else {
          i = expPos;
        }
      }
      tokens.push({ kind: 'num', value: input.slice(start, i), start, end: i });
      continue;
    }

    // Identifiers (letters, digits, underscore, Unicode subscript ₂ -> _2 normalized safely)
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < n && /[a-zA-Z0-9_]/.test(input[i])) i++;
      tokens.push({ kind: 'ident', value: input.slice(start, i), start, end: i });
      continue;
    }

    throw new Error(`Símbolo no reconocido "${ch}".`);
  }

  return tokens;
}

function insertImplicitMultiplications(
  tokens: Token[],
  userFuncs: Set<string>,
  knownVars: Set<string>,
): Token[] {
  if (tokens.length <= 1) return tokens;
  const out: Token[] = [];
  let pipeDepth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    if (i > 0) {
      const prev = tokens[i - 1];
      const prevIsClosingPipe = prev.kind === 'pipe' && pipeDepth % 2 === 0;
      const curIsOpeningPipe = cur.kind === 'pipe' && pipeDepth % 2 === 0;

      const prevEndsFactor =
        prev.kind === 'num' ||
        prev.kind === 'rparen' ||
        prev.kind === 'ident' ||
        prevIsClosingPipe;

      const curStartsFactor =
        cur.kind === 'num' ||
        cur.kind === 'lparen' ||
        cur.kind === 'ident' ||
        curIsOpeningPipe;

      const isFnCall =
        prev.kind === 'ident' &&
        cur.kind === 'lparen' &&
        (BUILTIN_FUNCTIONS.has(prev.value.toLowerCase()) ||
          userFuncs.has(prev.value) ||
          !knownVars.has(prev.value));

      if (prevEndsFactor && curStartsFactor && !isFnCall) {
        out.push({ kind: 'op', value: '*', start: cur.start, end: cur.start });
      }
    }

    if (cur.kind === 'pipe') pipeDepth++;
    out.push(cur);
  }
  return out;
}

class ExprParser {
  private pos = 0;
  readonly branchSpans: Array<{ spanId: number; start: number; end: number }> = [];
  private nextSpanId = 1;

  constructor(private readonly tokens: Token[], private readonly depthLimit = 64) {}

  peek(): Token | null {
    return this.pos < this.tokens.length ? this.tokens[this.pos] : null;
  }

  consume(): Token {
    return this.tokens[this.pos++];
  }

  parseExpression(depth = 0): AstNode {
    if (depth > this.depthLimit) throw new Error('Expresión matemática demasiado profunda.');
    return this.parseComparison(depth + 1);
  }

  private parseComparison(depth: number): AstNode {
    const first = this.parseAddSub(depth);
    const ops: Array<'<' | '<=' | '>' | '>=' | '==' | '!='> = [];
    const terms: AstNode[] = [first];

    while (true) {
      const tok = this.peek();
      if (!tok) break;
      if (tok.kind === 'cmp') {
        this.consume();
        ops.push(tok.value as '<' | '<=' | '>' | '>=' | '==' | '!=');
        terms.push(this.parseAddSub(depth));
      } else if (tok.kind === 'assign') {
        this.consume();
        ops.push('==');
        terms.push(this.parseAddSub(depth));
      } else {
        break;
      }
    }

    if (ops.length === 0) return first;
    return { kind: 'cmpChain', ops, terms };
  }

  private parseAddSub(depth: number): AstNode {
    let left = this.parseMulDiv(depth);
    while (true) {
      const tok = this.peek();
      if (tok && tok.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        const right = this.parseMulDiv(depth);
        left = { kind: 'bin', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(depth: number): AstNode {
    let left = this.parseUnary(depth);
    while (true) {
      const tok = this.peek();
      if (tok && tok.kind === 'op' && (tok.value === '*' || tok.value === '/')) {
        this.consume();
        const right = this.parseUnary(depth);
        left = { kind: 'bin', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(depth: number): AstNode {
    const tok = this.peek();
    if (tok && tok.kind === 'op' && (tok.value === '-' || tok.value === '+' || tok.value === '!')) {
      this.consume();
      const arg = this.parseUnary(depth);
      return { kind: 'unary', op: tok.value, arg };
    }
    return this.parsePower(depth);
  }

  private parsePower(depth: number): AstNode {
    const base = this.parsePrimary(depth);
    const tok = this.peek();
    if (tok && tok.kind === 'op' && tok.value === '^') {
      this.consume();
      // Right-associative unary power like 2^-x works cleanly
      const exponent = this.parseUnary(depth);
      return { kind: 'bin', op: '^', left: base, right: exponent };
    }
    return base;
  }

  private parsePrimary(depth: number): AstNode {
    const tok = this.peek();
    if (!tok) throw new Error('Falta un operando en la fórmula.');

    if (tok.kind === 'num') {
      this.consume();
      return { kind: 'num', value: parseFloat(tok.value) };
    }

    if (tok.kind === 'lparen') {
      this.consume();
      const expr = this.parseExpression(depth + 1);
      const close = this.peek();
      if (!close || close.kind !== 'rparen') {
        throw new Error('Paréntesis sin cerrar.');
      }
      this.consume();
      return expr;
    }

    if (tok.kind === 'pipe') {
      this.consume();
      const inner = this.parseExpression(depth + 1);
      const close = this.peek();
      if (!close || close.kind !== 'pipe') {
        throw new Error('Barra de valor absoluto |...| sin cerrar.');
      }
      this.consume();
      return { kind: 'call', name: 'abs', args: [inner] };
    }

    if (tok.kind === 'ident') {
      this.consume();
      const next = this.peek();
      if (next && next.kind === 'lparen') {
        this.consume(); // consume '('
        const fnName = tok.value;
        if (fnName.toLowerCase() === 'piecewise') {
          const argNodes: AstNode[] = [];
          const argStarts: number[] = [];
          const argEnds: number[] = [];
          while (this.peek() && this.peek()!.kind !== 'rparen') {
            const startPos = this.peek()!.start;
            const node = this.parseExpression(depth + 1);
            const endPos = this.tokens[this.pos - 1]?.end ?? startPos;
            argNodes.push(node);
            argStarts.push(startPos);
            argEnds.push(endPos);
            if (this.peek()?.kind === 'comma') {
              this.consume();
            } else {
              break;
            }
          }
          if (this.peek()?.kind !== 'rparen') {
            throw new Error('Falta ")" en piecewise(...).');
          }
          this.consume();

          const pairs: Array<{ cond: AstNode | null; expr: AstNode; spanId: number }> = [];
          for (let k = 0; k < argNodes.length; k += 2) {
            if (k + 1 < argNodes.length) {
              const spanId = this.nextSpanId++;
              this.branchSpans.push({ spanId, start: argStarts[k + 1], end: argEnds[k + 1] });
              pairs.push({ cond: argNodes[k], expr: argNodes[k + 1], spanId });
            } else {
              const spanId = this.nextSpanId++;
              this.branchSpans.push({ spanId, start: argStarts[k], end: argEnds[k] });
              pairs.push({ cond: null, expr: argNodes[k], spanId });
            }
          }
          return { kind: 'piecewise', pairs };
        }

        const args: AstNode[] = [];
        while (this.peek() && this.peek()!.kind !== 'rparen') {
          args.push(this.parseExpression(depth + 1));
          if (this.peek()?.kind === 'comma') {
            this.consume();
          } else {
            break;
          }
        }
        if (this.peek()?.kind !== 'rparen') {
          throw new Error(`Falta ")" en ${fnName}(...).`);
        }
        this.consume();
        return { kind: 'call', name: fnName, args };
      }

      return { kind: 'var', name: tok.value };
    }

    throw new Error(`Token inesperado "${tok.value}" en la fórmula.`);
  }
}

function posMod(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return NaN;
  let r = a - b * Math.floor(a / b);
  if (b > 0 && (r >= b || r < 0)) r = 0;
  else if (b < 0 && (r <= b || r > 0)) r = 0;
  return Object.is(r, -0) ? 0 : r;
}

function evalBuiltin(name: string, args: number[]): number {
  const fn = name.toLowerCase();
  const a = args[0];
  switch (fn) {
    case 'sin': return Math.sin(a);
    case 'cos': return Math.cos(a);
    case 'tan': return Math.tan(a);
    case 'sec': {
      const c = Math.cos(a);
      return Math.abs(c) < 1e-10 ? NaN : 1 / c;
    }
    case 'csc': {
      const s = Math.sin(a);
      return Math.abs(s) < 1e-10 ? NaN : 1 / s;
    }
    case 'cot': {
      const t = Math.tan(a);
      return Math.abs(t) < 1e-10 ? NaN : 1 / t;
    }
    case 'asin': return Math.asin(a);
    case 'acos': return Math.acos(a);
    case 'atan': return args.length >= 2 ? Math.atan2(a, args[1]) : Math.atan(a);
    case 'atan2': return Math.atan2(a, args[1]);
    case 'sinh': return Math.sinh(a);
    case 'cosh': return Math.cosh(a);
    case 'tanh': return Math.tanh(a);
    case 'exp': return Math.exp(a);
    case 'ln': return Math.log(a);
    case 'log': return Math.log10(a);
    case 'log2': return Math.log2(a);
    case 'log10': return Math.log10(a);
    case 'sqrt': return Math.sqrt(a);
    case 'cbrt': return Math.cbrt(a);
    case 'abs': return Math.abs(a);
    case 'sign': return Math.sign(a);
    case 'floor': return Math.floor(a);
    case 'ceil': return Math.ceil(a);
    case 'round': return Math.round(a);
    case 'mod': return posMod(a, args[1]);
    case 'min': return args.length > 0 ? Math.min(...args) : NaN;
    case 'max': return args.length > 0 ? Math.max(...args) : NaN;
    default: return NaN;
  }
}

const KNOWN_BUILTINS = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'asin', 'acos', 'atan', 'atan2',
  'sinh', 'cosh', 'tanh', 'exp', 'ln', 'log', 'log2', 'log10',
  'sqrt', 'cbrt', 'abs', 'sign', 'floor', 'ceil', 'round', 'mod', 'min', 'max',
]);

function assertKnownCalls(node: AstNode, userFuncs: Set<string>): void {
  if (node.kind === 'call') {
    const lower = node.name.toLowerCase();
    if (!KNOWN_BUILTINS.has(lower) && !userFuncs.has(node.name)) {
      throw new Error(`Función desconocida "${node.name}".`);
    }
    node.args.forEach((a) => assertKnownCalls(a, userFuncs));
    return;
  }
  if (node.kind === 'bin') {
    assertKnownCalls(node.left, userFuncs);
    assertKnownCalls(node.right, userFuncs);
    return;
  }
  if (node.kind === 'unary') {
    assertKnownCalls(node.arg, userFuncs);
    return;
  }
  if (node.kind === 'cmpChain') {
    node.terms.forEach((t) => assertKnownCalls(t, userFuncs));
    return;
  }
  if (node.kind === 'piecewise') {
    node.pairs.forEach((p) => {
      if (p.cond) assertKnownCalls(p.cond, userFuncs);
      assertKnownCalls(p.expr, userFuncs);
    });
  }
}

export function compileMathFormulaProgram(rawSource: string): CompiledMathProgram {
  const normalized = normalizeMathUnicode(rawSource)
    .replace(/y₂/gi, 'y2')
    .replace(/\r/g, '');

  const rawLines = normalized
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('//'));

  if (rawLines.length === 0) {
    return {
      statements: [],
      hasY2: false,
      evalMain: () => null,
      evalSecondary: () => null,
      evalPair: () => ({ y: null, y2: null }),
      error: 'Escribe al menos una ecuación (ej. y = tan(x^3/20)).',
    };
  }

  // First pass: discover declared user functions like M(i) = ...
  const userFuncs = new Set<string>();
  const rawDefs: Array<{
    rawLine: string;
    targetName: string;
    paramName: string | null;
    rhsText: string;
    rhsOffset: number;
  }> = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx];
    const fnMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\)\s*=(?!=)(.*)$/);
    if (fnMatch) {
      userFuncs.add(fnMatch[1]);
      rawDefs.push({
        rawLine: line,
        targetName: fnMatch[1],
        paramName: fnMatch[2],
        rhsText: fnMatch[3],
        rhsOffset: line.indexOf('=') + 1,
      });
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const lhs = line.slice(0, eqIdx).trim();
      const validIdent = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(lhs);
      if (validIdent && line[eqIdx + 1] !== '=') {
        rawDefs.push({
          rawLine: line,
          targetName: lhs,
          paramName: null,
          rhsText: line.slice(eqIdx + 1),
          rhsOffset: eqIdx + 1,
        });
        continue;
      }
    }

    // Bare expression defaults to y
    rawDefs.push({
      rawLine: line,
      targetName: idx === 0 ? 'y' : `f${idx}`,
      paramName: null,
      rhsText: line,
      rhsOffset: 0,
    });
  }

  const statements: ParsedStatement[] = [];
  const fnMap = new Map<string, ParsedStatement>();
  const varDefs: ParsedStatement[] = [];

  const declaredVars = new Set<string>(['x', 'pi', 'e', 'tau', 'phi', 'PI', 'E', 'TAU']);
  for (const def of rawDefs) {
    if (!def.paramName) declaredVars.add(def.targetName);
  }

  try {
    for (let sIdx = 0; sIdx < rawDefs.length; sIdx++) {
      const def = rawDefs[sIdx];
      const rawToks = tokenize(def.rhsText);
      if (rawToks.length === 0) {
        throw new Error(`Falta el lado derecho en "${def.rawLine}".`);
      }
      const scopeVars = def.paramName ? new Set([...declaredVars, def.paramName]) : declaredVars;
      const toks = insertImplicitMultiplications(rawToks, userFuncs, scopeVars);
      const parser = new ExprParser(toks);
      const ast = parser.parseExpression();
      if (parser.peek() !== null) {
        throw new Error(`Sintaxis inesperada cerca de "${parser.peek()!.value}".`);
      }
      assertKnownCalls(ast, userFuncs);

      const stmt: ParsedStatement = {
        rawLine: def.rawLine,
        targetName: def.targetName,
        paramName: def.paramName,
        rhsText: def.rhsText,
        rhsOffset: def.rhsOffset,
        ast,
        branchSpans: parser.branchSpans,
      };
      statements.push(stmt);
      if (stmt.paramName) {
        fnMap.set(stmt.targetName, stmt);
      } else {
        varDefs.push(stmt);
      }
    }
  } catch (err) {
    return {
      statements: [],
      hasY2: false,
      evalMain: () => null,
      evalSecondary: () => null,
      evalPair: () => ({ y: null, y2: null }),
      error: err instanceof Error ? err.message : 'Error de sintaxis en la fórmula.',
    };
  }

  // Evaluate bottom-up variables before primary y / y2, while allowing forward helper references
  const evalNode = (
    node: AstNode,
    env: Record<string, number>,
    trace?: EvalTraceContext,
    stmtIndexOffset = 0,
    recDepth = 0,
    budget: { steps: number } = { steps: 0 },
  ): number => {
    if (recDepth > 28 || ++budget.steps > 8000) return NaN;
    switch (node.kind) {
      case 'num':
        return node.value;
      case 'var': {
        const lower = node.name.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(env, node.name)) return env[node.name];
        if (Object.prototype.hasOwnProperty.call(KNOWN_CONSTANTS, lower)) return KNOWN_CONSTANTS[lower];
        return NaN;
      }
      case 'unary': {
        const v = evalNode(node.arg, env, trace, stmtIndexOffset, recDepth + 1, budget);
        if (node.op === '-') return -v;
        if (node.op === '!') return Number.isFinite(v) && v !== 0 ? 0 : 1;
        return v;
      }
      case 'bin': {
        const l = evalNode(node.left, env, trace, stmtIndexOffset, recDepth + 1, budget);
        const r = evalNode(node.right, env, trace, stmtIndexOffset, recDepth + 1, budget);
        if (node.op === '+') return l + r;
        if (node.op === '-') return l - r;
        if (node.op === '*') return l * r;
        if (node.op === '/') {
          if (r === 0 || !Number.isFinite(l) || !Number.isFinite(r)) return NaN;
          return l / r;
        }
        if (node.op === '^') return Math.pow(l, r);
        return l !== r ? 1 : 0;
      }
      case 'cmpChain': {
        let prev = evalNode(node.terms[0], env, trace, stmtIndexOffset, recDepth + 1, budget);
        if (!Number.isFinite(prev)) return 0;
        for (let i = 0; i < node.ops.length; i++) {
          const next = evalNode(node.terms[i + 1], env, trace, stmtIndexOffset, recDepth + 1, budget);
          if (!Number.isFinite(next)) return 0;
          const op = node.ops[i];
          const ok =
            op === '<' ? prev < next :
            op === '<=' ? prev <= next :
            op === '>' ? prev > next :
            op === '>=' ? prev >= next :
            op === '!=' ? Math.abs(prev - next) >= 1e-9 :
            Math.abs(prev - next) < 1e-9;
          if (!ok) return 0;
          prev = next;
        }
        return 1;
      }
      case 'call': {
        const userFn = fnMap.get(node.name);
        if (userFn && userFn.paramName) {
          const argVal =
            node.args.length > 0
              ? evalNode(node.args[0], env, trace, stmtIndexOffset, recDepth + 1, budget)
              : NaN;
          if (!Number.isFinite(argVal)) return NaN;
          const subEnv = { ...env, [userFn.paramName]: argVal };
          return evalNode(
            userFn.ast,
            subEnv,
            trace,
            statements.indexOf(userFn) * 1000,
            recDepth + 1,
            budget,
          );
        }
        const evalArgs = node.args.map((a) => evalNode(a, env, trace, stmtIndexOffset, recDepth + 1, budget));
        return evalBuiltin(node.name, evalArgs);
      }
      case 'piecewise': {
        for (const pair of node.pairs) {
          if (pair.cond === null) {
            trace?.activeSpans.add(stmtIndexOffset + pair.spanId);
            return evalNode(pair.expr, env, trace, stmtIndexOffset, recDepth + 1, budget);
          }
          const cVal = evalNode(pair.cond, env, trace, stmtIndexOffset, recDepth + 1, budget);
          if (Number.isFinite(cVal) && cVal !== 0) {
            trace?.activeSpans.add(stmtIndexOffset + pair.spanId);
            return evalNode(pair.expr, env, trace, stmtIndexOffset, recDepth + 1, budget);
          }
        }
        return NaN;
      }
    }
  };

  // Determine evaluation order: helper definitions (non-y / non-y2) first, regardless of top-to-bottom order
  const yStmt =
    varDefs.find((s) => s.targetName === 'y') ||
    varDefs.find((s) => /^f\d+$/.test(s.targetName)) ||
    varDefs.find((s) => s.targetName !== 'y2') ||
    null;
  const y2Stmt = varDefs.find((s) => s.targetName === 'y2') || null;
  const helperStmts = varDefs.filter((s) => s !== yStmt && s !== y2Stmt);

  const evalAllAtX = (
    x: number,
    trace?: EvalTraceContext,
  ): { y: number | null; y2: number | null } => {
    const env: Record<string, number> = { x };
    // Two gentle passes resolve helper definitions defined below y (classic Desmos style)
    for (let pass = 0; pass < 2; pass++) {
      for (const h of helperStmts) {
        const stmtIdx = statements.indexOf(h);
        const val = evalNode(h.ast, env, pass === 1 ? trace : undefined, stmtIdx * 1000, 0);
        if (Number.isFinite(val)) {
          env[h.targetName] = val;
        }
      }
    }

    let yVal: number | null = null;
    if (yStmt) {
      const val = evalNode(yStmt.ast, env, trace, statements.indexOf(yStmt) * 1000, 0);
      if (Number.isFinite(val)) yVal = val;
    }

    let y2Val: number | null = null;
    if (y2Stmt) {
      const val = evalNode(y2Stmt.ast, env, trace, statements.indexOf(y2Stmt) * 1000, 0);
      if (Number.isFinite(val)) y2Val = val;
    }

    return { y: yVal, y2: y2Val };
  };

  return {
    statements,
    hasY2: Boolean(y2Stmt),
    evalMain: (x, trace) => evalAllAtX(x, trace).y,
    evalSecondary: (x, trace) => evalAllAtX(x, trace).y2,
    evalPair: evalAllAtX,
    error: null,
  };
}
