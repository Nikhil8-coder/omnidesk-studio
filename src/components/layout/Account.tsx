import { useEffect, useRef, useState } from 'react';
import type { WorkspaceFile } from '../../types/workspace';

type User = { email: string; name: string; admin: boolean };
type Row = { email: string; name: string; first: number; last: number; count: number };

export function Account({ file, onSave }: { file: WorkspaceFile | null; onSave: (text: string) => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState('');
  const [panel, setPanel] = useState<'ai' | 'admin' | null>(null);
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLDivElement>(null);

  const call = async (url: string, t: string, body?: unknown) => {
    const r = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Request failed');
    return j;
  };

  // Loads Google sign-in only where the backend is configured.
  useEffect(() => {
    if (user) return;
    let live = true;
    fetch('/api/auth').then((r) => r.json()).then(({ clientId }) => {
      if (!live || !clientId) return;
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.onload = () => {
        const g = (window as any).google.accounts.id;
        g.initialize({
          client_id: clientId,
          callback: async ({ credential }: { credential: string }) => {
            try {
              setUser(await call('/api/auth', credential, {}));
              setToken(credential);
            } catch (e) { alert((e as Error).message); }
          },
        });
        if (button.current) g.renderButton(button.current, { size: 'medium', type: 'icon' });
      };
      document.head.appendChild(s);
    }).catch(() => {});
    return () => { live = false; };
  }, [user]);

  const ask = async () => {
    setBusy(true);
    try {
      const context = file ? JSON.stringify(file.payload) : '';
      setAnswer((await call('/api/ai', token, { prompt, context })).text);
    } catch (e) { setAnswer((e as Error).message); }
    setBusy(false);
  };

  const openAdmin = async () => {
    setPanel('admin');
    try { setRows((await call('/api/admin', token)).users); setAnswer(''); }
    catch (e) { setAnswer((e as Error).message); }
  };

  if (!user) return <div ref={button} title="Sign in with Google (your name, email and sign-in times are recorded)" />;
  const btn = 'px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-100';
  return (
    <>
      <button className={btn} onClick={() => { setPanel('ai'); setAnswer(''); }}>Ask AI</button>
      {user.admin && <button className={btn} onClick={openAdmin}>Admin</button>}
      <button className={btn} title={user.email} onClick={() => { setUser(null); setToken(''); setPanel(null); }}>Sign out</button>
      {panel && (
        <div className="fixed top-12 right-0 bottom-0 z-40 w-full max-w-md overflow-auto bg-slate-900 border-l border-slate-700 p-4 space-y-3 text-xs text-slate-200">
          <button className={btn} onClick={() => setPanel(null)}>Close</button>
          {panel === 'ai' ? (
            <>
              <textarea className="w-full h-24 bg-slate-950 border border-slate-700 rounded-lg p-2" value={prompt}
                onChange={(e) => setPrompt(e.target.value)} placeholder="Summarise, explain or draft something from the open file" />
              <button className={btn} disabled={busy || !prompt} onClick={ask}>{busy ? 'Working…' : 'Send'}</button>
              <div className="whitespace-pre-wrap">{answer}</div>
              {answer && <button className={btn} onClick={() => onSave(answer)}>Save as document</button>}
            </>
          ) : (
            <>
              <div>{answer || `${rows.length} signed-in users`}</div>
              {rows.map((r) => (
                <div key={r.email} className="border-b border-slate-800 pb-2">
                  <b>{r.name}</b><div>{r.email}</div>
                  <div className="text-slate-400">{r.count} sign-ins. First {new Date(r.first).toLocaleString()}, last {new Date(r.last).toLocaleString()}</div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </>
  );
}
