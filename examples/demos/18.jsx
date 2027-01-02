/** @jsx document.createElement */
/** @jsxFrag document.createDocumentFragment */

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
      <div class="local-sub-actions">
        <button class="local-sub-button" type="button" onClick={() => viewModel.setVariant("full")}>
          Full
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.setVariant("compact")}>
          Compact
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.setVariant("minimal")}>
          Minimal
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.incrementLocalC()}>
          Local +1 (notify sub c)
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.incrementGlobal()}>
          Global +1 (notify all)
        </button>
      </div>
    );

    if (viewModel.variant === "compact") {
      return (
        <section class="local-sub-card">
          <h4>C · compact</h4>
          <p>Local count: {viewModel.localCount}</p>
          <p>Parent renders: {parentRenderCount} · Local renders: {localRenderCount}</p>
          {actions}
        </section>
      );
    }

    if (viewModel.variant === "minimal") {
      return (
        <section class="local-sub-card">
          <h4>C · minimal</h4>
          <p>Local: {viewModel.localCount} · Parent renders: {parentRenderCount} · Local renders: {localRenderCount}</p>
          {actions}
        </section>
      );
    }

    return (
      <section class="local-sub-card">
        <h4>Local stateful child C</h4>
        <p>Local count: {viewModel.localCount}</p>
        <p>Parent renders: {parentRenderCount} · Local renders: {localRenderCount}</p>
        {actions}
      </section>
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
      <div class="local-sub-actions">
        <button class="local-sub-button" type="button" onClick={() => viewModel.incrementLocalD()}>
          Local +1 (notify sub d)
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.incrementGlobal()}>
          Global +1 (notify all)
        </button>
      </div>
    );

    return (
      <section class="local-sub-card">
        <h4>Local stateful child D</h4>
        <p>Local count: {viewModel.localCount}</p>
        <p>Parent renders: {parentRenderCount} · Local renders: {localRenderCountD}</p>
        {actions}
      </section>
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
        <>
          <h3>Parent branch: loading</h3>
          <p>a — global count: {viewModel.globalCount}</p>
          <p>b — phase: {viewModel.phase}</p>
        </>
      );
    }

    if (viewModel.phase === "error") {
      return (
        <>
          <h3>Parent branch: error</h3>
          <p>a — global count: {viewModel.globalCount}</p>
          <p>b — phase: {viewModel.phase} <button class="local-sub-button" type="button" onClick={() => viewModel.retry()}>Retry</button></p>
        </>
      );
    }

    return (
      <>
        <h3>Parent branch: ready</h3>
        <p>a — global count: {viewModel.globalCount}</p>
        <p>b — phase: {viewModel.phase}</p>
        {createC(viewModel)}
        {createD(viewModel)}
        <p>d — sibling content from the parent fragment</p>
        <nav class="local-sub-controls" aria-label="Global actions">
          <button class="local-sub-button" type="button" onClick={() => viewModel.incrementGlobal()}>
            Parent Global +1 (notify all)
          </button>
          <button class="local-sub-button" type="button" onClick={() => viewModel.setPhase("error")}>
            Fail (show error)
          </button>
        </nav>
        <small>Parent renders: {parentRenderCount}</small>
      </>
    );
  });

  viewModel.addListener(() => component.rerender());
  return component;
}

const wrapper = createWrapper(viewModel);

app.setChildren(wrapper);
