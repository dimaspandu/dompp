

function createViewModel() {
  const parentListeners = new Set();
  const subListeners = new Map();
  let phase = "loading";
  let globalCount = 0;
  let localCount = 0;
  let cVariant = "full";

  function notifyParent() {
    parentListeners.forEach((listener) => listener());
  }

  function notifySub(key) {
    if (key === undefined) {
      subListeners.forEach((set) => set.forEach((listener) => listener()));
    } else {
      const set = subListeners.get(key);
      if (set) set.forEach((listener) => listener());
    }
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

    incrementLocalC() {
      localCount++;
      notifySub("c");
    },

    incrementLocalD() {
      localCount++;
      notifySub("d");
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
      const unsubs = Object.entries(listener).map(([key, fn]) => {
        if (!subListeners.has(key)) subListeners.set(key, new Set());
        subListeners.get(key).add(fn);
        return () => subListeners.get(key)?.delete(fn);
      });
      return () => unsubs.forEach((u) => u());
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
const componentCacheD = new WeakMap();
let localRenderCountD = 0;

function createC(viewModel) {
  let component = componentCache.get(viewModel);
  if (component) return component;

  component = document.createComponent(() => {
    localRenderCount++;

    const actions = (
      document.createElement("div", { "class": "local-sub-actions" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setVariant("full") }, "Full"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setVariant("compact") }, "Compact"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setVariant("minimal") }, "Minimal"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementLocalC() }, "Local +1 (notify sub c)"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementGlobal() }, "Global +1 (notify all)"))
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

  viewModel.addSubListener({ c: () => component.rerender() });
  componentCache.set(viewModel, component);
  return component;
}

function createD(viewModel) {
  let component = componentCacheD.get(viewModel);
  if (component) return component;

  component = document.createComponent(() => {
    localRenderCountD++;

    const actions = (
      document.createElement("div", { "class": "local-sub-actions" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementLocalD() }, "Local +1 (notify sub d)"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementGlobal() }, "Global +1 (notify all)"))
    );

    return (
      document.createElement("section", { "class": "local-sub-card" }, document.createElement("h4", null, "Local stateful child D"), document.createElement("p", null, "Local count:", viewModel.localCount), document.createElement("p", null, "Parent renders:", parentRenderCount, "· Local renders:", localRenderCountD), actions)
    );
  });

  viewModel.addSubListener({ d: () => component.rerender() });
  componentCacheD.set(viewModel, component);
  return component;
}
function createWrapper(viewModel) {
  const component = document.createComponent(() => {

    const phaseControls = (
      document.createElement("nav", { "class": "local-sub-controls", "aria-label": "Phases" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("ready") }, "Ready"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("loading") }, "Loading"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("error") }, "Error"))
    );

    if (viewModel.phase === "loading") {
      return (
        document.createDocumentFragment(document.createElement("h3", null, "Parent branch: loading"), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase))
      );
    }

    if (viewModel.phase === "error") {
      return (
        document.createDocumentFragment(document.createElement("h3", null, "Parent branch: error"), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase))
      );
    }

    return (
      document.createDocumentFragment(document.createElement("h3", null, "Parent branch: ready"), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase), createC(viewModel), createD(viewModel), document.createElement("p", null, "d — sibling content from the parent fragment"), document.createElement("nav", { "class": "local-sub-controls", "aria-label": "Global actions" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementGlobal() }, "Parent Global +1 (notify all)"), phaseControls), document.createElement("small", null, "Parent renders:", parentRenderCount))
    );
  });

  viewModel.addListener(() => component.rerender());
  return component;
}

const wrapper = createWrapper(viewModel);

app.setChildren(wrapper);
