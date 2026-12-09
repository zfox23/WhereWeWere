/**
 * A small, dependency-free HTML -> Markdown converter for imported content
 * (exported articles, blog posts, ...). It covers the tags such exports use:
 * paragraphs, headings, emphasis, links, images, lists, quotes, code, rules,
 * figures and simple tables. Anything else keeps its text. Scripts and styles
 * are dropped, and only http(s)/mailto links survive.
 *
 * The output is plain CommonMark (the app renders notes without GFM), so bare
 * URLs are written as <autolinks> and line breaks as hard breaks.
 */

export interface HtmlText {
  kind: 'text';
  text: string;
}

export interface HtmlElement {
  kind: 'el';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

export type HtmlNode = HtmlText | HtmlElement;

const VOID = new Set(['br', 'img', 'hr', 'meta', 'link', 'input', 'source', 'wbr', 'col', 'area', 'base', 'embed', 'param', 'track']);
/** Dropped with everything inside. */
const SKIP = new Set(['script', 'style', 'head', 'noscript', 'template', 'svg', 'iframe', 'object', 'button', 'form']);
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'nav', 'body', 'html',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'figure', 'figcaption',
  'hr', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'dl', 'dt', 'dd', 'address',
]);

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', deg: '°', times: '×', divide: '÷', euro: '€',
  pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶', zwj: '', zwnj: '', shy: '',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, ref: string) => {
    if (ref[0] === '#') {
      const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    const named = NAMED[ref.toLowerCase()];
    return named ?? whole;
  });
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const name = m[1].toLowerCase();
    if (name in attrs) continue; // the first wins, as in browsers
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

/** A forgiving parse into a tree (unclosed tags close with their parent; stray closers are ignored). */
export function parseHtml(html: string): HtmlElement {
  const root: HtmlElement = { kind: 'el', tag: '#root', attrs: {}, children: [] };
  const stack: HtmlElement[] = [root];
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\/\s*([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|(<)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[1]) {
      const tag = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      // <p> and <li> can't contain the blocks that implicitly close them.
      if ((top.tag === 'p' && BLOCK.has(tag)) || (top.tag === 'li' && tag === 'li')) stack.pop();
      const parent = stack[stack.length - 1];
      const el: HtmlElement = { kind: 'el', tag, attrs: parseAttrs(m[3]), children: [] };
      parent.children.push(el);
      if (SKIP.has(tag)) {
        const close = new RegExp(`</\\s*${tag}\\s*>`, 'ig');
        close.lastIndex = re.lastIndex;
        const found = close.exec(html);
        re.lastIndex = found ? close.lastIndex : html.length;
      } else if (!VOID.has(tag) && !m[4]) {
        stack.push(el);
      }
    } else if (m[5] !== undefined) {
      top.children.push({ kind: 'text', text: decodeEntities(m[5]) });
    } else if (m[6]) {
      top.children.push({ kind: 'text', text: '<' });
    }
  }
  return root;
}

export function textContent(node: HtmlNode): string {
  if (node.kind === 'text') return node.text;
  if (SKIP.has(node.tag)) return '';
  if (node.tag === 'br') return '\n';
  return node.children.map(textContent).join('');
}

export function hasClass(el: HtmlElement, name: string): boolean {
  return (el.attrs.class ?? '').split(/\s+/).includes(name);
}

/** Depth-first search for the first element matching `pred`. */
export function findElement(node: HtmlElement, pred: (el: HtmlElement) => boolean): HtmlElement | null {
  for (const child of node.children) {
    if (child.kind !== 'el') continue;
    if (pred(child)) return child;
    const inner = findElement(child, pred);
    if (inner) return inner;
  }
  return null;
}

