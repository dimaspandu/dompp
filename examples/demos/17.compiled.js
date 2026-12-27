

function createViewModel() {
  const localListeners = new Set();
  let localCount = 0;
  let phase = "ready";

  return {
    get localCount() {
      return localCount;
    },

    get phase() {
      return phase;
    },

    incrementLocal() {
      localCount++;
      localListeners.forEach((listener) => listener());
    },

    setPhase(nextPhase) {
      phase = nextPhase;
    },

    addLocalListener(listener) {
      localListeners.add(listener);
      return () => localListeners.delete(listener);
    },
  };
}

const app = document.getElementById("stateful-bubble-app");
const viewModel = createViewModel();

const statefulBubble = document.createComponent(() => (
  document.createDocumentFragment(document.createElement("strong", null, "Local stateful bubble"), document.createElement("p", null, "Local count:", viewModel.localCount), document.createElement("button", { "class": "bubble-local-button", "type": "button", "onClick": () => viewModel.incrementLocal() }, "Update local bubble"))
));

viewModel.addLocalListener(() => statefulBubble.rerender());

let wrapperRenderCount = 1;
const wrapper = document.createComponent((rerender) => {
  const parentRender = wrapperRenderCount++;
  const showPhase = (phase) => {
    viewModel.setPhase(phase);
    rerender();
  };

  const controls = (
    document.createElement("nav", { "class": "bubble-parent-controls", "aria-label": "Parent states" }, document.createElement("button", { "type": "button", "onClick": () => showPhase("ready") }, "Ready"), document.createElement("button", { "type": "button", "onClick": () => showPhase("loading") }, "Loading"), document.createElement("button", { "type": "button", "onClick": () => showPhase("error") }, "Error"))
  );

  if (viewModel.phase === "loading") {
    return (
      document.createDocumentFragment(document.createElement("h3", null, "Parent branch: loading"), document.createElement("p", null, "The wrapper rendered a loading fragment. The stateful bubble is not in this branch."), controls, document.createElement("small", null, "Parent render:", parentRender))
    );
  }

  if (viewModel.phase === "error") {
    return (
      document.createDocumentFragment(document.createElement("h3", null, "Parent branch: error"), document.createElement("p", null, "The wrapper rendered an error fragment. Choose Ready to bring the bubble back."), controls, document.createElement("small", null, "Parent render:", parentRender))
    );
  }

  return (
    document.createDocumentFragment(document.createElement("h3", null, "Parent branch: ready"), document.createElement("p", null, "Update the bubble to rerender only that child. Use the parent controls to replace this whole fragment."), document.createElement("section", { "class": "bubble-local" }, statefulBubble), document.createElement("summary", { "class": "bubble-summary" }, "Sibling content from the parent fragment."), controls, document.createElement("small", null, "Parent render:", parentRender))
  );
});

app.setChildren(wrapper);
