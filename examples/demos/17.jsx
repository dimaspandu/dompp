/** @jsx document.createElement */
/** @jsxFrag document.createDocumentFragment */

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
  <>
    <strong>Local stateful bubble</strong>
    <p>Local count: {viewModel.localCount}</p>
    <button
      class="bubble-local-button"
      type="button"
      onClick={() => viewModel.incrementLocal()}
    >
      Update local bubble
    </button>
  </>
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
    <nav class="bubble-parent-controls" aria-label="Parent states">
      <button type="button" onClick={() => showPhase("ready")}>Ready</button>
      <button type="button" onClick={() => showPhase("loading")}>Loading</button>
      <button type="button" onClick={() => showPhase("error")}>Error</button>
    </nav>
  );

  if (viewModel.phase === "loading") {
    return (
      <>
        <h3>Parent branch: loading</h3>
        <p>The wrapper rendered a loading fragment. The stateful bubble is not in this branch.</p>
        {controls}
        <small>Parent render: {parentRender}</small>
      </>
    );
  }

  if (viewModel.phase === "error") {
    return (
      <>
        <h3>Parent branch: error</h3>
        <p>The wrapper rendered an error fragment. Choose Ready to bring the bubble back.</p>
        {controls}
        <small>Parent render: {parentRender}</small>
      </>
    );
  }

  return (
    <>
      <h3>Parent branch: ready</h3>
      <p>Update the bubble to rerender only that child. Use the parent controls to replace this whole fragment.</p>
      <section class="bubble-local">
        {statefulBubble}
      </section>
      <summary class="bubble-summary">Sibling content from the parent fragment.</summary>
      {controls}
      <small>Parent render: {parentRender}</small>
    </>
  );
});

app.setChildren(wrapper);
