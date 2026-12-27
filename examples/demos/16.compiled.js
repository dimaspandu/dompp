

function createViewModel() {
  const listeners = new Set();
  let count = 0;

  return {
    get count() {
      return count;
    },

    update() {
      count++;

      if (count === 10) {
        app.setChildren(view);
        parentRenderCount++;
        parentRenderNode.setText(`Parent setChildren(view) calls: ${parentRenderCount}`);
        stateNode.setText(`State is ${count}; local component still displays ${renderedCount}.`);
        return;
      }

      listeners.forEach((listener) => listener());
    },

    addListener(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const app = document.getElementById("parent-local-app");
let parentRenderCount = 1;
let renderedCount = 0;
let stateNode;
let parentRenderNode;

const viewModel = createViewModel();

function createView(model) {
  const localStateful = document.createComponent(() => {
    renderedCount = model.count;

    return model.count % 2 === 0 ? (
      document.createElement("div", { "class": "parent-local-branch" }, document.createElement("strong", null, "Even branch"), document.createElement("span", null, "Local component rendered count:", model.count))
    ) : (
      document.createElement("summary", { "class": "parent-local-branch" }, document.createElement("strong", null, "Odd branch"), document.createElement("span", null, "Local component rendered count:", model.count))
    );
  });

  model.addListener(() => {
    localStateful.rerender();
    stateNode.setText(`State is ${model.count}; local component displays ${renderedCount}.`);
  });

  stateNode = (
    document.createElement("p", { "class": "parent-local-status" }, "State is", model.count, "; local component displays", renderedCount, ".")
  );
  parentRenderNode = (
    document.createElement("p", { "class": "parent-local-status" }, "Parent setChildren(view) calls:", parentRenderCount)
  );

  return [
    document.createElement("h3", null, "Local update vs parent setChildren"),
    document.createElement("p", { "class": "parent-local-copy" }, "Click UPDATE. Most clicks notify only the local component. At count 10, the parent calls", document.createElement("code", null, "app.setChildren(view)"), "with the same saved view."),
    document.createElement("hr", null),
    localStateful,
    document.createElement("hr", null),
    document.createElement("button", { "class": "parent-local-button", "type": "button", "onClick": () => model.update() }, "UPDATE"),
    stateNode,
    parentRenderNode,
  ];
}

const view = createView(viewModel);
app.setChildren(view);
