import { App, PostMessageTransport, applyDocumentTheme } from '@modelcontextprotocol/ext-apps';
import { useEffect, useRef, useState } from 'react';
import { categoryOutput, listOutput, searchOutput, topicOutput } from '../../src/contracts/topicSchemas.js';

const schemas = {
  list_health_topics: listOutput,
  get_health_topic: topicOutput,
  list_health_categories: categoryOutput,
  search_health_topics: searchOutput
};

/** Bind a result to its tool and validate it before passing data to a card. */
function parseView(result, tool) {
  const data = result?.structuredContent;
  if (!data || result.isError) return null;
  // Some hosts omit toolInfo. Each result has a distinct, validated shape.
  const name = tool ?? (Array.isArray(data.categories) ? 'list_health_categories'
    : typeof data.term === 'string' ? 'search_health_topics'
      : Array.isArray(data.topics) ? 'list_health_topics' : 'get_health_topic');
  const parsed = Object.hasOwn(schemas, name) && schemas[name].safeParse(data);
  return parsed?.success ? { tool: name, result: { ...result, structuredContent: parsed.data } } : null;
}

function savedNavigation() {
  const stored = window.openai?.widgetState?.privateContent;
  if (stored?.version === 1) return { current: parseView(stored.result), previous: null };
  if (stored?.version !== 2) return { current: null, previous: null };
  const current = parseView(stored.current?.result, stored.current?.tool);
  const previous = parseView(stored.previous?.result, stored.previous?.tool);
  return { current, previous: previous?.tool === 'get_health_topic' ? null : previous };
}

/** Save the current public result and one return destination in the same ChatGPT widget. */
function persistNavigation(navigation) {
  const { tool, result } = navigation.current;
  const { language, term, topicId, status } = result.structuredContent;
  const context = topicId ? `Viewing MyHealthfinder topic ${topicId} in ${language}; status: ${status}.`
    : term ? `Viewing ${term} topic results in ${language}.`
      : `Viewing a ${language} MyHealthfinder ${tool === 'list_health_categories' ? 'category' : 'topic catalog'} page.`;
  try {
    window.openai?.setWidgetState?.({
      modelContent: context,
      privateContent: { version: 2, ...navigation }
    });
  } catch { /* The widget still works in hosts without this ChatGPT extension. */ }
}

/** Orchestrate the SDK lifecycle and one read-only navigation request at a time. */
export function useTopicApp() {
  const [navigation, setNavigation] = useState(savedNavigation);
  const navigationRef = useRef(navigation);
  const appRef = useRef(null);
  const request = useRef(null);
  const lastCall = useRef(null);
  const focusNext = useRef(false);
  const [ready, setReady] = useState(false);
  const [canCall, setCanCall] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [hostLocale, setHostLocale] = useState('');
  const [inputLanguage, setInputLanguage] = useState('');

  function show(navigation, focus) {
    focusNext.current = focus;
    navigationRef.current = navigation;
    setNavigation(navigation);
    setError(false);
    setLinkError(false);
    persistNavigation(navigation);
  }

  useEffect(() => {
    if (window.parent === window) {
      setError(true);
      return;
    }

    const app = new App({ name: 'MyHealthfinder', version: '1.0.0' }, {}, { strict: true, autoResize: true });
    appRef.current = app;
    let replayExpected = Boolean(navigationRef.current.current);
    const syncContext = () => {
      const context = app.getHostContext();
      if (context?.theme) applyDocumentTheme(context.theme);
      for (const edge of ['top', 'right', 'bottom', 'left']) {
        const inset = context?.safeAreaInsets?.[edge];
        document.documentElement.style.setProperty(`--mhf-inset-${edge}`, `${Number.isFinite(inset) ? Math.max(0, inset) : 0}px`);
      }
      setHostLocale(context?.locale ?? '');
    };

    app.addEventListener('hostcontextchanged', syncContext);
    app.addEventListener('toolinput', ({ arguments: args }) => {
      setInputLanguage(args?.language === 'es' || args?.language === 'en' ? args.language : '');
    });
    app.addEventListener('toolresult', result => {
      if (replayExpected) {
        replayExpected = false;
        return;
      }
      const current = parseView(result, app.getHostContext()?.toolInfo?.tool?.name);
      if (current) show({ current, previous: null }, false);
      else setError(true);
    });
    app.addEventListener('toolcancelled', () => {
      request.current?.abort();
      request.current = null;
      setPending(false);
      setError(true);
    });
    app.onclose = () => {
      if (appRef.current !== app) return;
      setReady(false);
      setCanCall(false);
      setError(true);
    };

    void app.connect(new PostMessageTransport(window.parent, window.parent), { timeout: 15_000 }).then(() => {
      if (appRef.current !== app) return;
      syncContext();
      setReady(true);
      setCanCall(Boolean(app.getHostCapabilities()?.serverTools));
    }).catch(() => {
      if (appRef.current === app) setError(true);
    });

    return () => {
      appRef.current = null;
      request.current?.abort();
      request.current = null;
      void app.close();
    };
  }, []);

  async function call(name, args) {
    const app = appRef.current;
    if (!canCall || !app || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    lastCall.current = { name, args };
    setPending(true);
    setError(false);
    setLinkError(false);
    try {
      const result = await app.callServerTool({ name, arguments: args }, { timeout: 15_000, signal: controller.signal });
      if (request.current !== controller) return;
      const current = parseView(result, name);
      if (!current) {
        setError(true);
        return;
      }
      const before = navigationRef.current;
      const previous = name === 'get_health_topic'
        ? (before.current?.tool === 'get_health_topic' ? before.previous : before.current)
        : null;
      show({ current, previous }, true);
    } catch {
      if (request.current === controller) setError(true);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  function back() {
    const { previous } = navigationRef.current;
    if (!previous || request.current) return;
    lastCall.current = null;
    show({ current: previous, previous: null }, true);
  }

  function openLink(event, url) {
    const app = appRef.current;
    if (!url || !ready || !app?.getHostCapabilities()?.openLinks) return;
    event.preventDefault();
    setLinkError(false);
    void app.openLink({ url }, { timeout: 15_000 }).then(response => {
      if (response.isError && appRef.current === app) setLinkError(true);
    }).catch(() => {
      if (appRef.current === app) setLinkError(true);
    });
  }

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    const heading = document.querySelector('.mhf-card h2');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [navigation]);

  const language = navigation.current?.result.structuredContent.language
    ?? (inputLanguage || (hostLocale.toLowerCase().split('-')[0] === 'es' ? 'es' : 'en'));
  const retry = canCall && lastCall.current ? () => call(lastCall.current.name, lastCall.current.args) : undefined;
  return { ...navigation, language, ready, canCall, pending, error, linkError, call, back, retry, openLink };
}
