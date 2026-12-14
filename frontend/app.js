const MAX_RESUME_BYTES = 10 * 1024 * 1024;
const THEME_KEY = "hiremeai-theme";

const BOT_SVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="4" y="7" width="16" height="13" rx="4"></rect>
    <path d="M12 3v4M9 12h.01M15 12h.01M9.5 16h5"></path>
    <path d="M2 11v4M22 11v4"></path>
  </svg>`;

const state = {
  uploaded: false,
  ready: false,
  busy: false,
  filename: null,
  chatAbort: null,
};

const els = {
  sidebar: document.getElementById("sidebar"),
  overlay: document.getElementById("overlay"),
  menuBtn: document.getElementById("menuBtn"),
  newChatBtn: document.getElementById("newChatBtn"),
  uploadBtn: document.getElementById("uploadBtn"),
  fileInput: document.getElementById("fileInput"),
  dropzone: document.getElementById("dropzone"),
  resumeFilename: document.getElementById("resumeFilename"),
  resumeStatus: document.getElementById("resumeStatus"),
  downloadBtn: document.getElementById("downloadBtn"),
  themeToggle: document.getElementById("themeToggle"),
  themeLabel: document.getElementById("themeLabel"),
  clearChatBtn: document.getElementById("clearChatBtn"),
  aiState: document.getElementById("aiState"),
  aiStateText: document.getElementById("aiStateText"),
  chatScroll: document.getElementById("chatScroll"),
  welcome: document.getElementById("welcome"),
  resumeNotice: document.getElementById("resumeNotice"),
  resumeNoticeText: document.getElementById("resumeNoticeText"),
  messages: document.getElementById("messages"),
  chatForm: document.getElementById("chatForm"),
  questionInput: document.getElementById("questionInput"),
  sendBtn: document.getElementById("sendBtn"),
  toasts: document.getElementById("toasts"),
};

const uploadBtnDefault = els.uploadBtn.innerHTML;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInline(value) {
  const links = [];
  let html = escapeHtml(value);

  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, label, url) => {
    links.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    return `@@LINK${links.length - 1}@@`;
  });

  html = html.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (match, prefix, url) => {
    return `${prefix}<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
  });

  return html.replace(/@@LINK(\d+)@@/g, (match, index) => links[Number(index)] || "");
}

function renderMarkdown(value) {
  const lines = String(value || "").replace(/\r\n?/g, "\n").split("\n");
  let html = "";
  let listType = null;

  const closeList = () => {
    if (listType) {
      html += `</${listType}>`;
      listType = null;
    }
  };

  const openList = (type) => {
    if (listType !== type) {
      closeList();
      html += `<${type}>`;
      listType = type;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    let match = line.match(/^[-*•]\s+(.+)$/);
    if (match) {
      openList("ul");
      html += `<li>${renderInline(match[1])}</li>`;
      continue;
    }

    match = line.match(/^\d+[.)]\s+(.+)$/);
    if (match) {
      openList("ol");
      html += `<li>${renderInline(match[1])}</li>`;
      continue;
    }

    match = line.match(/^#{1,4}\s+(.+)$/);
    if (match) {
      closeList();
      html += `<h4>${renderInline(match[1])}</h4>`;
      continue;
    }

    closeList();
    html += `<p>${renderInline(line)}</p>`;
  }

  closeList();
  return html || "<p></p>";
}

function setStatus(kind, text, aiText) {
  els.resumeStatus.className = `resume-status is-${kind}`;
  els.resumeStatus.textContent = text;

  els.aiState.className = "ai-state";
  if (kind === "loaded") els.aiState.classList.add("is-ready");
  if (kind === "error") els.aiState.classList.add("is-error");
  els.aiStateText.textContent = aiText;
}

function setNotice(kind, text) {
  els.resumeNotice.className = kind ? `notice is-${kind}` : "notice";
  els.resumeNoticeText.textContent = text;
}

function updateInputState() {
  const enabled = state.ready && !state.busy;
  els.questionInput.disabled = !enabled;
  els.sendBtn.disabled = !enabled;
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.disabled = !enabled;
  });
}

function renderResumeState() {
  if (state.ready) {
    els.resumeFilename.textContent = state.filename || "My_Resume.pdf";
    setStatus("loaded", "Resume loaded", "Ready");
    setNotice("loaded", "Resume loaded successfully. You can now start asking questions.");
  } else if (state.uploaded) {
    els.resumeFilename.textContent = state.filename || "My_Resume.pdf";
    setStatus("error", "Could not process", "Not ready");
    setNotice("error", "We couldn't process this resume. Please upload a valid PDF and try again.");
  } else {
    els.resumeFilename.textContent = "No resume uploaded";
    setStatus("idle", "Waiting for a PDF", "No resume");
    setNotice("", "No resume uploaded yet. Please upload a PDF resume to start.");
  }

  updateInputState();
}

