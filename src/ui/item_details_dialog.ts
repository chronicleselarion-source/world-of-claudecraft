import '../styles/item_details_dialog.css';
import { getLanguage } from './i18n';
import { dismissInstalledPrompt, installPromptDialog } from './prompt_dialog';

/** A stable, scrollable card for touch players, separate from drag/hover. */
export function itemDetailsLabel(): string {
  return getLanguage() === 'ru_RU' ? 'Характеристики' : 'Item details';
}

export function openItemDetailsDialog(html: string, opener: HTMLElement): void {
  const stack = document.getElementById('prompt-stack');
  const inertRoot = opener.closest<HTMLElement>('.window');
  if (!stack || !inertRoot) return;
  const previous = document.getElementById('item-details-dialog');
  if (previous) dismissInstalledPrompt(previous);
  const root = document.createElement('div');
  root.id = 'item-details-dialog';
  root.className = 'prompt panel item-details-dialog';
  root.dataset.owner = inertRoot.id;
  const label = document.createElement('strong');
  label.className = 'prompt-text';
  label.textContent = itemDetailsLabel();
  const body = document.createElement('div');
  body.className = 'item-details-body';
  body.tabIndex = 0;
  // Only the shared, already escaped item tooltip painter supplies this markup.
  body.innerHTML = html;
  const actions = document.createElement('div');
  actions.className = 'prompt-actions';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn';
  close.textContent = getLanguage() === 'ru_RU' ? 'Закрыть' : 'Close';
  actions.appendChild(close);
  root.append(label, body, actions);
  stack.appendChild(root);
  const handle = installPromptDialog(root, opener, () => root.remove(), {
    inertRoot,
    idPrefix: 'item-details-dialog-title',
  });
  // Stop pointer gestures on the read-only card from reaching the world/HUD.
  for (const event of ['pointerdown', 'pointerup', 'click'] as const) {
    root.addEventListener(event, (e) => e.stopPropagation());
  }
  close.addEventListener('click', handle.dismissAndReturn);
  close.focus({ preventScroll: true });
}

export function closeItemDetailsDialogForOwner(owner: HTMLElement): void {
  const dialog = document.getElementById('item-details-dialog');
  if (dialog && owner.inert && dialog.dataset.owner === owner.id) dismissInstalledPrompt(dialog);
}
