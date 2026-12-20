// ===== 1. データ =====
// タスクは { id: "...", text: "買い物", status: "todo" } という形で管理する
const STORAGE_KEY = "trello-app-tasks";
const BROKEN_KEY = "trello-app-tasks-broken"; // 壊れたデータの控えを置く場所
const PRIORITIES = { high: "高", medium: "中", low: "低" }; // 優先度の種類
let tasks = loadTasks();
let draggedId = null; // 今ドラッグしているカードの id

// ブラウザに保存されたタスクを読み込む(なければ空の配列)
function loadTasks() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return [];

  try {
    const data = JSON.parse(saved);
    if (isValidTasks(data)) return data; // ファイルの読み込みと同じ検査をする
  } catch {
    // JSON として読めないときは、下の「壊れていたとき」の処理に進む
  }

  // 壊れていたとき：控えを残し、空のボードで始める
  let message = "保存されていたタスクが壊れていて、読み込めませんでした。空のボードで始めます。\n" +
    "控えのファイルがあれば「データを読み込む」で戻せます。";
  try {
    localStorage.setItem(BROKEN_KEY, saved);
  } catch {
    message += "\n\n壊れたデータの控えは残せませんでした。次にタスクを変更すると、元のデータは消えます。";
  }
  alert(message);
  return [];
}

// タスクをブラウザに保存する。失敗したら、画面の上に案内を出す
function saveTasks() {
  const saveError = document.querySelector("#save-error");
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    saveError.hidden = true; // 保存できたら案内を消す
  } catch {
    saveError.hidden = false;
  }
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
    list.querySelector(".count").textContent = `(${cards.children.length})`;
  });
}

// タスク1件分のカードを作る
function createCard(task) {
  const card = document.createElement("div");
  card.className = "card";
  card.draggable = true;
  card.dataset.id = task.id; // どのタスクのカードかを示す目印

  // メモ欄などの入力欄の上で押したときは、カードを動かさない(文字を選べるようにする)
  card.addEventListener("pointerdown", (event) => {
    card.draggable = !event.target.closest("textarea, input, select");
  });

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

// 日付が変わったら、期限切れの赤い表示を付け直す
// (カードは作り直さないので、メモなどを入力中でも邪魔をしない)
let shownDate = new Date().toDateString();
function refreshOverdue() {
  const now = new Date().toDateString();
  if (now === shownDate) return;
  shownDate = now;
  document.querySelectorAll(".card").forEach((card) => {
    const task = tasks.find((task) => task.id === card.dataset.id);
    if (task) card.querySelector(".due").classList.toggle("overdue", isOverdue(task));
  });
}
setInterval(refreshOverdue, 60 * 1000); // 1分ごとに確かめる
document.addEventListener("visibilitychange", refreshOverdue); // タブに戻ったときも確かめる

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
    addTask(text, status);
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

// ===== 5. データの書き出しと読み込み =====
// タスクをファイルにしてダウンロードする
function exportTasks() {
  const file = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `tasks-${new Date().toLocaleDateString("sv-SE")}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // 使い終わったURLを片付ける
}

// 読み込んだデータが、このアプリのタスクとして正しい形か調べる
function isValidTasks(data) {
  if (!Array.isArray(data)) return false;

  const isTextOrEmpty = (value) => value === undefined || typeof value === "string";
  const allValid = data.every((task) =>
    task !== null &&
    typeof task === "object" &&
    typeof task.id === "string" &&
    typeof task.text === "string" &&
    ["todo", "doing", "done"].includes(task.status) &&
    (task.priority === undefined || Object.keys(PRIORITIES).includes(task.priority)) &&
    isTextOrEmpty(task.due) &&
    isTextOrEmpty(task.memo)
  );
  if (!allValid) return false;

  // 同じ id が2つあると、別のカードまで消えてしまうので読み込まない
  return new Set(data.map((task) => task.id)).size === data.length;
}

// ファイルの中身(文字)を読み取り、今のタスクと置き換える
function importTasks(fileText) {
  let data;
  try {
    data = JSON.parse(fileText);
  } catch {
    data = null; // JSON として読めないファイル
  }

  if (!isValidTasks(data)) {
    alert("このファイルは読み込めません。このアプリで書き出したファイルを選んでください。");
    return;
  }
  if (!confirm(`今の${tasks.length}件のタスクを消して、ファイルの${data.length}件に置き換えますか？`)) return;

  tasks = data;
  saveTasks();
  render();
}

const importFile = document.querySelector("#import-file");
document.querySelector("#export-button").addEventListener("click", exportTasks);
document.querySelector("#import-button").addEventListener("click", () => importFile.click());
importFile.addEventListener("change", async () => {
  const file = importFile.files[0];
  if (!file) return;
  const fileText = await file.text();
  importFile.value = ""; // 同じファイルをもう一度選べるようにする
  importTasks(fileText);
});

// ===== 6. 最初の表示 =====
render();
