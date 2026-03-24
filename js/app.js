const STORAGE_KEY = "todo-app-tasks";

const todoForm = document.querySelector("[data-todo-form]");
const todoInput = document.querySelector("[data-todo-input]");
const todoList = document.querySelector("[data-todo-list]");
const tasksCounter = document.querySelector("[data-tasks-counter]");
const emptyState = document.querySelector("[data-empty-state]");

let tasks = loadTasks();

if (todoForm && todoInput && todoList && tasksCounter && emptyState) {
  renderTasks();

  todoForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const title = todoInput.value.trim();

    if (!title) {
      todoInput.focus();
      return;
    }

    tasks.unshift({
      id: createTaskId(),
      title,
      completed: false,
    });

    persistTasks();
    renderTasks();
    todoForm.reset();
    todoInput.focus();
  });

  todoList.addEventListener("click", (event) => {
    const deleteButton = event.target.closest("[data-action='delete']");

    if (!deleteButton) {
      return;
    }

    const taskId = deleteButton.closest("[data-task-id]")?.dataset.taskId;

    if (!taskId) {
      return;
    }

    tasks = tasks.filter((task) => task.id !== taskId);
    persistTasks();
    renderTasks();
  });

  todoList.addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-action='toggle']");

    if (!checkbox) {
      return;
    }

    const taskId = checkbox.closest("[data-task-id]")?.dataset.taskId;

    if (!taskId) {
      return;
    }

    tasks = tasks.map((task) =>
      task.id === taskId
        ? {
            ...task,
            completed: checkbox.checked,
          }
        : task,
    );

    persistTasks();
    renderTasks();
  });
}

function loadTasks() {
  try {
    const savedTasks = localStorage.getItem(STORAGE_KEY);

    if (!savedTasks) {
      return [];
    }

    const parsedTasks = JSON.parse(savedTasks);

    if (!Array.isArray(parsedTasks)) {
      return [];
    }

    return parsedTasks.filter(isValidTask);
  } catch (error) {
    console.error("Не удалось прочитать задачи из localStorage:", error);
    return [];
  }
}

function persistTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function createTaskId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function renderTasks() {
  todoList.innerHTML = "";

  if (tasks.length === 0) {
    emptyState.hidden = false;
  } else {
    emptyState.hidden = true;

    tasks.forEach((task) => {
      const item = document.createElement("li");
      item.className = `todo-item${task.completed ? " todo-item--completed" : ""}`;
      item.dataset.taskId = task.id;

      item.innerHTML = `
        <input
          class="todo-item__checkbox"
          type="checkbox"
          data-action="toggle"
          ${task.completed ? "checked" : ""}
          aria-label="Отметить задачу выполненной"
        />
        <span class="todo-item__text">${escapeHtml(task.title)}</span>
        <button class="button button--danger" type="button" data-action="delete">
          Удалить
        </button>
      `;

      todoList.append(item);
    });
  }

  const activeTasksCount = tasks.filter((task) => !task.completed).length;
  tasksCounter.textContent = getTasksLabel(activeTasksCount);
}

function isValidTask(task) {
  return (
    task &&
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.completed === "boolean"
  );
}

function escapeHtml(value) {
  const replacements = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return value.replace(/[&<>"']/g, (symbol) => replacements[symbol]);
}

function getTasksLabel(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) {
    return `${count} активная задача`;
  }

  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} активные задачи`;
  }

  return `${count} активных задач`;
}
