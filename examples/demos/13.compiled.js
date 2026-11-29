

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
  document.createElement(CardDestructured, { "class": "card-a", "title": "Destructured" }, document.createElement("h3", null, "props.children (destructured)"), document.createElement("p", null, "Card renders its children inside a card body.")),
  document.createElement(CardAccessor, { "class": "card-b", "title": "Accessor" }, document.createElement("h3", null, "props.children (accessor)"), document.createElement("p", null, "Card renders its children inside a card body.")),
  document.createElement(CardRest, { "class": "card-c", "title": "Rest args" }, document.createElement("h3", null, "...children (rest args)"), document.createElement("p", null, "Card renders its children inside a card body."))
);
