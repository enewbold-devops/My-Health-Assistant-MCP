import React, { useState } from 'react';

/** These components accept presentation-ready data. Tool calls belong to the host adapter. */
export function Card({ children, label }) {
  const [logoUnavailable, setLogoUnavailable] = useState(false);
  return <section className="mhf-card" aria-label={label}>
    <div className="mhf-card-header">
      <a href="https://odphp.health.gov/myhealthfinder" target="_blank" rel="noopener noreferrer">{logoUnavailable ? <span className="mhf-logo-fallback">MyHealthfinder</span> : <img className="mhf-logo" src="https://odphp.health.gov/themes/custom/healthfinder/images/MyHF.svg" alt="MyHealthfinder" onError={() => setLogoUnavailable(true)} />}</a>
    </div>
    <div className="mhf-card-content">{children}</div>
  </section>;
}
export function Button({ children, variant = 'primary', ...props }) {
  return <button className={`mhf-button mhf-button--${variant}`} type="button" {...props}>{children}</button>;
}
/** Shared decorative arrow for topic actions. */
export function TopicArrowIcon() {
  return <svg className="mhf-arrow" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
export function TopicListCard({ topics = [], onSelect, onMore, busy = false, loading = false, error, onRetry, language = 'en' }) {
  const es = language === 'es';
  return <Card label={es ? 'Temas de salud' : 'Health topics'}>
    <div className="mhf-eyebrow">{es ? 'Información confiable' : 'Trusted health information'}</div>
    <h2>{es ? 'Explore temas de salud' : 'Explore health topics'}</h2>
    <p className="mhf-intro">{es ? 'Elija un tema para obtener más información.' : 'Choose a topic to learn more.'}</p>
    {loading ? <p role="status">{es ? 'Cargando temas…' : 'Loading topics…'}</p> : error ? <div role="alert"><p>{error}</p>{onRetry && <Button variant="secondary" onClick={onRetry}>{es ? 'Intentar de nuevo' : 'Try again'}</Button>}</div> : topics.length === 0 ? <p>{es ? 'No hay temas disponibles.' : 'No topics are available.'}</p> : <ul className="mhf-list">{topics.map(topic => <li key={topic.topicId}>{onSelect ? <button type="button" className="mhf-row" disabled={busy} onClick={() => onSelect(topic)}><span>{topic.title}</span><TopicArrowIcon /></button> : <span className="mhf-row">{topic.title} · ID {topic.topicId}</span>}</li>)}</ul>}
    {!loading && !error && onMore && <div className="mhf-actions"><Button variant="secondary" disabled={busy} onClick={onMore}>{es ? 'Ver más temas' : 'See more topics'}</Button></div>}
  </Card>;
}
export function TopicDetailCard({ topic, onBack, onAsk, children, language = 'en' }) {
  const es = language === 'es';
  if (!topic) return null;
  return <Card label={topic.title}>
    <div className="mhf-eyebrow">{es ? 'Tema de salud' : 'Health topic'}</div>
    <h2>{topic.title}</h2>
    <p className="mhf-intro">{es ? 'Lea el artículo completo de MyHealthfinder para conocer los detalles y las fuentes.' : 'Read the full MyHealthfinder article for details and sources.'}</p>
    <p className="mhf-meta">{es ? 'Fuente: MyHealthfinder, Departamento de Salud y Servicios Humanos de EE. UU.' : 'Source: MyHealthfinder, U.S. Department of Health and Human Services'}{topic.lastUpdated ? ` · ${es ? 'Actualizado' : 'Updated'} ${topic.lastUpdated}` : ''}</p>
    {topic.sourceUrl && <a className="mhf-source" href={topic.sourceUrl} target="_blank" rel="noreferrer">{es ? 'Leer el artículo oficial' : 'Read the official article'} <TopicArrowIcon /></a>}
    {onBack && <div className="mhf-actions"><Button variant="secondary" onClick={onBack}>{es ? 'Volver a los resultados' : 'Back to results'}</Button></div>}
    {children}
    {onAsk && <div className="mhf-actions"><Button onClick={() => onAsk(topic)}>{es ? 'Preguntar sobre este tema' : 'Ask about this topic'}</Button></div>}
  </Card>;
}
export function UnavailableCard({ language = 'en', onBack, onEnglish, busy = false }) {
  const es = language === 'es';
  return <Card label={es ? 'Tema no disponible' : 'Topic unavailable'}><h2>{es ? 'Tema no disponible' : 'Topic unavailable'}</h2><p>{es ? 'Este tema no está disponible en español. Puede elegir otro tema o pedir la versión en inglés.' : 'This topic is not available in English. Choose another topic or ask for a different language.'}</p>{(onBack || onEnglish) && <div className="mhf-actions">{onEnglish && <Button disabled={busy} onClick={onEnglish}>Buscar la versión en inglés</Button>}{onBack && <Button variant="secondary" disabled={busy} onClick={onBack}>{es ? 'Volver a los resultados' : 'Back to results'}</Button>}</div>}</Card>;
}
export function StateCard({ type = 'loading', onRetry }) {
  return <Card label="Topic status">{type === 'loading' ? <p role="status">Loading health information…</p> : <div role="alert"><h2>We couldn’t load this topic</h2><p>Please try again in a moment.</p>{onRetry && <div className="mhf-actions"><Button variant="secondary" onClick={onRetry}>Try again</Button></div>}</div>}</Card>;
}
