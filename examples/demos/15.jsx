/** @jsx document.createElement */
/** @jsxFrag document.createDocumentFragment */

/**
 * Example 15: Lazy element initialization — mixed patterns.
 *
 * document.createElement("tag") now returns an ElementBuilder with node === null.
 * No live DOM node is created until .toNode() (or mount) is called.
 *
 * This demo mixes three patterns inside a component rerender:
 *   1. document.createElement("tag", {props}, ...children) — JSX-style
 *   2. document.createElement("tag").setAttributes({...}).setChildren([...]) — setter chaining
 *   3. document.createElement("tag") — plain, no args
 *
 * Proof: on every rerender, createComponent reuses the same root DOM node
 * (comp.node stays identical) — it does NOT create a new DOM node each time.
 */

function createLazyCounter() {
  let count = 0;
  let renderCount = 0;

  return document.createComponent((rerender) => {
    renderCount++;

    // Pattern 1: JSX-style — node === null until materialized.
    const card = document.createElement("div", { class: "lazy-card" },
      // Pattern 2: setter chaining — node === null until materialized.
      document.createElement("h3")
        .setAttributes({ class: "lazy-title" })
        .setChildren("Lazy element creation"),
      // Pattern 1: JSX-style with children.
      document.createElement("p", { class: "lazy-desc" },
        "createElement(\"div\") returns node === null until .toNode() is called."
      ),
      document.createElement("div", { class: "lazy-count" },
        document.createElement("span", { class: "lazy-value" }, String(count)),
        document.createElement("button", {
          class: "lazy-button",
          onClick: () => {
            count++;
            rerender();
          }
        }, `Count: ${count}`),
        // Pattern 3: plain createElement with no args.
        document.createElement("div", { class: "lazy-node-info" },
          `renders: ${renderCount}`
        )
      )
    );

    return card;
  });
}

const counter = createLazyCounter();

document.getElementById("lazy-app").setChildren(counter);

// Capture root node identity after first mount.
const firstNode = counter.node;
console.assert(firstNode !== null, "mounted component should have a live node");

// Trigger rerenders to prove node identity stays the same.
const btn = counter.node.querySelector(".lazy-button");
if (btn) {
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

console.assert(counter.node === firstNode,
  "root node should stay the same across rerenders (no new node created)");

// Console assertions for quick verification (open DevTools console).
const el = document.createElement("div");
console.assert(el.node === null, "createElement(\"div\") should return node === null (lazy)");

const elWithProps = document.createElement("div", { class: "x" });
console.assert(elWithProps.node === null,
  "createElement(\"div\", {class:\"x\"}) should be lazy");

const elSetter = document.createElement("div")
  .setAttributes({ class: "setter" })
  .setChildren("setter chain");
console.assert(elSetter.node === null,
  "setter chain should be lazy until .toNode()");

// .toNode() materializes the DOM node.
const materialized = elWithProps.toNode();
console.assert(materialized.nodeType === 1,
  "toNode() should produce a real element node");
console.assert(materialized.getAttribute("class") === "x",
  "props should be applied on materialization");

console.log("[Example 15] Lazy element init verified in console.");
