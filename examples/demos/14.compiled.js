

// Example 14: Clean / layered architecture (Repository + ViewModel + View).
// Each layer is independently testable without a DOM.
// Dependency direction: View -> ViewModel -> Repository.
// View only renders and calls ViewModel; all UI state lives in ViewModel.

function createTaskRepository() {
  let tasks = [
    { id: 1, text: "Learn DOM++", done: false },
    { id: 2, text: "Build layered UI", done: true },
  ];
  let nextId = 3;
  const listeners = new Set();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  return {
    getAll() {
      return tasks.slice();
    },

    add(text) {
      const task = { id: nextId++, text, done: false };
      tasks.unshift(task);
      notify();
      return task;
    },

    toggle(id) {
      const task = tasks.find((t) => t.id === id);
      if (task) {
        task.done = !task.done;
        notify();
      }
    },

    remove(id) {
      tasks = tasks.filter((t) => t.id !== id);
      notify();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    notify,
  };
}

function createTaskViewModel(repository) {
  let filter = "all"; // "all" | "active" | "completed"
  let newTaskText = "";
  const listeners = new Set();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  // Repository changes also trigger ViewModel notifications.
  repository.subscribe(() => notify());

  return {
    get filter() {
      return filter;
    },

    setFilter(value) {
      filter = value;
      notify();
    },

    get newTaskText() {
      return newTaskText;
    },

    setNewTaskText(value) {
      newTaskText = value;
      notify();
    },

    addTask() {
      const text = newTaskText.trim();
      if (!text) return;
      repository.add(text);
      newTaskText = "";
      notify();
    },

    get tasks() {
      const all = repository.getAll();
      if (filter === "active") return all.filter((t) => !t.done);
      if (filter === "completed") return all.filter((t) => t.done);
      return all;
    },

    get activeCount() {
      return repository.getAll().filter((t) => !t.done).length;
    },

    get completedCount() {
      return repository.getAll().filter((t) => t.done).length;
    },

    add(text) {
      repository.add(text);
    },

    toggle(id) {
      repository.toggle(id);
    },

    remove(id) {
      repository.remove(id);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function createTaskView(viewModel) {
  const view = document.createComponent(() => {
    return (
      document.createElement("section", { "class": "demo-surface layered-surface" }, document.createElement("div", { "class": "layered-header" }, document.createElement("h3", null, "Task Manager — Layered Architecture"), document.createElement("p", null, "Repository + ViewModel + View. Each layer is testable in isolation without a DOM.")), document.createElement("div", { "class": "layered-controls" }, document.createElement("button", { "class": "layered-button", "type": "button", "onClick": () => viewModel.setFilter("all") }, "All"), document.createElement("button", { "class": "layered-button", "type": "button", "onClick": () => viewModel.setFilter("active") }, "Active"), document.createElement("button", { "class": "layered-button", "type": "button", "onClick": () => viewModel.setFilter("completed") }, "Completed")), document.createElement("div", { "class": "layered-input" }, document.createElement("input", { "class": "layered-input-field", "type": "text", "placeholder": "New task...", "onInput": (e) => viewModel.setNewTaskText(e.target.value) }), document.createElement("button", { "class": "layered-button", "type": "button", "onClick": () => viewModel.addTask() }, "Add")), document.createElement("ul", { "class": "layered-list" }, viewModel.tasks.map((task) => (
            document.createElement("li", { "key": task.id, "class": task.done ? "layered-item done" : "layered-item", "onClick": () => {
                viewModel.toggle(task.id);
              } }, document.createElement("span", { "class": "layered-checkbox" }, task.done ? "☑" : "☐"), document.createElement("span", { "class": "layered-text" }, task.text), document.createElement("button", { "class": "layered-delete", "type": "button", "onClick": () => {
                  viewModel.remove(task.id);
                } }, "✕"))
          ))), document.createElement("div", { "class": "layered-footer" }, document.createElement("span", { "class": "layered-count" }, viewModel.activeCount, " active · ", viewModel.completedCount, " done")))
    );
  });

  viewModel.subscribe(() => view.rerender());

  return view;
}

// Wire it all together.
const repository = createTaskRepository();
const viewModel = createTaskViewModel(repository);
const view = createTaskView(viewModel);

document.getElementById("layered-app").setChildren(view);

// ---------------------------------------------------------------
// Unit tests (no library) — run on load, report to console only.
// ---------------------------------------------------------------
let passed = 0;
let failed = 0;

function assert(condition, msg) {
  if (condition) {
    passed++;
    console.log("[PASS] " + msg);
  } else {
    failed++;
    console.error("[FAIL] " + msg);
  }
}

// --- Repository tests ---
const repo = createTaskRepository();

assert(repo.getAll().length === 2, "repository starts with 2 tasks");

const added = repo.add("Write tests");
assert(added.text === "Write tests" && added.id === 3, "repository add returns new task with id 3");
assert(repo.getAll().length === 3, "repository getAll length is 3 after add");

repo.toggle(1);
assert(repo.getAll().find((t) => t.id === 1).done === true, "repository toggle flips done on id 1");

repo.remove(2);
assert(repo.getAll().length === 2, "repository remove reduces length to 2");

let repoNotified = 0;
const unsubRepo = repo.subscribe(() => { repoNotified++; });
repo.add("notify me");
assert(repoNotified === 1, "repository subscribe notifies on add");
unsubRepo();
repo.add("no notify");
assert(repoNotified === 1, "repository unsubscribe stops notifications");

// --- ViewModel tests ---
const repo2 = createTaskRepository();
const vm = createTaskViewModel(repo2);

assert(vm.filter === "all", "viewmodel default filter is all");
vm.setFilter("active");
assert(vm.filter === "active", "viewmodel setFilter changes filter to active");
assert(vm.tasks.length === 1, "viewmodel tasks returns 1 active task");
vm.setFilter("completed");
assert(vm.tasks.length === 1, "viewmodel tasks returns 1 completed task");
vm.setFilter("all");
assert(vm.tasks.length === 2, "viewmodel tasks returns all when filter is all");
assert(vm.activeCount === 1, "viewmodel activeCount is 1");
assert(vm.completedCount === 1, "viewmodel completedCount is 1");

vm.setNewTaskText("VM task");
vm.addTask();
assert(repo2.getAll().length === 3, "viewmodel addTask delegates to repository");
assert(vm.newTaskText === "", "viewmodel addTask clears input text");

let vmNotified = 0;
vm.subscribe(() => { vmNotified++; });
vm.setFilter("all");
assert(vmNotified === 1, "viewmodel subscribe notifies on setFilter");

// --- View tests ---
assert(typeof view.rerender === "function", "view exposes rerender method");
assert(view !== null, "view is created");

console.log("[TESTS] passed=" + passed + " failed=" + failed);
if (failed > 0) {
  throw new Error("Some unit tests failed");
}