/** Only absolute web/mail links; anything else (javascript:, relative paths) is dropped. */
export function safeUrl(raw: string | undefined): string | null {
  const url = (raw ?? '').trim();
  if (!/^(https?:\/\/|mailto:)/i.test(url)) return null;
  return url.replace(/[\s<>()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

// Zero-width characters some editors leave behind.
const INVISIBLE_RE = /[​‌‍⁠﻿]/g;

/** Backslash-escape the characters that would otherwise become inline markdown. */
function escapeInline(text: string): string {
  return text.replace(/[\\`*_[\]]/g, (c) => `\\${c}`);
}

/** Emphasis markers must hug the text: `** bold**` isn't bold. */
function wrap(marker: string, inner: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
  return m[2] ? `${m[1]}${marker}${m[2]}${marker}${m[3]}` : inner;
}

function renderInline(nodes: HtmlNode[]): string {
  let out = '';
  for (const n of nodes) {
    if (n.kind === 'text') {
      out += escapeInline(n.text.replace(INVISIBLE_RE, '').replace(/\s+/g, ' '));
      continue;
    }
    if (SKIP.has(n.tag)) continue;
    switch (n.tag) {
      case 'br':
        out += '\n';
        break;
      case 'strong':
      case 'b':
        out += wrap('**', renderInline(n.children));
        break;
      case 'em':
      case 'i':
      case 'cite':
        out += wrap('*', renderInline(n.children));
        break;
      case 'code':
      case 'kbd':
      case 'samp': {
        const code = textContent(n).replace(/\s+/g, ' ').trim();
        if (code) out += code.includes('`') ? `\`\` ${code} \`\`` : `\`${code}\``;
        break;
      }
      case 'a': {
        const text = renderInline(n.children).replace(/\s*\n\s*/g, ' ').trim();
        const href = safeUrl(n.attrs.href);
        if (href && text && text !== escapeInline(n.attrs.href ?? '')) out += `[${text}](${href})`;
        else if (href) out += `<${href}>`;
        else out += text;
        break;
      }
      case 'img': {
        const src = safeUrl(n.attrs.src);
        const alt = (n.attrs.alt ?? '').replace(INVISIBLE_RE, '').replace(/[[\]\\]/g, '').replace(/\s+/g, ' ').trim();
        if (src) out += `![${alt}](${src})`;
        break;
      }
      default:
        out += BLOCK.has(n.tag) ? ` ${renderInline(n.children)} ` : renderInline(n.children);
    }
  }
  return out;
}

/**
 * Inline markdown -> a paragraph: whitespace tidied per line, line breaks as
 * hard breaks, and line starts that would turn into blocks escaped.
 */
function paragraph(inline: string): string {
  const lines = inline
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .map((l) => l.replace(/^(\d+)([.)])(\s)/, '$1\\$2$3').replace(/^([#>+=-])/, '\\$1'));
  // One break is a hard break inside the paragraph; an empty line (two breaks) starts a new one.
  let out = '';
  let blank = false;
  for (const line of lines) {
    if (!line) {
      blank = out !== '';
      continue;
    }
    out += out === '' ? line : `${blank ? '\n\n' : '  \n'}${line}`;
    blank = false;
  }
  return out;
}

function isBlockNode(n: HtmlNode): n is HtmlElement {
  return n.kind === 'el' && BLOCK.has(n.tag);
}

function renderList(el: HtmlElement): string[] {
  const ordered = el.tag === 'ol';
  let next = Number.parseInt(el.attrs.start ?? '1', 10);
  if (!Number.isFinite(next)) next = 1;
  const items: string[] = [];
  for (const child of el.children) {
    if (child.kind === 'text' && !child.text.trim()) continue;
    const body = child.kind === 'el' && child.tag === 'li' ? renderBlocks(child.children).join('\n') : renderBlocks([child]).join('\n');
    if (!body) continue;
    const marker = ordered ? `${next++}. ` : '- ';
    const indent = ' '.repeat(marker.length);
    items.push(marker + body.split('\n').map((l, i) => (i === 0 || !l ? l : indent + l)).join('\n'));
  }
  return items.length ? [items.join('\n')] : [];
}

function renderTable(el: HtmlElement): string[] {
  const rows: string[] = [];
  const visit = (node: HtmlElement) => {
    for (const child of node.children) {
      if (child.kind !== 'el') continue;
      if (child.tag === 'tr') {
        const cells = child.children
          .filter((c): c is HtmlElement => c.kind === 'el' && (c.tag === 'td' || c.tag === 'th'))
          .map((c) => paragraph(renderInline(c.children)).replace(/\s*\n\s*/g, ' '))
          .filter(Boolean);
        if (cells.length) rows.push(cells.join(' | '));
      } else {
        visit(child);
      }
    }
  };
  visit(el);
  return rows.length ? [rows.join('  \n')] : [];
}

function renderBlock(el: HtmlElement): string[] {
  const heading = /^h([1-6])$/.exec(el.tag);
  if (heading) {
    const text = paragraph(renderInline(el.children)).replace(/\s*\n\s*/g, ' ').replace(/^\\/, '');
    return text ? [`${'#'.repeat(Number(heading[1]))} ${text}`] : [];
  }
  switch (el.tag) {
    case 'hr':
      return ['---'];
    case 'pre': {
      const code = textContent(el).replace(/^\n/, '').replace(/\s+$/, '');
      if (!code) return [];
      const fence = code.includes('```') ? '~~~' : '```';
      return [`${fence}\n${code}\n${fence}`];
    }
    case 'blockquote': {
      const inner = renderBlocks(el.children).join('\n\n');
      return inner ? [inner.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n')] : [];
    }
    case 'ul':
    case 'ol':
      return renderList(el);
    case 'table':
      return renderTable(el);
    case 'figcaption': {
      const caption = paragraph(renderInline(el.children));
      return caption ? [wrap('*', caption.replace(/\s*\n\s*/g, ' '))] : [];
    }
    default:
      return renderBlocks(el.children);
  }
}

/** Markdown blocks (paragraphs, headings, lists, ...) for a list of sibling nodes. */
export function renderBlocks(nodes: HtmlNode[]): string[] {
  const out: string[] = [];
  let run: HtmlNode[] = [];
  const flush = () => {
    const p = paragraph(renderInline(run));
    if (p) out.push(p);
    run = [];
  };
  for (const n of nodes) {
    if (n.kind === 'el' && SKIP.has(n.tag)) continue;
    if (!isBlockNode(n)) {
      run.push(n);
      continue;
    }
    flush();
    out.push(...renderBlock(n));
  }
  flush();
  return out;
}

/** Convert an HTML document or fragment to Markdown. */
export function htmlToMarkdown(html: string): string {
  return renderBlocks(parseHtml(html).children).join('\n\n').trim();
}
