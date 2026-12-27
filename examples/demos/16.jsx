/** @jsx document.createElement */
/** @jsxFrag document.createDocumentFragment */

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
      <div class="parent-local-branch">
        <strong>Even branch</strong>
        <span>Local component rendered count: {model.count}</span>
      </div>
    ) : (
      <summary class="parent-local-branch">
        <strong>Odd branch</strong>
        <span>Local component rendered count: {model.count}</span>
      </summary>
    );
  });

  model.addListener(() => {
    localStateful.rerender();
    stateNode.setText(`State is ${model.count}; local component displays ${renderedCount}.`);
  });

  stateNode = (
    <p class="parent-local-status">
      State is {model.count}; local component displays {renderedCount}.
    </p>
  );
  parentRenderNode = (
    <p class="parent-local-status">Parent setChildren(view) calls: {parentRenderCount}</p>
  );

  return [
    <h3>Local update vs parent setChildren</h3>,
    <p class="parent-local-copy">
      Click UPDATE. Most clicks notify only the local component. At count 10,
      the parent calls <code>app.setChildren(view)</code> with the same saved view.
    </p>,
    <hr />,
    localStateful,
    <hr />,
    <button class="parent-local-button" type="button" onClick={() => model.update()}>
      UPDATE
    </button>,
    stateNode,
    parentRenderNode,
  ];
}

const view = createView(viewModel);
app.setChildren(view);
