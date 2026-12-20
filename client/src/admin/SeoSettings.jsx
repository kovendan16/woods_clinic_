import { useEffect, useState } from 'react';
import { api, formatDate } from '../api.js';
import { Field, ToggleRow, useToast } from './ui.jsx';
import { PageHead } from './AdminLayout.jsx';

export default function SeoSettings() {
  const toast = useToast();
  const [s, setS] = useState(null);
  const [defRobots, setDefRobots] = useState('');
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadMap = () => api('/settings/sitemap-preview').then((d) => setEntries(d.entries)).catch(() => {});
  useEffect(() => {
    api('/settings').then((d) => { setS(d.settings); setDefRobots(d.defaultRobots); }).catch((e) => toast(e.message));
    loadMap();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <p className="muted">Loading…</p>;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const flag = (k) => (v) => setS({ ...s, [k]: v });
  const base = `https://${s.domain}`;

  async function save() {
    setBusy(true);
    try {
      const d = await api('/settings', { method: 'PUT', body: s });
      setS(d.settings);
      setDefRobots(d.defaultRobots);
      loadMap();
      toast('SEO settings saved');
    } catch (e) { toast(e.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="SEO & site settings" text="Sitemap, robots.txt, link rules and custom code for the whole website.">
        <button className="abtn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save settings'}</button>
      </PageHead>
      <div className="row" style={{ gap: 20, alignItems: 'flex-start' }}>
        <div className="stack" style={{ flex: '1 1 460px', minWidth: 0, gap: 20 }}>
          <section className="panel pad stack" style={{ gap: 14 }}>
            <h2 style={{ fontSize: 18 }}>Website address</h2>
            <Field label="Domain" id="seo-domain" hint="Used for the sitemap, canonical links and robots.txt."><input id="seo-domain" className="input" value={s.domain} onChange={set('domain')} /></Field>
          </section>

          <section className="panel pad stack" style={{ gap: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 18 }}>Sitemap</h2><span className={`status ${s.autoSitemap ? 's-Published' : 's-Draft'}`}>{s.autoSitemap ? 'Automatic' : 'Off'}</span></div>
            <div>
              <ToggleRow label="Create the sitemap automatically" hint="Built live from published posts, so it updates whenever you publish, edit or delete a post" checked={s.autoSitemap} onChange={flag('autoSitemap')} />
              <ToggleRow label="Tell Google when the sitemap changes" hint="Also submit the sitemap once in Google Search Console" checked={s.pingGoogle} onChange={flag('pingGoogle')} />
            </div>
            <div className="row" style={{ justifyContent: 'space-between', gap: 10, padding: '12px 14px', borderRadius: 12, background: '#F4F3EC' }}>
              <a className="code" href="/sitemap.xml" target="_blank" rel="noreferrer" style={{ overflowWrap: 'anywhere' }}>{base}/sitemap.xml</a>
              <span className="small muted">{entries.length} links</span>
            </div>
            <div className="table-wrap" style={{ border: '1px solid #ECEADF', borderRadius: 12, maxHeight: 360, overflowY: 'auto' }}>
              <table className="t" style={{ minWidth: 440 }}>
                <thead><tr><th scope="col" style={{ width: '62%' }}>Page</th><th scope="col" style={{ width: '22%' }}>Updated</th><th scope="col" style={{ width: '16%' }}>Priority</th></tr></thead>
                <tbody>{entries.map((e) => <tr key={e.loc}><td className="small" style={{ overflowWrap: 'anywhere' }}>{e.loc}</td><td className="small">{e.lastmod ? formatDate(e.lastmod) : '—'}</td><td className="small">{e.priority}</td></tr>)}</tbody>
              </table>
            </div>
            <span className="small muted">The list shows the saved settings. Save to refresh it.</span>
          </section>

          <section className="panel pad stack" style={{ gap: 6 }}>
            <h2 style={{ fontSize: 18 }}>Link settings</h2>
            <ToggleRow label="Add nofollow to outside links in posts" hint='Links to other websites get rel="nofollow"' checked={s.extNofollow} onChange={flag('extNofollow')} />
            <ToggleRow label="Open outside links in a new tab" checked={s.extNewTab} onChange={flag('extNewTab')} />
            <ToggleRow label="Show category pages in Google" hint="index or noindex for /blog/category/ pages" checked={s.categoryIndex} on="index" off="noindex" onChange={flag('categoryIndex')} />
          </section>
        </div>

        <div className="stack" style={{ flex: '1 1 420px', minWidth: 0, gap: 20 }}>
          <section className="panel pad stack" style={{ gap: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 18 }}>robots.txt</h2><button className="mini" onClick={() => setS({ ...s, robotsTxt: defRobots })}>Reset to default</button></div>
            <ToggleRow label="Allow search engines" hint="Turn off only while the site is being built" checked={s.allowBots} on="Allowed" off="Blocked" onChange={flag('allowBots')} />
            {!s.allowBots && <div className="error-box" role="alert">Search engines are blocked. The site will not appear in Google, and robots.txt is set to block everything.</div>}
            <Field label={`File content (${base}/robots.txt)`} id="seo-robots">
              <textarea id="seo-robots" className="input code" rows={9} spellCheck={false} value={s.robotsTxt} onChange={set('robotsTxt')} disabled={!s.allowBots} />
            </Field>
          </section>

          <section className="panel pad stack" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 18 }}>Custom code</h2>
            <p className="small muted">For Google Analytics, Search Console verification, Meta Pixel or chat widgets. Added to public pages only, never to the staff area. Only paste code from sources you trust.</p>
            <Field label="Header code (inside <head>)" id="seo-head"><textarea id="seo-head" className="input code" rows={5} spellCheck={false} placeholder={'<meta name="google-site-verification" content="…">'} value={s.headCode} onChange={set('headCode')} /></Field>
            <Field label="Body code (after <body>)" id="seo-body"><textarea id="seo-body" className="input code" rows={3} spellCheck={false} value={s.bodyCode} onChange={set('bodyCode')} /></Field>
            <Field label="Footer code (before </body>)" id="seo-foot"><textarea id="seo-foot" className="input code" rows={3} spellCheck={false} value={s.footCode} onChange={set('footCode')} /></Field>
          </section>
        </div>
      </div>
    </>
  );
}
