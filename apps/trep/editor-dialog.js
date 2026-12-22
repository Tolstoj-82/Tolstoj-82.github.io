'use strict';

// Both editors supply their own dialog and button styles.
function dialogIcon(path) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(icon.namespaceURI, 'path');
  shape.setAttribute('d', path);
  icon.append(shape);
  return icon;
}

function editorDialog(title, message, action, alternative, saveToRom) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirmation-dialog editor-dialog';
    dialog.innerHTML = '<b></b><p></p><div class="button-group buttons"><button type="button" class="secondary" autofocus>Cancel</button><button type="button" class="primary"></button></div>';
    dialog.setAttribute('aria-label', title);
    dialog.querySelector('b').textContent = title;
    const description = dialog.querySelector('p');
    description.textContent = message;
    description.style.overflowWrap = 'anywhere';
    const [cancel, accept] = dialog.querySelectorAll('button');
    accept.textContent = action || 'OK';
    if (alternative) {
      dialog.prepend(dialogIcon('M9 17V5l12-3v13M9 9l12-3M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0'));
      description.id = 'unsaved-description';
      dialog.setAttribute('aria-describedby', description.id);
      dialog.classList.add('unsaved-dialog');
      cancel.textContent = 'Keep editing';
      const discard = document.createElement('button');
      discard.type = 'button';
      discard.textContent = alternative;
      cancel.prepend(dialogIcon('M10 5 3 12l7 7M3 12h11a6 6 0 0 1 6 6'));
      discard.prepend(dialogIcon('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'));
      accept.prepend(dialogIcon(saveToRom
        ? 'M4 3h13l3 3v15H4zM8 3v7h8V3M8 21v-7h8v7'
        : 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'));
      discard.onclick = () => dialog.close('discard');
      accept.before(discard);
    }
    if (!action) cancel.remove();
    cancel.onclick = () => dialog.close();
    accept.onclick = () => dialog.close('accepted');
    dialog.onkeydown = event => event.stopPropagation();
    dialog.onclose = () => {
      dialog.remove();
      resolve(alternative ? dialog.returnValue : dialog.returnValue === 'accepted');
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
