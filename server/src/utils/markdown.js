import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

marked.setOptions({ gfm: true, breaks: false });

/**
 * Converts a post's Markdown to safe HTML.
 * Outside links get rel="nofollow" and/or open in a new tab, per the SEO settings.
 */
const unescapeHtml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const stripTags = (s) => unescapeHtml(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '-').slice(0, 60) || 'section';

/**
 * Renders a post: safe HTML, a table of contents (from H2/H3) and custom HTML blocks.
 * Custom HTML (a ```html-embed block in the Markdown) is not put in the page itself;
 * it is returned separately and shown in a sandboxed frame, so it cannot touch the rest of the site.
 */
export function renderArticle(md, opts = {}) {
  const embeds = [];
  const toc = [];
  const used = new Set();
  let raw = marked.parse(md || '');
  raw = raw.replace(/<pre><code class="language-html-embed">([\s\S]*?)<\/code><\/pre>/g, (m, code) => {
    embeds.push(unescapeHtml(code).trim());
    return `<div data-embed="${embeds.length - 1}"></div>`;
  });
  raw = raw.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (m, level, inner) => {
    const text = stripTags(inner);
    let id = slug(text);
    for (let n = 2; used.has(id); n += 1) id = `${slug(text)}-${n}`;
    used.add(id);
    toc.push({ id, text, level: Number(level) });
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });
  return { html: clean(raw, opts), toc, embeds };
}

export function renderMarkdown(md, opts = {}) {
  return renderArticle(md, opts).html;
}

function clean(raw, { domain = '', extNofollow = true, extNewTab = true } = {}) {
  const host = domain.replace(/^https?:\/\//, '').replace(/\/+$/, '').toLowerCase();

  return sanitizeHtml(raw, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'figure', 'figcaption', 'iframe']),
    allowedAttributes: {
      a: ['href', 'title', 'rel', 'target'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'title', 'loading', 'referrerpolicy'],
      div: ['data-embed'],
      '*': ['id']
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    // Only YouTube embeds are allowed
    allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com'],
    exclusiveFilter: (frame) => frame.tag === 'iframe' && !frame.attribs.src,
    transformTags: {
      img: (tag, attribs) => ({ tagName: 'img', attribs: { ...attribs, loading: 'lazy' } }),
      // YouTube needs the site address to play embedded videos (error 153 otherwise)
      iframe: (tag, attribs) => ({ tagName: 'iframe', attribs: { ...attribs, referrerpolicy: 'strict-origin-when-cross-origin', allow: attribs.allow || 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share', loading: 'lazy' } }),
      a: (tag, attribs) => {
        const href = attribs.href || '';
        let external = false;
        try {
          const u = new URL(href);
          external = /^https?:$/.test(u.protocol) && u.hostname.toLowerCase().replace(/^www\./, '') !== host.replace(/^www\./, '');
        } catch {
          external = false; // relative link
        }
        if (!external) return { tagName: 'a', attribs: { href, ...(attribs.title ? { title: attribs.title } : {}) } };
        const rel = ['noopener', 'noreferrer'];
        if (extNofollow) rel.push('nofollow');
        return {
          tagName: 'a',
          attribs: { href, rel: rel.join(' '), ...(extNewTab ? { target: '_blank' } : {}), ...(attribs.title ? { title: attribs.title } : {}) }
        };
      }
    }
  });
}

export function readingTime(md) {
  const words = String(md || '').trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}
