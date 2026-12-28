import test from "node:test";
import assert from "node:assert/strict";

import { extractResults } from "../scripts/browser-test-results.js";

test("browser result extraction skips marker text inside scripts", () => {
  const dom = [
    "<script>// <pre id=\"test-results\"> is mentioned here</script>",
    '<pre id="test-results">{"total":2,"passed":2,"failed":0,"results":[]}</pre>',
  ].join("\n");

  assert.deepEqual(extractResults(dom), {
    total: 2,
    passed: 2,
    failed: 0,
    results: [],
  });
});

test("browser result extraction falls back to the document title", () => {
  assert.deepEqual(extractResults("<title>FAIL 3/4</title>"), {
    total: 4,
    passed: 3,
    failed: 1,
    results: [],
  });
});