function applyTheme(theme, persist = true) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  els.themeLabel.textContent = next === "dark" ? "Light mode" : "Dark mode";
  if (persist) localStorage.setItem(THEME_KEY, next);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === "dark" ? "dark" : "light", false);
}

function showToast(message, type = "info", action = null) {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  const text = document.createElement("span");
  text.textContent = message;
  toast.appendChild(text);

  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      toast.remove();
      action.onClick();
    });
    toast.appendChild(button);
  }

  els.toasts.appendChild(toast);
  const lifetime = action ? 8000 : 4200;
  window.setTimeout(() => toast.remove(), lifetime);
}

async function checkReady(options = {}) {
  const silent = Boolean(options.silent);
  setStatus("loading", "Reading resume...", "Checking...");
  if (!state.ready) {
    setNotice("", "Checking for an uploaded resume...");
  }

  try {
    const health = await fetch("/health", { cache: "no-store" });
    if (!health.ok) throw new Error("Backend health check failed");

    const response = await fetch("/resume/status", { cache: "no-store" });
    if (!response.ok) throw new Error("Resume status check failed");

    const data = await response.json();
    state.uploaded = Boolean(data.uploaded);
    state.ready = Boolean(data.ready);
    state.filename = data.filename || null;
    renderResumeState();
  } catch (error) {
    state.uploaded = false;
    state.ready = false;
    state.filename = null;
    els.resumeFilename.textContent = "Backend offline";
    setStatus("error", "Server offline", "Offline");
    setNotice("error", "Unable to connect to the server. Please check whether the backend is running.");
    updateInputState();

    if (!silent) {
      showToast("Unable to connect to the server. Please check whether the backend is running.", "error", {
        label: "Retry",
        onClick: () => checkReady(),
      });
    }
  }
}

function setUploading(isUploading) {
  els.uploadBtn.disabled = isUploading;
  els.uploadBtn.innerHTML = isUploading
    ? '<span class="spinner"></span><span>Reading resume...</span>'
    : uploadBtnDefault;
}

async function handleFile(file) {
  if (!file) return;

  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    showToast("Only PDF files are allowed.", "error");
    return;
  }

  if (file.size === 0) {
    showToast("That file is empty. Please choose another PDF.", "error");
    return;
  }

  if (file.size > MAX_RESUME_BYTES) {
    showToast("Resume is too large. The maximum size is 10 MB.", "error");
    return;
  }

  setUploading(true);
  setStatus("loading", "Reading resume...", "Parsing...");
  setNotice("", "The assistant is reading the new resume. This can take a few moments...");

  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/resume", { method: "POST", body: formData });
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }

    if (!response.ok) {
      if (response.status === 413) {
        throw new Error("Resume is too large. The maximum size is 10 MB.");
      }
      if (response.status === 400) {
        throw new Error("That PDF couldn't be read. Please upload a valid PDF resume.");
      }
      throw new Error("We couldn't process this resume. Please upload a valid PDF and try again.");
    }

    state.uploaded = true;
    state.ready = Boolean(data.ready);
    state.filename = data.filename || file.name;

    clearChat();
    renderResumeState();
    showToast("Resume loaded successfully. You can now start asking questions.", "success");
    els.questionInput.focus();
  } catch (error) {
    if (state.ready) {
      renderResumeState();
    } else {
      els.resumeFilename.textContent = file.name;
      setStatus("error", "Upload failed", "Not ready");
      setNotice("error", "We couldn't process this resume. Please upload a valid PDF and try again.");
      updateInputState();
    }
    showToast(error.message || "Resume upload failed.", "error");
  } finally {
    setUploading(false);
    els.fileInput.value = "";
  }
}

