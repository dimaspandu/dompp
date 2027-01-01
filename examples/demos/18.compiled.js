

function createViewModel() {
  const parentListeners = new Set();
  const subListeners = new Set();
  let phase = "loading";
  let globalCount = 0;
  let localCount = 0;
  let cVariant = "full";

  function notifyParent() {
    parentListeners.forEach((listener) => listener());
  }

  function notifySub() {
    subListeners.forEach((listener) => listener());
  }

  function notifyAll() {
    notifyParent();
    notifySub();
  }

  const delay = () => new Promise((resolve) => setTimeout(resolve, 2000));

  async function load() {
    await delay();
    phase = "ready";
    notifyParent();
  }

  const vm = {
    get phase() {
      return phase;
    },

    get globalCount() {
      return globalCount;
    },

    get localCount() {
      return localCount;
    },

    get variant() {
      return cVariant;
    },

    setPhase(nextPhase) {
      phase = nextPhase;
      notifyParent();
    },

    incrementGlobal() {
      globalCount++;
      notifyAll();
    },

    incrementLocal() {
      localCount++;
      notifySub();
    },

    setVariant(nextVariant) {
      cVariant = nextVariant;
      notifySub();
    },

    addListener(listener) {
      parentListeners.add(listener);
      return () => parentListeners.delete(listener);
    },

    addSubListener(listener) {
      subListeners.add(listener);
      return () => subListeners.delete(listener);
    },
  };

  load();
  return vm;
}

const app = document.getElementById("local-subscriber-app");
const viewModel = createViewModel();

let parentRenderCount = 0;
let localRenderCount = 0;
const componentCache = new WeakMap();

function createC(viewModel) {
  let component = componentCache.get(viewModel);
  if (component) return component;

  component = document.createComponent(() => {
    localRenderCount++;

    const actions = (
      document.createElement("div", { "class": "local-sub-actions" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setVariant("full") }, "Full"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setVariant("compact") }, "Compact"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setVariant("minimal") }, "Minimal"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementLocal() }, "Local +1 (notify sub only)"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementGlobal() }, "Global +1 (notify all)"))
    );

    if (viewModel.variant === "compact") {
      return (
        document.createElement("section", { "class": "local-sub-card" }, document.createElement("h4", null, "C · compact"), document.createElement("p", null, "Local count:", viewModel.localCount), document.createElement("p", null, "Parent renders:", parentRenderCount, "· Local renders:", localRenderCount), actions)
      );
    }

    if (viewModel.variant === "minimal") {
      return (
        document.createElement("section", { "class": "local-sub-card" }, document.createElement("h4", null, "C · minimal"), document.createElement("p", null, "Local:", viewModel.localCount, "· Parent renders:", parentRenderCount, "· Local renders:", localRenderCount), actions)
      );
    }

    return (
      document.createElement("section", { "class": "local-sub-card" }, document.createElement("h4", null, "Local stateful child C"), document.createElement("p", null, "Local count:", viewModel.localCount), document.createElement("p", null, "Parent renders:", parentRenderCount, "· Local renders:", localRenderCount), actions)
    );
  });

  viewModel.addSubListener(() => component.rerender());
  componentCache.set(viewModel, component);
  return component;
}

function createWrapper(viewModel) {
  const component = document.createComponent(() => {
    parentRenderCount++;

    const phaseControls = (
      document.createElement("nav", { "class": "local-sub-controls", "aria-label": "Phases" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("ready") }, "Ready"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("loading") }, "Loading"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("error") }, "Error"))
    );

    if (viewModel.phase === "loading") {
      return (
        document.createDocumentFragment(document.createElement("h3", null, "Parent branch: loading"), document.createElement("p", null, "The wrapper rerendered through the parent listener. C is not in this branch."), phaseControls, document.createElement("small", null, "Parent renders:", parentRenderCount))
      );
    }

    if (viewModel.phase === "error") {
      return (
        document.createDocumentFragment(document.createElement("h3", null, "Parent branch: error"), document.createElement("p", null, "The wrapper rerendered through the parent listener. C is not in this branch."), phaseControls, document.createElement("small", null, "Parent renders:", parentRenderCount))
      );
    }

    return (
      document.createDocumentFragment(document.createElement("h3", null, "Parent branch: ready"), document.createElement("p", null, "Click the C button to notify only its sub-listener. Use the global buttons to notify the whole tree."), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase), createC(viewModel), document.createElement("p", null, "d — sibling content from the parent fragment"), document.createElement("nav", { "class": "local-sub-controls", "aria-label": "Global actions" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementGlobal() }, "Parent Global +1 (notify all)"), phaseControls), document.createElement("small", null, "Parent renders:", parentRenderCount))
    );
  });

  viewModel.addListener(() => component.rerender());
  return component;
}

const wrapper = createWrapper(viewModel);

app.setChildren(wrapper);
