# Contributing to DOMPP

Thanks for contributing to DOMPP.

DOMPP is a lightweight enhancement layer around the browser DOM. Contributions should keep the APIs explicit, the runtime small, and behavior close to native DOM operations.

## Project principles

Prefer direct and predictable behavior. DOMPP provides chainable setters, component boundaries, and DOM-aware reconciliation while continuing to use real DOM nodes.

Avoid adding hidden scheduling, implicit dependency tracking, or abstractions that make ordinary DOM behavior difficult to follow. Keep optional behavior opt-in and preserve the existing public APIs unless a change is intentional and documented.

## Source structure

The current source is organized by responsibility:

- src/builders contains element and component builders, child normalization, and reconciliation.
- src/enhancements installs the document, element, and fragment APIs.
- src/install assembles builders and installs the enhancements.
- src/index.js exposes createDOMPP and installs the browser global when a window is available.

Unit tests live in tests. Real-browser specs and their existing harness live in tests/browser. Guided examples live in examples/demos, with the page wiring in examples/index.html.

## Code style

- Indent JavaScript, JSX, and JSON with two spaces.
- Break long expressions and calls across lines when that makes their structure easier to scan.
- Keep comments in English. Add a comment only when it explains non-obvious behavior, a constraint, or a reason that is not clear from the code.
- Prefer updating the smallest relevant area over reformatting unrelated files.
- Keep generated compiled demo files synchronized with their JSX source by running npm run build.

## DOM and component behavior

Use native DOM elements as the main programming model. Use setters such as setChildren, setText, setStyles, setAttributes, and setEvents for supported mutations.

Use createComponent when a subtree needs an explicit rerender boundary. Keep application state in ordinary JavaScript or a ViewModel, then connect updates through explicit listeners. Preserve the distinction between createElement adoption, which reconciles described children, and hydrateElement, which keeps undescribed server children.

When changing prototype enhancements, check installation idempotency and behavior across documents. Do not replace existing native methods or add unrelated global mutations.

## Examples

Each example should make its behavior easy to observe and explain one main idea. Preserve existing demo IDs and mounting behavior when adding examples. Keep JSX source and compiled output aligned.

The examples are numbered in examples/demos. The first section contains 01.0 and 01.1; subsequent examples continue through 17. Run npm run build to regenerate compiled output for static hosting.

## Testing

Run the unit suite with npm test. It uses Node's built-in test runner and only discovers test files under tests.

Run the real-browser suite separately with npm run test:browser. It uses the existing tests/browser harness and requires a Chromium-based browser. Set BROWSER to the browser executable path when automatic discovery does not find one.

When changing behavior, keep existing unit and browser specs passing. Add focused regression coverage for new behavior or a reproduced bug. Run npm run build when changing JSX demos.

## Pull requests

For substantial changes, explain the motivation, behavior, compatibility impact, and how you verified the result. Keep the change focused and describe any known limitations.

DOMPP values clarity, explicit behavior, native platform APIs, and predictable updates. Please help preserve that direction.
