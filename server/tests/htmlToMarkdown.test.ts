import { describe, expect, it } from 'vitest';
import { decodeEntities, htmlToMarkdown, safeUrl } from '../src/services/htmlToMarkdown';

describe('htmlToMarkdown', () => {
  it('converts paragraphs, headings and inline formatting', () => {
    const md = htmlToMarkdown(
      '<h2>Why it matters</h2><p>Some <strong>bold</strong> and <em>soft </em>words, with <a href="https://example.com/a">a link</a>.</p><p>Next</p>',
    );
    expect(md).toBe('## Why it matters\n\nSome **bold** and *soft* words, with [a link](https://example.com/a).\n\nNext');
  });

  it('turns <br> into hard breaks and drops empty paragraphs', () => {
    expect(htmlToMarkdown('<p>one<br>two</p><p> </p><p><br></p><p>three</p>')).toBe('one  \ntwo\n\nthree');
  });

  it('renders lists, nested lists, quotes, code and rules', () => {
    const md = htmlToMarkdown(
      '<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul><ol start="3"><li>x</li><li>y</li></ol>'
      + '<blockquote><p>quoted</p><p>twice</p></blockquote><pre>let x = 1;\n  x++;</pre><hr><p>after</p>',
    );
    expect(md).toBe([
      '- a\n- b\n  - c',
      '3. x\n4. y',
      '> quoted\n>\n> twice',
      '```\nlet x = 1;\n  x++;\n```',
      '---',
      'after',
    ].join('\n\n'));
  });

  it('keeps images, figures and only safe links', () => {
    const md = htmlToMarkdown(
      '<figure><img src="https://img.example/p.jpg" alt="A [view]"><figcaption>From my window</figcaption></figure>'
      + '<p><a href="javascript:alert(1)">bad</a> <a href="/relative">rel</a> <a href="https://x.test">https://x.test</a></p>',
    );
    expect(md).toBe('![A view](https://img.example/p.jpg)\n\n*From my window*\n\nbad rel <https://x.test>');
  });

  it('escapes text that would otherwise become markdown', () => {
    expect(htmlToMarkdown('<p># not a heading</p><p>1. not a list</p><p>a*b_c [d]</p>'))
      .toBe('\\# not a heading\n\n1\\. not a list\n\na\\*b\\_c \\[d\\]');
  });

  it('drops scripts and styles, survives malformed attributes and unclosed tags', () => {
    expect(htmlToMarkdown('<style>p{}</style><script>alert(1)</script><p>ok<p>next')).toBe('ok\n\nnext');
    // LinkedIn writes alt=""Title"​, rest" — the parse must not swallow the rest of the document.
    expect(htmlToMarkdown('<img src="https://i.test/a" alt=""Psy"​, x" /><h1>T</h1>')).toBe('![](https://i.test/a)\n\n# T');
  });

  it('decodes entities', () => {
    expect(decodeEntities('a &amp; b &lt;c&gt; &#8217;&#x2014;&nbsp;&bogus;')).toBe('a & b <c> ’— &bogus;');
  });

  it('only accepts absolute web and mail URLs, encoding what would break a link', () => {
    expect(safeUrl('https://a.test/x y(1)')).toBe('https://a.test/x%20y%281%29');
    expect(safeUrl('mailto:me@a.test')).toBe('mailto:me@a.test');
    expect(safeUrl('data:text/html,hi')).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
  });
});
