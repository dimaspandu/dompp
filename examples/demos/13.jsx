/** @jsx document.createElement */
/** @jsxFrag document.createDocumentFragment */

// DOM++ now supports React-style props.children in function components
// alongside the existing rest-args pattern:
//
//   function Card({ children }) {}          // destructured props.children
//   function Card(_props) { _props.children }  // props.children access
//   function Card(_props, ...children) {}   // rest args (unchanged)

function CardDestructured({ children, class: className, title }) {
  return document.createElement(
    "section",
    { class: className || "demo-surface card-surface", title },
    document.createElement("div", { class: "card-body" }, children)
  );
}

function CardAccessor(_props) {
  return document.createElement(
    "section",
    { class: _props.class || "demo-surface card-surface", title: _props.title },
    document.createElement("div", { class: "card-body" }, _props.children)
  );
}

function CardRest(_props, ...children) {
  return document.createElement(
    "section",
    { class: _props.class || "demo-surface card-surface", title: _props.title },
    document.createElement("div", { class: "card-body" }, ...children)
  );
}

document.getElementById("children-app").setChildren(
  <CardDestructured class="card-a" title="Destructured">
    <h3>props.children (destructured)</h3>
    <p>Card renders its children inside a card body.</p>
  </CardDestructured>,
  <CardAccessor class="card-b" title="Accessor">
    <h3>props.children (accessor)</h3>
    <p>Card renders its children inside a card body.</p>
  </CardAccessor>,
  <CardRest class="card-c" title="Rest args">
    <h3>...children (rest args)</h3>
    <p>Card renders its children inside a card body.</p>
  </CardRest>
);
