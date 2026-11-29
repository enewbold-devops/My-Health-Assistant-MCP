import { parseFragment } from "parse5";

const origin = "https://odphp.health.gov";
const source = origin + "/myhealthfinder";
const attribution = "[![MyHealthfinder](" + origin + "/themes/custom/healthfinder/images/MyHF.svg)](" + source + ")";
const resourceUri = "ui://myhealthfinder/topics-v3.html";
const mimeType = "text/html;profile=mcp-app";

export const topicToolMeta = { ui: { resourceUri } };

/** Register the self-contained viewer and limit its external asset access to the publisher. */
export function registerTopicView(server, html) {
  const metadata = {
    ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [origin] } },
    "openai/widgetDescription": "Branded cards for bilingual MyHealthfinder category browsing, topic lists, topic group search, and dated articles."
  };
  server.registerResource("health-topic-view", resourceUri, { mimeType, _meta: metadata }, () => ({
    contents: [{ uri: resourceUri, mimeType, text: html, _meta: metadata }]
  }));
}

const discarded = new Set(["script", "style", "iframe", "object", "embed", "template", "noscript", "form"]);
const kept = new Set(["p", "ul", "ol", "li", "strong", "em", "b", "i", "br", "h2", "h3", "h4",
  "h5", "h6", "blockquote", "sup", "sub", "table", "thead", "tbody", "tr", "td", "th", "caption"]);

/** Emit an inert tree of text and semantic elements. Publisher markup never enters an HTML sink. */
function articleNodes(children, sourceUrl, depth = 0) {
  if (depth > 60) throw new Error("Unsupported article nesting");
  const result = [];
  for (const node of children) {
    if (node.nodeName === "#text") {
      result.push(node.value);
      continue;
    }
    if (node.namespaceURI !== "http://www.w3.org/1999/xhtml" || discarded.has(node.tagName)) continue;
    if (node.tagName === "img") {
      const alt = node.attrs.find(attribute => attribute.name === "alt")?.value;
      if (alt) result.push(alt);
      continue;
    }
    const content = articleNodes(node.childNodes || [], sourceUrl, depth + 1);
    if (node.tagName === "a") {
      const href = node.attrs.find(attribute => attribute.name === "href")?.value;
      const target = href ? URL.parse(href, sourceUrl) : null;
      if (target?.protocol === "https:" && target.origin === origin && !target.username && !target.password) {
        result.push({ tag: "a", href: target.href, children: content });
        continue;
      }
    }
    if (kept.has(node.tagName)) result.push({ tag: node.tagName, children: content });
    else for (const child of content) result.push(child);
  }
  return result;
}

/** Render bounded catalog rows as literal Markdown lines for text-only MCP clients. */
export function presentList(data) {
  const spanish = data.language === "es";
  const caption = spanish
    ? `Se muestran ${data.topics.length} de ${data.total} temas en español.`
    : `Showing ${data.topics.length} of ${data.total} English topics.`;
  // Indented code lines keep publisher punctuation and brackets literal.
  const rows = data.topics.map(({ topicId, title }) => "    " + topicId + " — " + title.replace(/[\r\n\u2028\u2029]/g, " "));
  const parts = [caption, rows.join("\n")];
  if (data.nextOffset !== null) {
    parts.push(spanish
      ? `Para la siguiente página, usa list_health_topics con language=es y offset=${data.nextOffset}.`
      : `For the next page, use list_health_topics with language=en and offset=${data.nextOffset}.`);
  }
  parts.push(attribution);
  return { structuredContent: data, content: [{ type: "text", text: parts.filter(Boolean).join("\n\n") }] };
}

/** Keep article body in component-only metadata. Expose the title, official link and date in the transcript. */
export function presentTopic(data) {
  const { sections, ...metadata } = data;
  const spanish = data.language === "es";
  if (data.status === "not_found") {
    const text = spanish ? "No se encontró el tema en español. Puedes solicitar la versión en inglés."
      : "No English result was found for this topic.";
    return { structuredContent: metadata, content: [{ type: "text", text }] };
  }
  const date = data.lastUpdated.slice(0, 10);
  const title = data.title.replace(/[\r\n\u2028\u2029]/g, " ").replace(/[\\`*_{}\[\]()#+.!|<>~-]/g, "\\$&");
  const text = spanish
    ? `[Artículo original](<${data.sourceUrl}>) · Actualizado el ${date}.`
    : `[Original article](<${data.sourceUrl}>) · Updated ${date}.`;
  const article = sections.map(section => ({
    title: section.title,
    nodes: articleNodes(parseFragment(section.content).childNodes, data.sourceUrl)
  }));
  return {
    structuredContent: metadata,
    content: [{ type: "text", text: [title, text, attribution].join("\n\n") }],
    _meta: { article }
  };
}

/** Present a controlled-group search independently of the optional topic widget. */
export function presentSearch(data) {
  const spanish = data.language === "es";
  const heading = spanish ? `Se encontraron ${data.total} temas en este grupo de navegación.` : `Found ${data.total} topics in this navigation group.`;
  const rows = data.topics.map(({ topicId, title }) => "    " + topicId + " — " + title.replace(/[\r\n\u2028\u2029]/g, " "));
  const note = spanish ? "La clasificación es una guía local y puede estar incompleta. Seleccione un ID para abrir el tema oficial." : "The classification is local navigation guidance and may be incomplete. Select an ID to open the official topic.";
  const more = data.nextOffset === null ? "" : (spanish ? `Para más resultados, repita la búsqueda con offset=${data.nextOffset}.` : `For more results, repeat the search with offset=${data.nextOffset}.`);
  return { structuredContent: data, content: [{ type: "text", text: [heading, rows.join("\n"), note, more, attribution].filter(Boolean).join("\n\n") }] };
}

/** Present publisher categories as a browse-only catalog. */
export function presentCategories(data) {
  const spanish = data.language === "es";
  const heading = spanish ? `Se muestran ${data.categories.length} de ${data.total} categorías.` : `Showing ${data.categories.length} of ${data.total} categories.`;
  const rows = data.categories.map(({ categoryId, title }) => "    " + categoryId + " — " + title.replace(/[\r\n\u2028\u2029]/g, " "));
  const note = spanish ? "La búsqueda por categoría aún no está disponible." : "Searching by publisher category is not yet available.";
  const more = data.nextOffset === null ? "" : (spanish ? `Para la siguiente página, use offset=${data.nextOffset}.` : `For the next page, use offset=${data.nextOffset}.`);
  return { structuredContent: data, content: [{ type: "text", text: [heading, rows.join("\n"), note, more, attribution].filter(Boolean).join("\n\n") }] };
}