function filenameFromDisposition(header) {
  if (!header) return null;
  let match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (match) {
    try {
      return decodeURIComponent(match[1].replace(/["']/g, ""));
    } catch (error) {
      return match[1];
    }
  }
  match = header.match(/filename="?([^";]+)"?/i);
  return match ? match[1] : null;
}

async function downloadResume() {
  els.downloadBtn.disabled = true;
  try {
    const response = await fetch("/resume", { cache: "no-store" });
    if (!response.ok) {
      if (response.status === 404) throw new Error("No resume uploaded yet.");
      throw new Error("Could not download the resume. Please try again.");
    }

    const blob = await response.blob();
    const filename = filenameFromDisposition(response.headers.get("content-disposition")) || state.filename || "My_Resume.pdf";
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    showToast(error.message || "Could not download the resume.", "error");
  } finally {
    els.downloadBtn.disabled = false;
  }
}

function scrollToBottom() {
  els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
}

function hideWelcome() {
  els.welcome.hidden = true;
}

function appendUserMessage(text) {
  const row = document.createElement("div");
  row.className = "message user";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;

  row.appendChild(bubble);
  els.messages.appendChild(row);
  hideWelcome();
  scrollToBottom();
}

function appendAssistantMessage(text) {
  const row = document.createElement("div");
  row.className = "message assistant";

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.innerHTML = BOT_SVG;

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = renderMarkdown(text);

  row.append(avatar, bubble);
  els.messages.appendChild(row);
  hideWelcome();
  scrollToBottom();
}

function appendTyping() {
  const row = document.createElement("div");
  row.className = "message assistant";

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.innerHTML = BOT_SVG;

  const bubble = document.createElement("div");
  bubble.className = "bubble typing-bubble";
  bubble.innerHTML = "<span></span><span></span><span></span>";
  bubble.setAttribute("aria-label", "Assistant is typing");

  row.append(avatar, bubble);
  els.messages.appendChild(row);
  scrollToBottom();
  return row;
}

function appendErrorMessage(message, question) {
  const row = document.createElement("div");
  row.className = "message assistant";

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.innerHTML = BOT_SVG;

  const bubble = document.createElement("div");
  bubble.className = "bubble error-bubble";

  const text = document.createElement("p");
  text.textContent = message;
  bubble.appendChild(text);

  if (question) {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "retry-btn";
    retry.textContent = "Try again";
    retry.addEventListener("click", () => {
      row.remove();
      sendQuestion(question);
    });
    bubble.appendChild(retry);
  }

  row.append(avatar, bubble);
  els.messages.appendChild(row);
  scrollToBottom();
}

async function sendQuestion(rawQuestion) {
  const question = String(rawQuestion || "").trim();
  if (!question) return;

  if (!state.ready) {
    showToast("Upload a resume before asking questions.", "info");
    return;
  }

  if (state.busy) return;

  state.busy = true;
  updateInputState();

  const controller = new AbortController();
  state.chatAbort = controller;

  appendUserMessage(question);
  els.questionInput.value = "";
  autoResizeInput();
  const typing = appendTyping();

  try {
    const response = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal: controller.signal,
    });

    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }

    if (!response.ok) {
      if (response.status === 502) {
        throw new Error("The assistant couldn't answer that. Please try again.");
      }
      throw new Error("Something went wrong while contacting the assistant.");
    }

    if (!data.answer) {
      throw new Error("The assistant returned an empty answer.");
    }

    typing.remove();
    appendAssistantMessage(data.answer);
  } catch (error) {
    if (error.name === "AbortError") return;
    typing.remove();
    appendErrorMessage(error.message || "Unable to get a response. Please try again.", question);
    if (error instanceof TypeError) {
      showToast("Unable to connect to the server. Please check whether the backend is running.", "error");
    }
  } finally {
    if (state.chatAbort === controller) {
      state.chatAbort = null;
      state.busy = false;
      updateInputState();
      els.questionInput.focus();
    }
  }
}

function clearChat() {
  if (state.chatAbort) {
    state.chatAbort.abort();
    state.chatAbort = null;
  }
  state.busy = false;
  els.messages.innerHTML = "";
  els.welcome.hidden = false;
  els.chatScroll.scrollTop = 0;
  updateInputState();
}

function autoResizeInput() {
  els.questionInput.style.height = "auto";
  els.questionInput.style.height = `${Math.min(els.questionInput.scrollHeight, 140)}px`;
}

function openMenu() {
  document.body.classList.add("menu-open");
}

function closeMenu() {
  document.body.classList.remove("menu-open");
}

function bindEvents() {
  els.uploadBtn.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", () => handleFile(els.fileInput.files[0]));

  ["dragenter", "dragover"].forEach((eventName) => {
    els.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      els.dropzone.classList.add("is-dragging");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    els.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      els.dropzone.classList.remove("is-dragging");
    });
  });

  els.dropzone.addEventListener("drop", (event) => {
    const file = event.dataTransfer.files[0];
    handleFile(file);
  });

  els.downloadBtn.addEventListener("click", downloadResume);

  els.newChatBtn.addEventListener("click", () => {
    clearChat();
    closeMenu();
    showToast("Started a new chat. Your resume is still loaded.", "info");
  });

  els.themeToggle.addEventListener("click", () => {
    const current = document.documentElement.dataset.theme;
    applyTheme(current === "dark" ? "light" : "dark");
  });

  els.clearChatBtn.addEventListener("click", () => {
    clearChat();
    closeMenu();
    showToast("Conversation cleared. Your resume is still loaded.", "info");
  });

  els.chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendQuestion(els.questionInput.value);
  });

  els.questionInput.addEventListener("input", autoResizeInput);
  els.questionInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      els.chatForm.requestSubmit();
    }
  });

  document.getElementById("chips").addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip || chip.disabled) return;
    sendQuestion(chip.dataset.question);
  });

  els.menuBtn.addEventListener("click", openMenu);
  els.overlay.addEventListener("click", closeMenu);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
}

initTheme();
bindEvents();
renderResumeState();
updateInputState();
checkReady();
