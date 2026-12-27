'use strict';
// display a toast
let toastQueue = [];
const maxToastQueueLen = 3; // maximum size of the toastQueue
const toastDisplayDuration = 2500;
const toastTransitionDuration = 300;
let currentToast = null;
let toastHideTimer = null;
let toastAdvanceTimer = null;

function initializeToastCloseButtons() {
  document.querySelectorAll(".toast").forEach(addToastClose);
}

function addToastClose(toast) {
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "toast-close";
    closeButton.setAttribute("aria-label", "Dismiss notification");
    closeButton.innerHTML = "&times;";
    closeButton.addEventListener("click", dismissCurrentToast);
    closeButton.dataset.noTooltip = "";
    toast.appendChild(closeButton);
}

function displayToast(id) {
  toastQueue.push(id);

  if (toastQueue.length > maxToastQueueLen) {
    toastQueue.splice(maxToastQueueLen);
  }

  if (toastQueue.length === 1) {
    showNextToast();
  }
}

function showNextToast() {
  if (!toastQueue.length) return;

  const entry = toastQueue[0];
  const toast = typeof entry === "string" ? document.getElementById(entry) : entry;
  if (!toast) {
    toastQueue.shift();
    showNextToast();
    return;
  }

  if (toast.dataset.transient) {
    (document.querySelector("dialog[open]") || document.body).append(toast);
    toast.getBoundingClientRect();
  }
  currentToast = toast;
  const displayDuration = Number(toast.dataset.duration) || toastDisplayDuration;
  toast.style.setProperty("--toast-duration", `${displayDuration}ms`);
  requestAnimationFrame(() => toast.classList.add("show"));

  toastHideTimer = setTimeout(dismissCurrentToast, displayDuration);
}

function dismissCurrentToast() {
  if (!currentToast) return;

  clearTimeout(toastHideTimer);
  clearTimeout(toastAdvanceTimer);
  currentToast.classList.remove("show");

  toastAdvanceTimer = setTimeout(() => {
    toastQueue.shift();
    if (currentToast.dataset.transient) currentToast.remove();
    currentToast = null;
    showNextToast();
  }, toastTransitionDuration);
}


function notifyEditor(text, error = false) {
  if (!text || toastQueue.some(item => item.dataset?.transient === text)) return;
  const toast = document.createElement("div");
  toast.className = "toast " + (error ? "red" : "green");
  toast.setAttribute("role", error ? "alert" : "status");
  toast.dataset.transient = text;
  if (error) toast.dataset.duration = "5000";
  toast.textContent = text;
  addToastClose(toast);
  displayToast(toast);
}
