(() => {
  "use strict";

  const STORAGE_KEY = "minimal_kanban_tasks_v1";

  const VALID_STATUSES = ["todo", "process", "done"];
  const VALID_CATEGORIES = ["work", "life"];
  const VALID_PRIORITIES = ["high", "medium", "low"];

  const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

  const PRIORITY_LABELS = {
    high: "High",
    medium: "Medium",
    low: "Low",
  };

  const CATEGORY_LABELS = {
    work: "工作",
    life: "生活",
  };

  const summaryTextEl = document.getElementById("summary-text");
  const formEl = document.getElementById("todo-form");
  const inputEl = document.getElementById("todo-input");
  const categoryEl = document.getElementById("todo-category");
  const priorityEl = document.getElementById("todo-priority");
  const assigneeEl = document.getElementById("todo-assignee");
  const dueDateEl = document.getElementById("todo-due-date");

  const listEls = {
    todo: document.getElementById("todo-list-todo"),
    process: document.getElementById("todo-list-process"),
    done: document.getElementById("todo-list-done"),
  };

  const filterCountEls = {
    all: document.getElementById("count-all"),
    work: document.getElementById("count-work"),
    life: document.getElementById("count-life"),
  };

  const columnCountEls = {
    todo: document.getElementById("count-todo"),
    process: document.getElementById("count-process"),
    done: document.getElementById("count-done"),
  };

  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  const dropzones = Array.from(document.querySelectorAll("[data-dropzone]"));
  const columns = Array.from(document.querySelectorAll(".column"));

  const state = {
    tasks: loadTasks(),
    filter: "all",
  };

  let draggedTaskId = null;

  function generateId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function normalizeDueDate(value) {
    if (typeof value !== "string") {
      return "";
    }
    const trimmed = value.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : "";
  }

  function formatDueDate(dateStr) {
    return dateStr.replace(/-/g, "/");
  }

  function isDueTodayOrOverdue(dateStr) {
    if (!dateStr) {
      return false;
    }
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const todayStr = `${year}-${month}-${day}`;
    return dateStr <= todayStr;
  }

  function normalizeTask(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const text = typeof raw.text === "string" ? raw.text.trim() : "";
    if (!text) {
      return null;
    }

    const status = VALID_STATUSES.includes(raw.status) ? raw.status : "todo";
    const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : "work";
    const priority = VALID_PRIORITIES.includes(raw.priority) ? raw.priority : "medium";
    const assignee = typeof raw.assignee === "string" ? raw.assignee.trim() : "";
    const dueDate = normalizeDueDate(raw.dueDate);
    const createdAt =
      typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now();
    const id =
      typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : generateId();

    return { id, text, category, priority, assignee, dueDate, status, createdAt };
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.map(normalizeTask).filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveTasks(tasks) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function compareTasks(a, b) {
    const rankDiff = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return b.createdAt - a.createdAt;
  }

  function addTask(text, category, priority, assignee, dueDate) {
    const trimmedText = typeof text === "string" ? text.trim() : "";
    if (!trimmedText) {
      return false;
    }

    const task = {
      id: generateId(),
      text: trimmedText,
      category: VALID_CATEGORIES.includes(category) ? category : "work",
      priority: VALID_PRIORITIES.includes(priority) ? priority : "medium",
      assignee: typeof assignee === "string" ? assignee.trim() : "",
      dueDate: normalizeDueDate(dueDate),
      status: "todo",
      createdAt: Date.now(),
    };

    state.tasks.push(task);
    saveTasks(state.tasks);
    render();
    return true;
  }

  function moveTask(id, nextStatus) {
    if (!id || !VALID_STATUSES.includes(nextStatus)) {
      return;
    }

    const task = state.tasks.find((item) => item.id === id);
    if (!task || task.status === nextStatus) {
      return;
    }

    task.status = nextStatus;
    saveTasks(state.tasks);
    render();
  }

  function deleteTask(id) {
    const nextTasks = state.tasks.filter((item) => item.id !== id);
    if (nextTasks.length === state.tasks.length) {
      return;
    }

    state.tasks = nextTasks;
    saveTasks(state.tasks);
    render();
  }

  function setFilter(filter) {
    if (filter !== "all" && !VALID_CATEGORIES.includes(filter)) {
      return;
    }

    state.filter = filter;
    render();
  }

  function clearDragHighlights() {
    columns.forEach((col) => col.classList.remove("is-drag-over"));
  }

  function createBadge(className, text) {
    const badge = document.createElement("span");
    badge.className = className;
    badge.textContent = text;
    return badge;
  }

  function createTaskCard(task) {
    const card = document.createElement("article");
    card.className = "task-card";
    card.draggable = true;
    card.dataset.id = task.id;
    card.dataset.priority = task.priority;

    const top = document.createElement("div");
    top.className = "task-top";

    const textEl = document.createElement("p");
    textEl.className = "task-text";
    textEl.textContent = task.text;

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.setAttribute("aria-label", "刪除任務");
    deleteBtn.textContent = "×";
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    top.append(textEl, deleteBtn);

    const meta = document.createElement("div");
    meta.className = "task-meta";

    meta.append(
      createBadge(
        `badge badge-priority badge-priority-${task.priority}`,
        PRIORITY_LABELS[task.priority] ?? "Medium"
      )
    );
    meta.append(
      createBadge(
        `badge badge-category badge-category-${task.category}`,
        CATEGORY_LABELS[task.category] ?? "工作"
      )
    );

    const trimmedAssignee = task.assignee.trim();
    if (trimmedAssignee) {
      meta.append(createBadge("badge badge-assignee", `負責人：${trimmedAssignee}`));
    }

    if (task.dueDate) {
      const dueClass = isDueTodayOrOverdue(task.dueDate)
        ? "badge badge-due badge-due-urgent"
        : "badge badge-due";
      meta.append(createBadge(dueClass, formatDueDate(task.dueDate)));
    }

    card.append(top, meta);

    card.addEventListener("dragstart", (event) => {
      draggedTaskId = task.id;
      card.classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
      }
    });

    card.addEventListener("dragend", () => {
      draggedTaskId = null;
      card.classList.remove("is-dragging");
      clearDragHighlights();
    });

    return card;
  }

  function render() {
    const total = state.tasks.length;
    const totalWork = state.tasks.filter((t) => t.category === "work").length;
    const totalLife = state.tasks.filter((t) => t.category === "life").length;

    const totalByStatus = { todo: 0, process: 0, done: 0 };
    state.tasks.forEach((t) => {
      totalByStatus[t.status] += 1;
    });

    if (summaryTextEl) {
      summaryTextEl.textContent = `共 ${total} 項 · To-do ${totalByStatus.todo} · Process ${totalByStatus.process} · Done ${totalByStatus.done}`;
    }

    if (filterCountEls.all) filterCountEls.all.textContent = String(total);
    if (filterCountEls.work) filterCountEls.work.textContent = String(totalWork);
    if (filterCountEls.life) filterCountEls.life.textContent = String(totalLife);

    filterButtons.forEach((btn) => {
      const isActive = btn.dataset.filter === state.filter;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });

    const filteredTasks =
      state.filter === "all"
        ? state.tasks
        : state.tasks.filter((t) => t.category === state.filter);

    VALID_STATUSES.forEach((status) => {
      const listEl = listEls[status];
      const countEl = columnCountEls[status];
      const columnTasks = filteredTasks
        .filter((t) => t.status === status)
        .sort(compareTasks);

      if (countEl) {
        countEl.textContent = String(columnTasks.length);
      }

      if (!listEl) {
        return;
      }

      listEl.replaceChildren();

      if (columnTasks.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "拖曳卡片至此";
        listEl.append(hint);
        return;
      }

      const fragment = document.createDocumentFragment();
      columnTasks.forEach((task) => {
        fragment.append(createTaskCard(task));
      });
      listEl.append(fragment);
    });
  }

  function bindEvents() {
    if (formEl) {
      formEl.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!inputEl) return;

        const added = addTask(
          inputEl.value,
          categoryEl ? categoryEl.value : "work",
          priorityEl ? priorityEl.value : "medium",
          assigneeEl ? assigneeEl.value : "",
          dueDateEl ? dueDateEl.value : ""
        );

        if (added) {
          inputEl.value = "";
          if (assigneeEl) {
            assigneeEl.value = "";
          }
          if (dueDateEl) {
            dueDateEl.value = "";
          }
        }

        inputEl.focus();
      });
    }

    filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextFilter = btn.dataset.filter;
        if (nextFilter) {
          setFilter(nextFilter);
        }
      });
    });

    dropzones.forEach((zone) => {
      const column = zone.closest(".column");
      const targetStatus = zone.dataset.dropzone || (column ? column.dataset.status : "");

      zone.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
        if (column) {
          column.classList.add("is-drag-over");
        }
      });

      zone.addEventListener("dragleave", (event) => {
        if (column && !column.contains(event.relatedTarget)) {
          column.classList.remove("is-drag-over");
        }
      });

      zone.addEventListener("drop", (event) => {
        event.preventDefault();
        clearDragHighlights();
        const transferredId = event.dataTransfer
          ? event.dataTransfer.getData("text/plain")
          : "";
        const taskId = transferredId || draggedTaskId;
        draggedTaskId = null;

        if (taskId && VALID_STATUSES.includes(targetStatus)) {
          moveTask(taskId, targetStatus);
        }
      });
    });
  }

  bindEvents();
  render();
})();
