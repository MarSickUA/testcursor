"use strict";

const STORAGE_KEY = "todo-app-tasks";

const todoForm = document.getElementById("todo-form");
const todoInput = document.getElementById("todo-input");
const todoList = document.getElementById("todo-list");
const todoItemTemplate = document.getElementById("todo-item-template");

let tasks = loadTasks();

renderTasks();

todoForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = todoInput.value.trim();
  if (!text) {
    return;
  }

  const task = {
    id: crypto.randomUUID(),
    text,
    completed: false,
  };

  tasks.unshift(task);
  saveTasks();
  renderTasks();
  todoForm.reset();
  todoInput.focus();
});

function renderTasks() {
  todoList.innerHTML = "";

  tasks.forEach((task) => {
    const item = createTaskElement(task);
    todoList.append(item);
  });
}

function createTaskElement(task) {
  const fragment = todoItemTemplate.content.cloneNode(true);
  const todoItem = fragment.querySelector(".todo-item");
  const checkbox = fragment.querySelector(".todo-item__checkbox");
  const text = fragment.querySelector(".todo-item__text");
  const deleteButton = fragment.querySelector(".todo-item__delete");

  text.textContent = task.text;
  checkbox.checked = task.completed;
  todoItem.classList.toggle("is-completed", task.completed);

  checkbox.addEventListener("change", () => {
    task.completed = checkbox.checked;
    saveTasks();
    renderTasks();
  });

  deleteButton.addEventListener("click", () => {
    tasks = tasks.filter((currentTask) => currentTask.id !== task.id);
    saveTasks();
    renderTasks();
  });

  return fragment;
}

function loadTasks() {
  try {
    const rawTasks = localStorage.getItem(STORAGE_KEY);
    if (!rawTasks) {
      return [];
    }

    const parsedTasks = JSON.parse(rawTasks);
    if (!Array.isArray(parsedTasks)) {
      return [];
    }

    return parsedTasks.filter(isValidTask);
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function isValidTask(task) {
  return (
    task &&
    typeof task === "object" &&
    typeof task.id === "string" &&
    typeof task.text === "string" &&
    typeof task.completed === "boolean"
  );
}
