const RESULTS_MARKER = '<pre id="test-results">';

function decodeHtmlEntities(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function extractResults(dom) {
  const start = dom.lastIndexOf(RESULTS_MARKER);

  if (start !== -1) {
    const contentStart = start + RESULTS_MARKER.length;
    const contentEnd = dom.indexOf("</pre>", contentStart);

    if (contentEnd !== -1) {
      try {
        const json = decodeHtmlEntities(dom.slice(contentStart, contentEnd));
        return JSON.parse(json);
      } catch {
        // Use the title when the serialized result is incomplete.
      }
    }
  }

  const titleMatch = dom.match(/<title>(?:FAIL |PASS )?(\d+)\/(\d+)<\/title>/);
  if (!titleMatch) {
    return null;
  }

  const passed = Number.parseInt(titleMatch[1], 10);
  const total = Number.parseInt(titleMatch[2], 10);

  return {
    total,
    passed,
    failed: total - passed,
    results: [],
  };
}
