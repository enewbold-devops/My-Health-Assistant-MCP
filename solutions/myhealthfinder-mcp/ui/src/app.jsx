import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Card, Button, TopicListCard, TopicDetailCard, UnavailableCard } from './components.jsx';
import { CategoryCard, SearchCard, GROUPS } from './DiscoveryCards.jsx';
import './kit.css';
import './widget.css';

const protocolVersion = '2026-01-26';
const origin = 'https://odphp.health.gov';
const tags = new Set(['p', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'br', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'sup', 'sub', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'caption']);

/** Accept only publisher links, independently of the server's content projection. */
function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === origin && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

/** Convert the server's inert article tree into React elements without an HTML sink. */
function articleNodes(nodes) {
  return (nodes || []).map((node, index) => {
    if (typeof node === 'string') return node;
    if (!node || (!tags.has(node.tag) && node.tag !== 'a')) return null;
    const children = articleNodes(node.children);
    if (node.tag === 'a') {
      const href = safeUrl(node.href);
      return href ? <a key={index} href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span key={index}>{children}</span>;
    }
    return React.createElement(node.tag, { key: index }, children);
  });
}

function savedResult() {
  const saved = window.openai?.widgetState?.privateContent;
  const data = saved?.result?.structuredContent;
  return saved?.version === 1 && data && ['en', 'es'].includes(data.language)
    && (Array.isArray(data.categories) || Array.isArray(data.topics) || ['found', 'not_found'].includes(data.status)) ? saved.result : null;
}

/** Retain a public-result snapshot within this widget, and a small selection context for the model. */
function persist(result) {
  const data = result.structuredContent;
  const context = Array.isArray(data.categories)
    ? `Viewing a ${data.language} MyHealthfinder category page.`
    : Array.isArray(data.topics)
      ? (typeof data.term === 'string' ? `Viewing ${data.term} topic results in ${data.language}.` : `Viewing a ${data.language} MyHealthfinder topic catalog page.`)
      : `Viewing MyHealthfinder topic ${data.topicId} in ${data.language}; status: ${data.status}.`;
  try { window.openai?.setWidgetState?.({ modelContent: context, privateContent: { version: 1, result } }); } catch { /* Optional host extension. */ }
}

