import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { marked } from 'marked';
import TurndownService from 'turndown';

/**
 * A "what you see is what you get" article editor. You see real headings, bold text, links,
 * images and videos while writing. The article is still saved as Markdown, so existing posts,
 * the blog page and the .md files on the server all keep working.
 */
marked.setOptions({ gfm: true, breaks: false });

const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*', strongDelimiter: '**' });
td.keep(['iframe']); // YouTube videos are stored as an <iframe> line
td.remove(['script', 'style', 'meta']);
// The editor wraps videos in a non-editable box; save only the iframe itself.
td.addRule('videoBox', {
  filter: (node) => node.nodeName === 'DIV' && node.classList.contains('ve-video'),
  replacement: (content, node) => {
    const f = node.querySelector('iframe');
    return f ? `\n\n<iframe src="${f.getAttribute('src')}" title="Video" allowfullscreen></iframe>\n\n` : '';
  }
});

// Custom HTML blocks are shown as a box (click to edit) and saved as a ```html-embed block.
td.addRule('htmlEmbed', {
  filter: (node) => node.nodeName === 'DIV' && node.classList.contains('ve-embed'),
  replacement: (content, node) => {
    const code = (node.getAttribute('data-code') || '').trim();
    if (!code) return '';
    const fence = code.includes('```') ? '````' : '```';
    return `\n\n${fence}html-embed\n${code}\n${fence}\n\n`;
  }
});

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
function embedBox(code) {
  const preview = code.length > 220 ? `${code.slice(0, 220)}…` : code;
  return `<div class="ve-embed" contenteditable="false" data-code="${esc(code)}"><span class="ve-embed-tag">&lt;/&gt; Custom HTML · click to edit</span><code>${esc(preview)}</code></div>`;
}

const toHtml = (md) => {
  const html = marked.parse(md || '')
    .replace(/<pre><code class="language-html-embed">([\s\S]*?)<\/code><\/pre>/g, (m, code) => embedBox(unesc(code).trim()));
  // Show YouTube embeds as a tidy, non-editable video box.
  return html.replace(/<iframe\b[^>]*src="([^"]+)"[^>]*>\s*<\/iframe>/gi, (m, src) => videoBox(src));
};
const toMarkdown = (html) => td.turndown(html || '').replace(/\n{3,}/g, '\n\n').trim();

function videoBox(src) {
  return `<div class="ve-video" contenteditable="false"><iframe src="${src}" title="Video" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const VisualEditor = forwardRef(function VisualEditor({ value, onChange, placeholder, onEditEmbed }, ref) {
  const box = useRef(null);
  const lastMd = useRef(null); // what we last sent up, so typing does not reset the content
  const saved = useRef(null); // where the cursor was, for toolbar buttons and the image picker

  // Load the article (and reload when it changes from outside, e.g. opening another post).
  useEffect(() => {
    if (!box.current || value === lastMd.current) return;
    box.current.innerHTML = toHtml(value);
    lastMd.current = value;
  }, [value]);

  const emit = () => {
    const md = toMarkdown(box.current.innerHTML);
    lastMd.current = md;
    onChange(md);
  };

  const saveRange = () => {
    const s = window.getSelection();
    if (s && s.rangeCount && box.current.contains(s.anchorNode)) saved.current = s.getRangeAt(0).cloneRange();
  };
  const restoreRange = () => {
    box.current.focus();
    const s = window.getSelection();
    if (saved.current && box.current.contains(saved.current.startContainer)) {
      s.removeAllRanges();
      s.addRange(saved.current);
    } else { // never clicked in the article yet: add at the end
      const r = document.createRange();
      r.selectNodeContents(box.current);
      r.collapse(false);
      s.removeAllRanges();
      s.addRange(r);
    }
  };
  const exec = (cmd, arg) => {
    restoreRange();
    document.execCommand(cmd, false, arg);
    saveRange();
    emit();
  };
  const selectedText = () => (saved.current ? saved.current.toString() : '');

  useImperativeHandle(ref, () => ({
    saveRange,
    selectedText,
    bold: () => exec('bold'),
    italic: () => exec('italic'),
    heading: (level) => {
      restoreRange();
      const block = window.getSelection().anchorNode?.parentElement?.closest('h2,h3');
      document.execCommand('formatBlock', false, block && block.tagName === `H${level}` ? 'P' : `H${level}`); // press again to undo
      saveRange();
      emit();
    },
    list: () => exec('insertUnorderedList'),
    quote: () => {
      restoreRange();
      const inQuote = window.getSelection().anchorNode?.parentElement?.closest('blockquote');
      document.execCommand('formatBlock', false, inQuote ? 'P' : 'BLOCKQUOTE');
      saveRange();
      emit();
    },
    link: (href, text) => {
      restoreRange();
      if (window.getSelection().toString()) document.execCommand('createLink', false, href);
      else document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(text || href)}</a>&nbsp;`);
      saveRange();
      emit();
    },
    image: (src, alt) => exec('insertHTML', `<p><img src="${esc(src)}" alt="${esc(alt || '')}"></p><p><br></p>`),
    video: (src) => exec('insertHTML', `${videoBox(esc(src))}<p><br></p>`),
    embed: (code) => exec('insertHTML', `${embedBox(code)}<p><br></p>`),
    focus: () => box.current?.focus()
  }));

  return (
    <div
      ref={box}
      className="prose ve"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label="Article"
      data-placeholder={placeholder}
      onInput={emit}
      onClick={(e) => {
        const boxEl = e.target.closest?.('.ve-embed');
        if (!boxEl || !onEditEmbed) return;
        onEditEmbed(boxEl.getAttribute('data-code') || '', (code) => {
          if (!code) boxEl.remove();
          else boxEl.outerHTML = embedBox(code);
          emit();
        });
      }}
      onBlur={() => { saveRange(); emit(); }}
      onKeyUp={saveRange}
      onMouseUp={saveRange}
      onPaste={(e) => {
        // Paste as clean text (pasting from Word or websites otherwise brings hidden styling).
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        document.execCommand('insertText', false, text);
        emit();
      }}
      onKeyDown={(e) => {
        // Delete a selected video box with Backspace/Delete.
        if ((e.key === 'Backspace' || e.key === 'Delete') && e.target === box.current) {
          const s = window.getSelection();
          const node = s.anchorNode?.nodeType === 1 ? s.anchorNode : s.anchorNode?.parentElement;
          const vid = node?.closest?.('.ve-video, .ve-embed');
          if (vid) { e.preventDefault(); vid.remove(); emit(); }
        }
      }}
    />
  );
});

export default VisualEditor;
