/**
 * Shows a post's custom HTML blocks. Each one runs in a sandboxed frame: scripts, forms and
 * widgets work, but the code cannot read cookies, the staff login or anything else on the site.
 * The frame grows to fit its content.
 */
const SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';

function frameDoc(code, id) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base target="_blank">
<style>html,body{margin:0;padding:0;font-family:Roboto,system-ui,sans-serif;color:#3E4B41;font-size:17px;line-height:1.6}img,iframe,video{max-width:100%}</style>
</head><body>${code}
<script>(function(){var last=0;function send(){var h=Math.ceil(document.documentElement.scrollHeight);if(h!==last){last=h;parent.postMessage({wcEmbed:${JSON.stringify(id)},h:h},'*');}}
window.addEventListener('load',send);new ResizeObserver(send).observe(document.documentElement);setInterval(send,1000);send();})();</script>
</body></html>`;
}

/** Replaces each <div data-embed="n"> inside `root` with a sandboxed frame. Returns a clean-up function. */
export function mountEmbeds(root, embeds) {
  if (!root || !embeds?.length) return () => {};
  const frames = new Map();
  root.querySelectorAll('div[data-embed]').forEach((slot) => {
    const i = Number(slot.getAttribute('data-embed'));
    if (!embeds[i] || slot.querySelector('iframe')) return;
    const id = `e${i}-${Math.random().toString(36).slice(2, 8)}`;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', SANDBOX);
    f.setAttribute('title', 'Embedded content');
    f.setAttribute('loading', 'lazy');
    f.className = 'embed-frame';
    f.style.cssText = 'width:100%;border:0;display:block;height:120px;aspect-ratio:auto;border-radius:0;margin:0';
    f.srcdoc = frameDoc(embeds[i], id);
    slot.className = 'embed-slot';
    slot.appendChild(f);
    frames.set(id, f);
  });
  const onMsg = (e) => {
    const f = frames.get(e.data?.wcEmbed);
    if (f && e.source === f.contentWindow && Number.isFinite(e.data.h)) f.style.height = `${Math.min(Math.max(e.data.h, 40), 6000)}px`;
  };
  window.addEventListener('message', onMsg);
  return () => window.removeEventListener('message', onMsg);
}
