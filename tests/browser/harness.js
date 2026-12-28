(function () {
  const results = [];
  const pendingTests = [];
  const createNativeElement = document.createElement.bind(document);

  function record(ok, name, detail) {
    results.push({ ok, name, detail: detail || "" });
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message || "Assertion failed");
  }

  function equal(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(
        (message ? message + ": " : "") +
          "expected " + String(expected) + " but got " + String(actual)
      );
    }
  }

  function notEqual(actual, expected, message) {
    if (actual === expected) {
      throw new Error(
        (message ? message + ": " : "") +
          "expected values to differ, both " + String(actual)
      );
    }
  }

  function deepEqual(actual, expected, message) {
    const actualJson = JSON.stringify(actual);
    const expectedJson = JSON.stringify(expected);
    if (actualJson !== expectedJson) {
      throw new Error(
        (message ? message + ": " : "") +
          "expected " + expectedJson + " but got " + actualJson
      );
    }
  }

  function ok(value, message) {
    assert(!!value, message || "Expected truthy value");
  }

  function throws(fn, message) {
    let didThrow = false;
    try {
      fn();
    } catch (_) {
      didThrow = true;
    }
    if (!didThrow) throw new Error(message || "Expected function to throw");
  }

  function test(name, fn) {
    try {
      const result = fn();
      if (result && typeof result.then === "function") {
        pendingTests.push(
          Promise.resolve(result).then(
            () => record(true, name),
            (err) =>
              record(false, name, err && (err.stack || err.message || String(err)))
          )
        );
        return;
      }

      record(true, name);
    } catch (err) {
      record(false, name, err && (err.stack || err.message || String(err)));
    }
  }

  function publishResults() {
    const summary = {
      total: results.length,
      passed: results.filter((result) => result.ok).length,
      failed: results.filter((result) => !result.ok).length,
      results,
    };
    window.__TEST_RESULTS__ = summary;
    let pre = document.getElementById("test-results");
    if (!pre) {
      pre = createNativeElement("pre");
      pre.id = "test-results";
      document.body.appendChild(pre);
    }
    pre.textContent = JSON.stringify(summary, null, 2);
    document.title =
      (summary.failed ? "FAIL " : "PASS ") + summary.passed + "/" + summary.total;
    return summary;
  }

  function doneSync() {
    return publishResults();
  }

  async function done() {
    await Promise.all(pendingTests);
    return publishResults();
  }

  window.harness = {
    test,
    assert,
    equal,
    notEqual,
    deepEqual,
    ok,
    throws,
    done,
    doneSync,
    record,
  };
})();