function App() {
  const restored = useRef(savedResult());
  const [result, setResult] = useState(restored.current);
  const [ready, setReady] = useState(false);
  const [canCall, setCanCall] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState(restored.current?.structuredContent?.term || '');
  const lastCall = useRef(null);
  const bridge = useRef({ origin: '*', id: 1, pending: null, ready: false, initial: false, focus: false, capabilities: {} });
  const data = result?.structuredContent;
  const language = data?.language === 'es' ? 'es' : 'en';
  const es = language === 'es';

  useEffect(() => {
    const b = bridge.current;
    const post = fields => window.parent.postMessage({ jsonrpc: '2.0', ...fields }, b.origin);
    const finish = () => { if (b.pending) clearTimeout(b.pending.timer); b.pending = null; setPending(false); };
    const show = value => {
      finish();
      if (value?.isError || !value?.structuredContent) { setError(true); return; }
      setError(false); if (typeof value.structuredContent.term === 'string') setSelectedTerm(value.structuredContent.term); setResult(value); persist(value);
    };
    const onMessage = event => {
      const rpc = event.data;
      if (event.source !== window.parent || !rpc || rpc.jsonrpc !== '2.0' || (b.origin !== '*' && b.origin !== event.origin)) return;
      if (rpc.id === 1 && !b.ready && rpc.result?.protocolVersion === protocolVersion) {
        b.origin = event.origin && event.origin !== 'null' ? event.origin : '*';
        b.ready = true; b.capabilities = rpc.result.hostCapabilities || {};
        setReady(true); setCanCall(Boolean(b.capabilities.serverTools));
        post({ method: 'ui/notifications/initialized', params: {} });
      } else if (b.ready && rpc.method === 'ui/notifications/tool-result') {
        if (!b.initial && restored.current) b.initial = true;
        else { b.initial = true; show(rpc.params); }
      } else if (b.ready && rpc.method === 'ui/notifications/tool-cancelled') { finish(); setError(true); }
      else if (b.pending && rpc.id === b.pending.id) { if (rpc.error) { finish(); setError(true); } else { b.focus = !rpc.result?.isError && Boolean(rpc.result?.structuredContent); show(rpc.result); } }
      else if (rpc.id === 1 && rpc.error) setError(true);
    };
    const onClick = event => {
      const link = event.target.closest('a');
      const url = link && safeUrl(link.href);
      if (!url || !b.ready || !b.capabilities.openLinks) return;
      event.preventDefault(); post({ id: ++b.id, method: 'ui/open-link', params: { url } });
    };
    window.addEventListener('message', onMessage);
    document.addEventListener('click', onClick);
    if (window.parent !== window) post({ id: 1, method: 'ui/initialize', params: { appInfo: { name: 'MyHealthfinder', version: '1.0.0' }, appCapabilities: {}, protocolVersion } });
    const observer = new ResizeObserver(() => { if (b.ready) post({ method: 'ui/notifications/size-changed', params: { height: document.body.offsetHeight } }); });
    observer.observe(document.body);
    return () => { window.removeEventListener('message', onMessage); document.removeEventListener('click', onClick); observer.disconnect(); if (b.pending) clearTimeout(b.pending.timer); };
  }, []);

  function call(name, args) {
    const b = bridge.current;
    if (!b.ready || !b.capabilities.serverTools || b.pending) return;
    const id = ++b.id;
    lastCall.current = { name, args };
    b.pending = { id, timer: setTimeout(() => { b.pending = null; setPending(false); setError(true); }, 15000) };
    setError(false); setPending(true);
    window.parent.postMessage({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }, b.origin);
  }

  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => {
    if (!bridge.current.focus) return;
    bridge.current.focus = false;
    const heading = document.querySelector('.mhf-card h2');
    if (heading) { heading.tabIndex = -1; heading.focus(); }
  }, [result]);
  const controls = ready && canCall && !pending;
  const available = ready && canCall;
  const validSource = data?.sourceUrl && safeUrl(data.sourceUrl);
  let card;
  if (!data) card = <Card label="MyHealthfinder"><p role="status">{error ? 'The result could not be loaded. Please try again in chat.' : 'Loading MyHealthfinder…'}</p></Card>;
  else if (Array.isArray(data.categories)) card = <CategoryCard data={data} busy={pending}
    onMore={available && data.nextOffset != null ? () => call('list_health_categories', { language, offset: data.nextOffset, limit: Math.max(1, data.categories.length) }) : undefined}
    onExplore={available ? term => call('search_health_topics', { language, term }) : undefined} />;
  else if (Array.isArray(data.topics) && typeof data.term === 'string') {
    if (!GROUPS.some(group => group[0] === data.term)) card = <Card label={es ? 'Grupo no disponible' : 'Group unavailable'}><h2>{es ? 'Grupo no disponible' : 'Group unavailable'}</h2><p>{es ? 'Solicite otro grupo en el chat.' : 'Request another group in chat.'}</p></Card>;
    else card = <SearchCard data={data} selectedTerm={selectedTerm || data.term} busy={pending}
      onTermChange={available ? setSelectedTerm : undefined}
      onSearch={available ? term => call('search_health_topics', { language, term, offset: 0 }) : undefined}
      onSelect={available ? topic => call('get_health_topic', { topicId: topic.topicId, language }) : undefined}
      onMore={available && data.nextOffset != null ? () => call('search_health_topics', { language, term: data.term, offset: data.nextOffset, limit: Math.max(1, data.topics.length) }) : undefined} />;
  }
  else if (Array.isArray(data.topics)) card = <TopicListCard topics={data.topics} language={language} onSelect={controls ? topic => call('get_health_topic', { topicId: topic.topicId, language }) : undefined} onMore={controls && data.nextOffset != null ? () => call('list_health_topics', { language, offset: data.nextOffset, limit: data.topics.length }) : undefined} />;
  else if (data.status === 'found') {
    const date = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(data.lastUpdated));
    card = <TopicDetailCard language={language} topic={{ ...data, sourceUrl: validSource, lastUpdated: date }}><article aria-label={data.title}>{result?._meta?.article?.map((section, i) => <section key={i}>{section.title && <h2>{section.title}</h2>}{articleNodes(section.nodes)}</section>)}</article></TopicDetailCard>;
  } else card = <UnavailableCard language={language} onEnglish={es && controls ? () => call('get_health_topic', { topicId: data.topicId, language: 'en' }) : undefined} />;
  return <main aria-busy={pending}>{card}{ready && !canCall && data && <p>{es ? 'Puedes solicitar otro resultado en el chat.' : 'You can request another result in chat.'}</p>}{pending && <p role="status">{es ? 'Cargando…' : 'Loading…'}</p>}{error && data && <div role="alert"><p>{es ? 'No se pudo cargar el resultado. Inténtalo de nuevo.' : 'The result could not be loaded. Please try again.'}</p>{available && lastCall.current && <Button variant="secondary" disabled={pending} onClick={() => call(lastCall.current.name, lastCall.current.args)}>{es ? 'Intentar de nuevo' : 'Try again'}</Button>}</div>}</main>;
}

createRoot(document.getElementById('root')).render(<App />);
