// ===== 1. データ =====
// タスクは { id: "...", text: "買い物", status: "todo" } という形で管理する
const STORAGE_KEY = "trello-app-tasks";
let tasks = loadTasks();
const PRIORITIES = { high: "高", medium: "中", low: "低" }; // 優先度の種類
let draggedId = null; // 今ドラッグしているカードの id

// ブラウザに保存されたタスクを読み込む(なければ空の配列)
function loadTasks() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

// タスクをブラウザに保存する
function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// ===== 2. 画面の表示 =====
// tasks の内容をもとに、カードをすべて作り直す
function render() {
  document.querySelectorAll(".list").forEach((list) => {
    const cards = list.querySelector(".cards");
    cards.innerHTML = "";

    tasks
      .filter((task) => task.status === list.dataset.status)
      .forEach((task) => cards.appendChild(createCard(task)));
      list.querySelector(".count").textContent = `(${cards.children.length})`; });
}

// タスク1件分のカードを作る
function createCard(task) {
  const card = document.createElement("div");
  card.className = "card";
  card.draggable = true;
  card.dataset.id = task.id; // どのタスクのカードかを示す目印

  const text = document.createElement("span");
  text.className = "card-text";
  text.textContent = task.text;
  text.addEventListener("dblclick", () => editTask(task.id));
  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.textContent = "×";
  deleteButton.setAttribute("aria-label", `「${task.text}」を削除`);
  deleteButton.addEventListener("click", () => deleteTask(task.id));

  card.addEventListener("dragstart", (event) => {
    draggedId = task.id;
    event.dataTransfer.setData("text/plain", task.id);
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => {
    draggedId = null;
    render(); // 途中でやめたとき、カードを元の位置に戻す
  });

  const due = document.createElement("input");
  due.type = "date";
  due.className = "due";
  due.value = task.due || "";
  due.setAttribute("aria-label", `「${task.text}」の期限`);
  due.classList.toggle("overdue", isOverdue(task));
  due.addEventListener("change", () => {
    task.due = due.value;
    saveTasks();
    due.classList.toggle("overdue", isOverdue(task));
  });

  // 優先度を選ぶ欄
  const priority = document.createElement("select");
  priority.setAttribute("aria-label", `「${task.text}」の優先度`);
  Object.entries(PRIORITIES).forEach(([value, label]) => {
    priority.add(new Option(`優先度：${label}`, value));
  });
  priority.value = task.priority || "medium"; // 優先度がない前からのカードは「中」
  priority.className = `priority ${priority.value}`;
  priority.addEventListener("change", () => {
    task.priority = priority.value;
    saveTasks();
    priority.className = `priority ${priority.value}`;
  });

  // 優先度と期限を横に並べるための箱
  const options = document.createElement("div");
  options.className = "card-options";
  options.append(priority, due);

  card.append(text, deleteButton, options, createMemo(task));
  return card;
}

// メモの欄を作る(見出しを押すと開く)
function createMemo(task) {
  const memo = document.createElement("details");
  memo.className = "memo";

  const title = document.createElement("summary");
  const input = document.createElement("textarea");
  input.rows = 4;
  input.placeholder = "メモを入力";
  input.setAttribute("aria-label", `「${task.text}」のメモ`);
  input.value = task.memo || "";

  // メモがあるかどうかで、見出しを変える
  const updateTitle = () => {
    const hasMemo = input.value.trim() !== "";
    title.textContent = hasMemo ? "📝 メモあり" : "メモを書く";
  };

  // 1文字入力するたびに保存する
  input.addEventListener("input", () => {
    task.memo = input.value;
    saveTasks();
    updateTitle();
  });

  updateTitle();
  memo.append(title, input);
  return memo;
}

// 期限を過ぎているか調べる(完了したタスクは除く)
function isOverdue(task) {
  const today = new Date().toLocaleDateString("sv-SE");
  return Boolean(task.due) && task.due < today && task.status !== "done";
}

// ===== 3. タスクの操作 =====
// どの操作も「データを変える → 保存する → 表示し直す」の順番
function addTask(text, status) {
  tasks.push({ id: String(Date.now()), text: text, status: status });
  saveTasks();
  render();
}

function deleteTask(id) {
  if (!confirm("このタスクを削除しますか？")) return;
  tasks = tasks.filter((task) => task.id !== id);
  saveTasks();
  render();
}

function editTask(id) {
  const task = tasks.find((task) => task.id === id);
  const newText = prompt("タスクを編集", task.text);
  if (newText === null || newText.trim() === "") return;

  task.text = newText.trim();
  saveTasks();
  render();
}

// タスクを移動する。nextId のタスクの前に入れ、nextId がなければ一番下に入れる
function moveTask(id, status, nextId) {
  const task = tasks.find((task) => task.id === id);
  if (!task) return;

  tasks = tasks.filter((task) => task.id !== id);
  task.status = status;

  const index = tasks.findIndex((task) => task.id === nextId);
  if (index === -1) {
    tasks.push(task); // 一番下に入れる
  } else {
    tasks.splice(index, 0, task); // nextId の前に割り込ませる
  }
  saveTasks();
  render();
}

// マウスの高さ(y)から、すぐ下に来るカードを探す(なければ null)
function findNextCard(cards, y) {
  const others = [...cards.querySelectorAll(".card:not(.dragging)")];
  return others.find((card) => {
    const box = card.getBoundingClientRect();
    return y < box.top + box.height / 2; // カードの真ん中より上にいるか
  }) || null;
}

// ===== 4. 各リストにイベントを設定 =====
document.querySelectorAll(".list").forEach((list) => {
  const status = list.dataset.status;
  const cards = list.querySelector(".cards");
  const form = list.querySelector(".add-form");
  const input = form.querySelector("input");

  // 「追加」ボタンまたは Enter キー
  form.addEventListener("submit", (event) => {
    event.preventDefault(); // ページの再読み込みを防ぐ
    const text = input.value.trim();
    if (text === "") return; // 空欄なら何もしない
    addTask("★" + text, status); 
    input.value = "";
  });

  // カードがリストの上にある間
  list.addEventListener("dragover", (event) => {
    if (draggedId === null) return;
    event.preventDefault(); // ドロップを許可する
    list.classList.add("drag-over");

    // つかんでいるカードを、入る予定の位置に動かして見せる
    const dragging = document.querySelector(".card.dragging");
    const nextCard = findNextCard(cards, event.clientY);
    if (dragging.parentElement !== cards || dragging.nextElementSibling !== nextCard) {
      cards.insertBefore(dragging, nextCard);
    }
  });

  // カードがリストの外に出たとき
  list.addEventListener("dragleave", (event) => {
    if (!list.contains(event.relatedTarget)) {
      list.classList.remove("drag-over");
    }
  });

  // カードをリストの上で離したとき
  list.addEventListener("drop", (event) => {
    if (draggedId === null) return;
    event.preventDefault();
    list.classList.remove("drag-over");
    const nextCard = document.querySelector(".card.dragging").nextElementSibling;
    moveTask(draggedId, status, nextCard?.dataset.id);
    draggedId = null;
  });
});

// ===== 5. 最初の表示 =====
render();
