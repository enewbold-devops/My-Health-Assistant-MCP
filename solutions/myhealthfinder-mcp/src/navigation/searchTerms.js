import registry from '../../data/myhealthfinder-topic-skill-registry.json' with { type: 'json' };

// Application-authored routing groups, not publisher categories or clinical advice.
export const SEARCH_TERMS = Object.freeze({
  'preventive-care': 'SK-002',
  'disease-prevention': 'SK-003',
  'maternal-health': 'SK-004',
  'family-health': 'SK-005',
  'healthy-living': 'SK-006',
  'mental-health': 'SK-007',
  'healthy-aging': 'SK-008',
  'appointment-preparation': 'SK-009',
  'health-literacy': 'SK-010'
});

/** Return routing IDs for one controlled public term and locale; publisher data remains authoritative. */
export function topicIdsForTerm(term, language) {
  const skillId = SEARCH_TERMS[term];
  return new Set(registry.topics.filter(topic => topic.primarySkillId === skillId ||
    topic.secondarySkillIds.includes(skillId)).map(topic => topic.locales[language].topicId).filter(Boolean));
}
