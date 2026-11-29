import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, TopicArrowIcon } from './components.jsx';

/** User-facing labels for the server's fixed public navigation groups. */
export const GROUPS = [
  ['preventive-care', 'Preventive care', 'Atención preventiva'],
  ['disease-prevention', 'Disease prevention', 'Prevención de enfermedades'],
  ['maternal-health', 'Maternal health', 'Salud materna'],
  ['family-health', 'Family health', 'Salud familiar'],
  ['healthy-living', 'Healthy living', 'Vida saludable'],
  ['mental-health', 'Mental health', 'Salud mental'],
  ['healthy-aging', 'Healthy aging', 'Envejecimiento saludable'],
  ['appointment-preparation', 'Preparing for an appointment', 'Preparación para una cita'],
  ['health-literacy', 'Understanding health information', 'Comprender información de salud']
];

/** Browse publisher categories without implying a category-to-topic mapping. */
export function CategoryCard({ data, onMore, onExplore, busy = false }) {
  const es = data.language === 'es';
  const [exploring, setExploring] = useState(false);
  const [group, setGroup] = useState('');
  const picker = useRef(null);
  useEffect(() => {
    if (exploring) picker.current?.focus();
  }, [exploring]);
  return <Card label={es ? 'Categorías de salud' : 'Health categories'}>
    <div className="mhf-eyebrow">{es ? 'Información confiable' : 'Trusted health information'}</div>
    <h2>{es ? 'Explore categorías de salud' : 'Explore health categories'}</h2>
    <p className="mhf-intro">{es ? 'Categorías de MyHealthfinder para explorar información de salud.' : 'Browse MyHealthfinder categories for health information.'}</p>
    <p className="mhf-result-count" role="status">{es ? `${data.categories.length} de ${data.total} categorías` : `${data.categories.length} of ${data.total} categories`}</p>
    {data.categories.length ? <ul className="mhf-list mhf-category-list">{data.categories.map(category => <li key={category.categoryId}><div className="mhf-category-row">{category.title}</div></li>)}</ul>
      : <p>{es ? 'No hay categorías en esta página.' : 'No categories are available on this page.'}</p>}
    <p className="mhf-discovery-note">{es ? 'La búsqueda por categoría aún no está disponible. Puede explorar grupos de temas por separado.' : 'Category-based topic search is not available yet. You can explore topic groups separately.'}</p>
    <div className="mhf-actions">{data.nextOffset !== null && onMore && <Button variant="secondary" disabled={busy} onClick={onMore}>{es ? 'Ver más categorías' : 'See more categories'}</Button>}{onExplore && !exploring && <Button disabled={busy} onClick={() => setExploring(true)}>{es ? 'Explorar grupos de temas' : 'Explore topic groups'}</Button>}</div>
    {onExplore && exploring && <div className="mhf-search-form">
      <label htmlFor="category-group">{es ? 'Elija un grupo de temas' : 'Choose a topic group'}</label>
      <div className="mhf-search-controls"><select ref={picker} id="category-group" value={group} disabled={busy} onChange={event => setGroup(event.target.value)}><option value="">{es ? 'Seleccione un grupo' : 'Select a group'}</option>{GROUPS.map(([value, en, spanish]) => <option key={value} value={value}>{es ? spanish : en}</option>)}</select><Button disabled={busy || !group} onClick={() => onExplore(group)}>{es ? 'Mostrar temas' : 'Show topics'}</Button></div>
    </div>}
  </Card>;
}

/** Display app-authored navigation matches using live-topic result fields. */
export function SearchCard({ data, selectedTerm, onTermChange, onSearch, onSelect, onMore, busy = false }) {
  const es = data.language === 'es';
  const label = GROUPS.find(group => group[0] === data.term)?.[es ? 2 : 1] ?? data.term;
  return <Card label={es ? 'Buscar temas de salud' : 'Find health topics'}>
    <div className="mhf-eyebrow">{es ? 'Información confiable' : 'Trusted health information'}</div>
    <h2>{es ? 'Encuentre temas de salud' : 'Find health topics'}</h2>
    <p className="mhf-intro">{es ? 'Elija un grupo para explorar temas de MyHealthfinder.' : 'Choose a group to explore MyHealthfinder topics.'}</p>
    {onSearch && <div className="mhf-search-form">
      <label htmlFor="discovery-group">{es ? 'Grupo de temas' : 'Topic group'}</label>
      <div className="mhf-search-controls"><select id="discovery-group" value={selectedTerm} disabled={busy || !onTermChange} onChange={event => onTermChange?.(event.target.value)}>{GROUPS.map(([value, en, spanish]) => <option key={value} value={value}>{es ? spanish : en}</option>)}</select><Button disabled={busy} onClick={() => onSearch(selectedTerm)}>{es ? 'Mostrar temas' : 'Show topics'}</Button></div>
    </div>}
    <div className="mhf-results-heading"><h3>{label}</h3><span role="status">{es ? `${data.total} ${data.total === 1 ? 'resultado' : 'resultados'}` : `${data.total} ${data.total === 1 ? 'result' : 'results'}`}</span></div>
    {data.topics.length ? <ul className="mhf-list">{data.topics.map(topic => <li key={topic.topicId}>{onSelect ? <button type="button" className="mhf-row" disabled={busy} onClick={() => onSelect(topic)}><span>{topic.title}</span><TopicArrowIcon /></button> : <span className="mhf-row">{topic.title}</span>}</li>)}</ul> : <p>{es ? 'No se encontraron temas en este grupo. Pruebe otro grupo.' : 'No topics were found in this group. Try another group.'}</p>}
    <p className="mhf-discovery-note">{es ? 'Estos grupos son una guía de navegación y pueden estar incompletos.' : 'These groups are navigation guidance and may be incomplete.'}</p>
    {data.nextOffset !== null && onMore && <div className="mhf-actions"><Button variant="secondary" disabled={busy} onClick={onMore}>{es ? 'Ver más temas' : 'See more topics'}</Button></div>}
  </Card>;
}
