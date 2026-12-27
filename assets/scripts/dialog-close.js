// Use the same dismissal path as Escape, including unsaved-change checks.
(() => {
  const existing = '.dialog-dismiss,.modal-close-button,.modal-close,.rom-close,#fx-close,' +
    'button[aria-label^="Close"],button[aria-label^="Schlie\u00dfen"],.preview-header button[id^="close"]';
  function prepare(dialog) {
    if (!(dialog instanceof HTMLDialogElement) ||
        dialog.matches('[data-no-close],[closedby="none"]') ||
        dialog.querySelector(existing)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dialog-dismiss';
    button.dataset.noTooltip = '';
    button.setAttribute('aria-label', document.documentElement.lang === 'de' ? 'Schlie\u00dfen' : 'Close');
    button.innerHTML = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    button.onclick = () => {
      if (dialog.requestClose) dialog.requestClose();
      else if (dialog.dispatchEvent(new Event('cancel', {cancelable:true}))) dialog.close();
    };
    dialog.append(button);
  }
  document.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') prepare(event.target);
  }, true);
  document.querySelectorAll('dialog[open]').forEach(prepare);
  new MutationObserver(() => {
    document.querySelectorAll('dialog > .dialog-dismiss').forEach(button => {
      const label = document.documentElement.lang === 'de' ? 'Schlie\u00dfen' : 'Close';
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    });
  }).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
})();
