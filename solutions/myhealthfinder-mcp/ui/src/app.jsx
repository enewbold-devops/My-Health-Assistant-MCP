import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Card, Button, TopicListCard, TopicDetailCard, UnavailableCard } from './components.jsx';
import { CategoryCard, SearchCard } from './DiscoveryCards.jsx';
import { useTopicApp } from './useTopicApp.js';
import './kit.css';
import './widget.css';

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
  if (!Array.isArray(nodes)) return null;
  return nodes.map((node, index) => {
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

/** Pass the returned page size and offset to the original browse tool. */
function nextPage(data, count) {
  return { language: data.language, offset: data.nextOffset, limit: Math.max(1, count) };
}

function TopicSearch({ data, call, pending }) {
  const [term, setTerm] = useState(data.term);
  const { language } = data;
  return <SearchCard data={data} selectedTerm={term} busy={pending}
    onTermChange={call ? setTerm : undefined}
    onSearch={call ? term => call('search_health_topics', { language, term, offset: 0 }) : undefined}
    onSelect={call ? topic => call('get_health_topic', { topicId: topic.topicId, language }) : undefined}
    onMore={call && data.nextOffset !== null ? () => call('search_health_topics', { ...nextPage(data, data.topics.length), term: data.term }) : undefined} />;
}

/** Match each registered tool to the card that renders its validated output. */
const views = {
  list_health_topics({ data, call, pending }) {
    return <TopicListCard topics={data.topics} language={data.language} busy={pending}
      onSelect={call ? topic => call('get_health_topic', { topicId: topic.topicId, language: data.language }) : undefined}
      onMore={call && data.nextOffset !== null ? () => call('list_health_topics', nextPage(data, data.topics.length)) : undefined} />;
  },
  list_health_categories({ data, call, pending }) {
    return <CategoryCard data={data} busy={pending}
      onMore={call && data.nextOffset !== null ? () => call('list_health_categories', nextPage(data, data.categories.length)) : undefined}
      onExplore={call ? term => call('search_health_topics', { language: data.language, term }) : undefined} />;
  },
  search_health_topics({ data, call, pending }) {
    return <TopicSearch key={data.term} data={data} call={call} pending={pending} />;
  },
  get_health_topic({ data, result, call, back, pending }) {
    const { language } = data;
    if (data.status === 'not_found') {
      return <UnavailableCard language={language} busy={pending} onBack={back}
        onEnglish={language === 'es' && call ? () => call('get_health_topic', { topicId: data.topicId, language: 'en' }) : undefined} />;
    }
    const date = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(data.lastUpdated));
    const article = result._meta?.article;
    return <TopicDetailCard language={language} topic={{ ...data, sourceUrl: safeUrl(data.sourceUrl), lastUpdated: date }} onBack={back}>
      {Array.isArray(article) && <article aria-label={data.title}>
        {article.map((section, i) => <section key={i}>
          {typeof section?.title === 'string' && section.title && <h3>{section.title}</h3>}
          {articleNodes(section?.nodes)}
        </section>)}
      </article>}
    </TopicDetailCard>;
  }
};

function App() {
  const { current, previous, language, ready, canCall, pending, error, linkError, call, back, retry, openLink } = useTopicApp();
  const es = language === 'es';
  const View = current && views[current.tool];
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  return <main aria-busy={pending} onClick={event => {
    const link = event.target.closest('a');
    if (link) openLink(event, safeUrl(link.href));
  }}>
    {View ? <View result={current.result} data={current.result.structuredContent} call={canCall ? call : undefined}
      back={previous ? back : undefined} pending={pending} />
      : <Card label="MyHealthfinder">
        <p role={error ? 'alert' : 'status'}>{error
          ? (es ? 'No se pudo cargar el resultado. Inténtalo de nuevo en el chat.' : 'The result could not be loaded. Try again in chat.')
          : (es ? 'Cargando MyHealthfinder…' : 'Loading MyHealthfinder…')}</p>
      </Card>}
    {ready && !canCall && current && <p>{es ? 'Puedes solicitar otro resultado en el chat.' : 'You can request another result in chat.'}</p>}
    {pending && <p role="status">{es ? 'Cargando…' : 'Loading…'}</p>}
    {error && current && <div role="alert">
      <p>{es ? 'No se pudo cargar el resultado. Inténtalo de nuevo.' : 'The result could not be loaded. Please try again.'}</p>
      {retry && <Button variant="secondary" disabled={pending} onClick={retry}>{es ? 'Intentar de nuevo' : 'Try again'}</Button>}
    </div>}
    {linkError && <p role="alert">{es ? 'No se pudo abrir el enlace.' : 'The link could not be opened.'}</p>}
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
