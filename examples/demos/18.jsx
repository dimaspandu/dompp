/** @jsx document.createElement */
/** @jsxFrag document.createDocumentFragment */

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
function createWrapper(viewModel) {
  const component = document.createComponent(() => {

    const phaseControls = (
      <nav class="local-sub-controls" aria-label="Phases">
        <button class="local-sub-button" type="button" onClick={() => viewModel.setPhase("ready")}>
          Ready
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.setPhase("loading")}>
          Loading
        </button>
        <button class="local-sub-button" type="button" onClick={() => viewModel.setPhase("error")}>
          Error
        </button>
      </nav>
    );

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
          <p>b — phase: {viewModel.phase}</p>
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
          {phaseControls}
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
