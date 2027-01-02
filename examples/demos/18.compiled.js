

// ViewModel holds phase/global/local state plus two listener groups:
// parentListeners (whole tree) and subListeners (keyed: "c", "d", ...).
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

  // key optional: notifySub("c") only rerenders C; notifySub() rerenders all subs.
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

let isLoading = false;

  // After 2s switch to "ready" and notify the parent branch.
  async function load() {
    if (isLoading) return;
    isLoading = true;
    phase = "loading";
    notifyParent();
    await delay();
    phase = "ready";
    isLoading = false;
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
    retry() {
      load();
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
    // listener is an object map: { c: fn, d: fn } -> registered under each key.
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
let localRenderCountD = 0;
// Cache keeps component identity stable across parent rerenders (and its sub listener).
const componentCache = new WeakMap();
const componentCacheD = new WeakMap();

// Stateful child C: cached per viewModel so it keeps local state and one sub listener.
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

// Stateful child D: same caching pattern, keyed under "d".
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

// Parent wrapper: phase controls the tree shape.
// Non-ready branches share the same "h3 p p" prefix; ready appends C, D, ...
function createWrapper(viewModel) {
  const component = document.createComponent(() => {
    parentRenderCount++;

    if (viewModel.phase === "loading") {
      return (
        document.createDocumentFragment(document.createElement("h3", null, "Parent branch: loading"), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase))
      );
    }

    if (viewModel.phase === "error") {
      return (
        document.createDocumentFragment(document.createElement("h3", null, "Parent branch: error"), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.retry() }, "Retry")))
      );
    }

    return (
      document.createDocumentFragment(document.createElement("h3", null, "Parent branch: ready"), document.createElement("p", null, "a — global count:", viewModel.globalCount), document.createElement("p", null, "b — phase:", viewModel.phase), createC(viewModel), createD(viewModel), document.createElement("p", null, "d — sibling content from the parent fragment"), document.createElement("nav", { "class": "local-sub-controls", "aria-label": "Global actions" }, document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.incrementGlobal() }, "Parent Global +1 (notify all)"), document.createElement("button", { "class": "local-sub-button", "type": "button", "onClick": () => viewModel.setPhase("error") }, "Fail (show error)")), document.createElement("small", null, "Parent renders:", parentRenderCount))
    );
  });

  viewModel.addListener(() => component.rerender());
  return component;
}

const wrapper = createWrapper(viewModel);

app.setChildren(wrapper);
