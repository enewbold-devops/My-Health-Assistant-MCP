import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Card } from '../src/components.jsx';
import { CategoryCard, SearchCard } from './DiscoveryCards.jsx';
import '../src/kit.css';
import './preview.css';

const categoryNames = { en: ['Sample category A', 'Sample category B', 'Sample category C', 'Sample category D'], es: ['Categoría de muestra A', 'Categoría de muestra B', 'Categoría de muestra C', 'Categoría de muestra D'] };
const topicNames = { en: ['Sample topic A', 'Sample topic B', 'Sample topic C', 'Sample topic D'], es: ['Tema de muestra A', 'Tema de muestra B', 'Tema de muestra C', 'Tema de muestra D'] };

/** Fixture-only review: simulated calls do not contact the server or publisher. */
function Preview() {
  const [view, setView] = useState('categories');
  const [language, setLanguage] = useState('en');
  const [term, setTerm] = useState('healthy-living');
  const [selectedTerm, setSelectedTerm] = useState(term);
  const [page, setPage] = useState(0);
  const [state, setState] = useState('success');
  const [detail, setDetail] = useState(null);
  const es = language === 'es';
  const switchView = value => { setView(value); setPage(0); setState('success'); setDetail(null); };
  const changeLanguage = value => { setLanguage(value); setPage(0); setDetail(null); };
  const categories = categoryNames[language].slice(page, page + 3).map((title, index) => ({ categoryId: String(page + index + 1), title }));
  const topics = topicNames[language].slice(page, page + 3).map((title, index) => ({ topicId: String(page + index + 1), title }));
  const categoryData = { language, categories: state === 'empty' ? [] : categories, total: state === 'empty' ? 0 : 4, nextOffset: state === 'empty' || page >= 3 ? null : 3 };
  const searchData = { language, term, topics: state === 'empty' ? [] : topics, total: state === 'empty' ? 0 : 4, nextOffset: state === 'empty' || page >= 3 ? null : 3 };
  return <main className="preview-shell">
    <header className="preview-header"><div><div className="preview-kicker">DESIGN PREVIEW · FIXTURE DATA</div><h1>MyHealthfinder discovery cards</h1><p>Interactive concept using the current React branding kit. No live tool calls are made.</p></div></header>
    <nav className="preview-controls" aria-label="Preview controls">
      <div><span className="preview-label">Card</span><div className="preview-tabs"><button aria-pressed={view === 'categories'} onClick={() => switchView('categories')}>Categories</button><button aria-pressed={view === 'search'} onClick={() => switchView('search')}>Topic search</button></div></div>
      <div><label className="preview-label" htmlFor="preview-language">Language</label><select id="preview-language" value={language} onChange={event => changeLanguage(event.target.value)}><option value="en">English</option><option value="es">Español</option></select></div>
      <div><label className="preview-label" htmlFor="preview-state">Preview state</label><select id="preview-state" value={state} onChange={event => { setState(event.target.value); setPage(0); setDetail(null); }}><option value="success">Results</option><option value="empty">Empty</option><option value="loading">Loading</option><option value="error">Error</option></select></div>
    </nav>
    <div className="preview-layout"><section className="preview-canvas" lang={language} aria-label="Card preview">
      {state === 'loading' ? <Card label={es ? 'Cargando' : 'Loading'}><h2>{es ? 'Cargando información' : 'Loading information'}</h2><p role="status">{es ? 'Un momento…' : 'One moment…'}</p></Card> : state === 'error' ? <Card label={es ? 'No se pudo cargar' : 'Unable to load'}><h2>{es ? 'No se pudo cargar la información' : 'We couldn’t load this information'}</h2><p role="alert">{es ? 'Inténtelo de nuevo.' : 'Please try again.'}</p><Button onClick={() => setState('success')}>{es ? 'Intentar de nuevo' : 'Try again'}</Button></Card> :
        detail ? <Card label={detail.title}><div className="mhf-eyebrow">{es ? 'Vista simulada' : 'Fixture preview'}</div><h2>{detail.title}</h2><p>{es ? 'La selección abriría el tema oficial en el idioma elegido.' : 'Selecting this result would open the official topic in the selected language.'}</p><Button variant="secondary" onClick={() => setDetail(null)}>{es ? 'Volver a resultados' : 'Back to results'}</Button></Card> :
        view === 'categories' ? <CategoryCard data={categoryData} onMore={() => setPage(categoryData.nextOffset)} onExplore={value => { setTerm(value); setSelectedTerm(value); switchView('search'); }} /> :
        <SearchCard data={searchData} selectedTerm={selectedTerm} onTermChange={setSelectedTerm} onSearch={value => { setTerm(value); setPage(0); }} onSelect={setDetail} onMore={() => setPage(searchData.nextOffset)} />}
    </section><aside className="preview-aside"><span className="preview-label">Design intent</span><h2>{view === 'categories' ? 'Browse with clarity' : 'Choose, then explore'}</h2><p>{view === 'categories' ? 'Publisher categories are shown as a list. The separate topic-group action does not imply a category match.' : 'A controlled group returns topic choices. Selecting a title opens its detail in the same language.'}</p><p className="preview-small">Sample titles are placeholders. This preview has no MCP bridge, real health content, or publisher data.</p></aside></div>
    <footer className="preview-footer">Designed for an embedded card · Keyboard accessible controls · Bilingual states</footer>
  </main>;
}

createRoot(document.getElementById('root')).render(<Preview />);
