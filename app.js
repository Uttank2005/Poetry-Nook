/* The Poetry Nook — plain JavaScript, no build step, no framework.
   Poems come from PoetryDB; everything you write or keep lives in this browser. */

(function () {
  "use strict";

  var FAVORITES_KEY = "the-poetry-nook.favorites.v1";
  var WRITTEN_KEY = "the-poetry-nook.written.v1";
  var POETRY_ENDPOINT = "https://poetrydb.org/random/1";
  var BACKUP_APP = "the-poetry-nook";
  var BACKUP_VERSION = 1;

  /* ---------- storage ---------- */

  function storage() {
    try {
      return window.localStorage;
    } catch (error) {
      return null;
    }
  }

  function readList(key) {
    var store = storage();
    if (!store) return [];
    try {
      var stored = store.getItem(key);
      if (!stored) return [];
      var parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function writeList(key, values) {
    var store = storage();
    if (!store) return false;
    try {
      store.setItem(key, JSON.stringify(values));
      return true;
    } catch (error) {
      return false;
    }
  }

  function isSavedPoem(value) {
    return (
      !!value &&
      typeof value === "object" &&
      typeof value.id === "string" &&
      typeof value.title === "string" &&
      typeof value.author === "string" &&
      Array.isArray(value.lines) &&
      value.lines.every(function (line) {
        return typeof line === "string";
      })
    );
  }

  function isWrittenPoem(value) {
    return (
      !!value &&
      typeof value === "object" &&
      typeof value.id === "string" &&
      typeof value.title === "string" &&
      typeof value.body === "string" &&
      typeof value.updatedAt === "string"
    );
  }

  function poemIdentity(poem) {
    return poem.title.trim().toLowerCase() + "::" + poem.author.trim().toLowerCase();
  }

  function getSavedPoems() {
    return readList(FAVORITES_KEY).filter(isSavedPoem);
  }

  function saveFavorite(poem) {
    var saved = getSavedPoems();
    var id = poemIdentity(poem);
    if (saved.some(function (entry) { return entry.id === id; })) return true;
    return writeList(FAVORITES_KEY, saved.concat([{ title: poem.title, author: poem.author, lines: poem.lines, id: id }]));
  }

  function removeFavorite(id) {
    return writeList(
      FAVORITES_KEY,
      getSavedPoems().filter(function (entry) { return entry.id !== id; })
    );
  }

  function getWrittenPoems() {
    return readList(WRITTEN_KEY).filter(isWrittenPoem);
  }

  function saveWrittenPoem(poem) {
    var written = getWrittenPoems();
    var index = -1;
    for (var i = 0; i < written.length; i += 1) {
      if (written[i].id === poem.id) { index = i; break; }
    }
    var next;
    if (index === -1) {
      next = [poem].concat(written);
    } else {
      next = written.slice();
      next[index] = poem;
    }
    return writeList(WRITTEN_KEY, next);
  }

  function removeWrittenPoem(id) {
    return writeList(
      WRITTEN_KEY,
      getWrittenPoems().filter(function (entry) { return entry.id !== id; })
    );
  }

  function makeLocalId() {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- backup ---------- */

  function downloadBackup() {
    var written = getWrittenPoems();
    var saved = getSavedPoems();
    var data = JSON.stringify(
      { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), written: written, saved: saved },
      null,
      2
    );
    var blob = new Blob([data], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "poetry-nook-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);

    var total = written.length + saved.length;
    setNotice(
      total === 0
        ? "Backup downloaded — it is empty for now."
        : "Backup downloaded: " + written.length + " of your poems and " + saved.length + " saved poems."
    );
  }

  function mergeBackup(backup) {
    var incomingWritten = Array.isArray(backup.written) ? backup.written.filter(isWrittenPoem) : [];
    var incomingSaved = Array.isArray(backup.saved) ? backup.saved.filter(isSavedPoem) : [];

    var written = getWrittenPoems();
    var saved = getSavedPoems();
    var addedWritten = 0;
    var updatedWritten = 0;
    var addedSaved = 0;

    incomingWritten.forEach(function (poem) {
      var index = -1;
      for (var i = 0; i < written.length; i += 1) {
        if (written[i].id === poem.id) { index = i; break; }
      }
      if (index === -1) {
        written = written.concat([poem]);
        addedWritten += 1;
      } else if (poem.updatedAt > written[index].updatedAt) {
        written = written.slice();
        written[index] = poem;
        updatedWritten += 1;
      }
    });

    incomingSaved.forEach(function (poem) {
      if (saved.some(function (entry) { return entry.id === poem.id; })) return;
      saved = saved.concat([poem]);
      addedSaved += 1;
    });

    if (!writeList(WRITTEN_KEY, written) || !writeList(FAVORITES_KEY, saved)) return null;

    return {
      addedWritten: addedWritten,
      updatedWritten: updatedWritten,
      addedSaved: addedSaved,
    };
  }

  function handleBackupFile(file) {
    var reader = new FileReader();

    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (error) {
        setNotice("That file isn't valid JSON, so nothing was restored.");
        return;
      }

      if (
        !parsed ||
        typeof parsed !== "object" ||
        (!Array.isArray(parsed.written) && !Array.isArray(parsed.saved))
      ) {
        setNotice("That file doesn't look like a Poetry Nook backup.");
        return;
      }

      var result = mergeBackup(parsed);
      if (!result) {
        setNotice("This browser couldn't restore the backup just now.");
        return;
      }

      state.writtenPoems = getWrittenPoems();
      state.savedPoems = getSavedPoems();
      if (state.editingId && !state.writtenPoems.some(function (entry) { return entry.id === state.editingId; })) {
        resetComposer();
      }
      refreshAll();

      var writtenCount = result.addedWritten + result.updatedWritten;
      var pieces = [];
      if (writtenCount) pieces.push(writtenCount + (writtenCount === 1 ? " poem" : " poems"));
      if (result.addedSaved) {
        pieces.push(result.addedSaved + (result.addedSaved === 1 ? " saved poem" : " saved poems"));
      }

      setNotice(
        pieces.length
          ? "Restored " + pieces.join(" and ") + " from your backup."
          : "Nothing new in that backup — everything in it is already here."
      );
    };

    reader.onerror = function () {
      setNotice("That file couldn't be read.");
    };

    reader.readAsText(file);
  }

  /* ---------- dom helpers ---------- */

  function el(id) {
    return document.getElementById(id);
  }

  function show(node, visible) {
    node.hidden = !visible;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function setNotice(message) {
    var notice = el("notice");
    notice.textContent = message;
    show(notice, Boolean(message));
  }

  /* ---------- poem lines ---------- */

  function renderLines(target, lines) {
    clear(target);
    lines.forEach(function (line, index) {
      var p = document.createElement("p");
      if (line) {
        p.textContent = line;
      } else {
        p.className = "poem-stanza";
        p.textContent = " ";
      }
      target.appendChild(p);
    });
  }

  /* ---------- state ---------- */

  var state = {
    view: "discover",
    currentPoem: null,
    savedPoems: [],
    writtenPoems: [],
    editingId: null,
  };

  /* ---------- discover ---------- */

  function parsePoem(payload) {
    if (!Array.isArray(payload) || payload.length === 0) return null;
    var first = payload[0];
    if (!first || typeof first !== "object") return null;
    if (typeof first.title !== "string" || typeof first.author !== "string") return null;
    if (!Array.isArray(first.lines)) return null;
    if (!first.lines.every(function (line) { return typeof line === "string"; })) return null;
    return { title: first.title, author: first.author, lines: first.lines };
  }

  function renderCurrentPoem() {
    var poem = state.currentPoem;
    var savedIds = state.savedPoems.map(function (entry) { return entry.id; });
    var isSaved = poem !== null && savedIds.indexOf(poemIdentity(poem)) !== -1;

    el("poem-title").textContent = poem ? poem.title : "";
    el("poem-author").textContent = poem ? poem.author : "";
    if (poem) renderLines(el("poem-lines"), poem.lines);

    var saveButton = el("poem-save");
    saveButton.classList.toggle("is-saved", isSaved);
    el("poem-save-label").textContent = isSaved ? "Saved" : "Save this poem";
  }

  function loadRandomPoem() {
    show(el("poem-loading"), true);
    show(el("poem-error"), false);
    show(el("poem-body"), false);

    return fetch(POETRY_ENDPOINT)
      .then(function (response) {
        if (!response.ok) throw new Error("Poetry source unavailable");
        return response.json();
      })
      .then(function (payload) {
        var poem = parsePoem(payload);
        if (!poem) throw new Error("Poetry source returned an unreadable poem");
        state.currentPoem = poem;
        show(el("poem-loading"), false);
        show(el("poem-body"), true);
        renderCurrentPoem();
      })
      .catch(function () {
        state.currentPoem = null;
        el("poem-error-text").textContent =
          "The poetry shelf is taking a quiet moment. Please try again.";
        show(el("poem-loading"), false);
        show(el("poem-error"), true);
      });
  }

  /* ---------- rendering ---------- */

  function renderCounts() {
    el("count-mine").textContent = String(state.writtenPoems.length);
    el("count-saved").textContent = String(state.savedPoems.length);
    el("shelf-count").textContent = String(state.writtenPoems.length);
    el("saved-note").textContent = state.savedPoems.length + " saved";

    var count = state.savedPoems.length;
    el("aside-count").textContent = count + " " + (count === 1 ? "poem" : "poems") + " saved";
  }

  function renderWrittenPoems() {
    var list = el("written-list");
    clear(list);

    if (state.writtenPoems.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      var emptyTitle = document.createElement("p");
      emptyTitle.className = "empty-title";
      emptyTitle.textContent = "A blank page, with room.";
      var emptyText = document.createElement("p");
      emptyText.textContent = "Your saved writing will gather here.";
      empty.appendChild(emptyTitle);
      empty.appendChild(emptyText);
      list.appendChild(empty);
      return;
    }

    state.writtenPoems.forEach(function (poem) {
      var item = document.createElement("article");
      item.className = "written-poem-item";

      var heading = document.createElement("h3");
      heading.textContent = poem.title;

      var preview = document.createElement("p");
      preview.className = "written-preview";
      preview.textContent = poem.body;

      var actions = document.createElement("div");
      actions.className = "item-actions";

      var edit = document.createElement("button");
      edit.type = "button";
      edit.className = "btn btn-ghost btn-sm";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () { editWrittenPoem(poem); });

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost btn-sm";
      remove.textContent = "Remove";
      remove.addEventListener("click", function () { deleteWrittenPoem(poem.id); });

      actions.appendChild(edit);
      actions.appendChild(remove);

      item.appendChild(heading);
      item.appendChild(preview);
      item.appendChild(actions);
      list.appendChild(item);
    });
  }

  function renderSavedPoems() {
    var list = el("saved-list");
    clear(list);

    if (state.savedPoems.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state saved-empty";

      var emptyTitle = document.createElement("p");
      emptyTitle.className = "empty-title";
      emptyTitle.textContent = "Nothing tucked away yet.";
      var emptyText = document.createElement("p");
      emptyText.textContent = "Save a poem from the reading shelf and it will find a place here.";
      var browse = document.createElement("button");
      browse.type = "button";
      browse.className = "btn btn-outline";
      browse.textContent = "Browse poems";
      browse.addEventListener("click", function () { switchView("discover"); });

      empty.appendChild(emptyTitle);
      empty.appendChild(emptyText);
      empty.appendChild(browse);
      list.appendChild(empty);
      return;
    }

    state.savedPoems.forEach(function (poem) {
      var item = document.createElement("article");
      item.className = "saved-poem-item";

      var heading = document.createElement("div");
      heading.className = "saved-poem-heading";

      var titles = document.createElement("div");
      var title = document.createElement("h2");
      title.textContent = poem.title;
      var author = document.createElement("p");
      author.className = "poem-author";
      author.textContent = poem.author;
      titles.appendChild(title);
      titles.appendChild(author);

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost btn-icon";
      remove.setAttribute("aria-label", "Remove " + poem.title + " from saved poems");
      remove.title = "Remove from saved poems";
      remove.innerHTML =
        '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
      remove.addEventListener("click", function () {
        if (!removeFavorite(poem.id)) {
          setNotice("This browser couldn't remove the poem just now.");
          return;
        }
        state.savedPoems = getSavedPoems();
        refreshAll();
        setNotice("Removed from your saved poems.");
      });

      heading.appendChild(titles);
      heading.appendChild(remove);

      var lines = document.createElement("div");
      lines.className = "poem-lines";
      renderLines(lines, poem.lines);

      item.appendChild(heading);
      item.appendChild(lines);
      list.appendChild(item);
    });
  }

  function refreshAll() {
    renderCounts();
    renderWrittenPoems();
    renderSavedPoems();
    renderCurrentPoem();
  }

  /* ---------- actions ---------- */

  function toggleFavoriteCurrentPoem() {
    var poem = state.currentPoem;
    if (!poem) return;
    var id = poemIdentity(poem);
    var isSaved = state.savedPoems.some(function (entry) { return entry.id === id; });

    var success = isSaved ? removeFavorite(id) : saveFavorite(poem);
    if (!success) {
      setNotice("This browser couldn't save the poem just now.");
      return;
    }

    state.savedPoems = getSavedPoems();
    refreshAll();
    setNotice(isSaved ? "Removed from your saved poems." : "Kept in your saved poems.");
  }

  function resetComposer() {
    state.editingId = null;
    el("field-title").value = "";
    el("field-body").value = "";
    el("composer-title").textContent = "Start a new poem";
    el("composer-submit-label").textContent = "Save poem";
    show(el("composer-cancel"), false);
  }

  function saveComposerPoem(event) {
    event.preventDefault();
    var title = el("field-title").value.trim();
    var body = el("field-body").value.trim();

    if (!title || !body) {
      setNotice("Give your poem a title and a few lines first.");
      return;
    }

    var poem = {
      id: state.editingId || makeLocalId(),
      title: title,
      body: body,
      updatedAt: new Date().toISOString(),
    };

    if (!saveWrittenPoem(poem)) {
      setNotice("This browser couldn't save your poem just now.");
      return;
    }

    state.writtenPoems = getWrittenPoems();
    resetComposer();
    refreshAll();
    setNotice("Your poem is safely tucked away in this browser.");
  }

  function editWrittenPoem(poem) {
    el("field-title").value = poem.title;
    el("field-body").value = poem.body;
    state.editingId = poem.id;
    el("composer-title").textContent = "Return to your poem";
    el("composer-submit-label").textContent = "Update poem";
    show(el("composer-cancel"), true);
    switchView("mine");
    setNotice("Your poem is ready to edit.");
  }

  function deleteWrittenPoem(id) {
    if (!removeWrittenPoem(id)) {
      setNotice("This browser couldn't remove the poem just now.");
      return;
    }
    state.writtenPoems = getWrittenPoems();
    if (state.editingId === id) resetComposer();
    refreshAll();
    setNotice("Your poem was removed from this browser.");
  }

  /* ---------- views ---------- */

  function switchView(view) {
    state.view = view;
    setNotice("");

    ["discover", "mine", "saved"].forEach(function (id) {
      var tab = el("tab-" + id);
      var panel = el("panel-" + id);
      var isActive = id === view;
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
      show(panel, isActive);
    });
  }

  /* ---------- wiring ---------- */

  function init() {
    state.savedPoems = getSavedPoems();
    state.writtenPoems = getWrittenPoems();
    refreshAll();

    Array.prototype.forEach.call(document.querySelectorAll(".poetry-tab"), function (tab) {
      tab.addEventListener("click", function () {
        switchView(tab.getAttribute("data-view"));
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-goto]"), function (button) {
      button.addEventListener("click", function () {
        switchView(button.getAttribute("data-goto"));
      });
    });

    el("poem-another").addEventListener("click", function () { void loadRandomPoem(); });
    el("poem-retry").addEventListener("click", function () { void loadRandomPoem(); });
    el("poem-save").addEventListener("click", toggleFavoriteCurrentPoem);

    el("composer").addEventListener("submit", saveComposerPoem);
    el("composer-cancel").addEventListener("click", function () {
      resetComposer();
      setNotice("");
    });

    el("download-backup").addEventListener("click", downloadBackup);
    el("upload-backup").addEventListener("click", function () {
      el("backup-file").click();
    });
    el("backup-file").addEventListener("change", function (event) {
      var input = event.target;
      var file = input.files && input.files[0];
      if (file) handleBackupFile(file);
      input.value = "";
    });

    void loadRandomPoem();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
