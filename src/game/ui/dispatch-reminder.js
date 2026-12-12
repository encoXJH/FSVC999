import { DISPATCH_TEXT as TEXT } from '../data/text.js';
import { TRADES } from '../data/trades.js';

export function createDispatchReminder(onLocate, onDismiss) {
  const el = document.createElement('section');
  el.id = 'dispatch-reminder';
  el.hidden = true;
  el.setAttribute('aria-label', TEXT.reminderTitle);
  const label = document.createElement('strong');
  label.textContent = TEXT.reminderTitle;
  const message = document.createElement('span');
  message.className = 'dispatch-reminder-message';
  message.setAttribute('role', 'status');
  const actions = document.createElement('div');
  actions.className = 'dispatch-reminder-actions';
  const locate = document.createElement('button');
  locate.type = 'button';
  locate.textContent = TEXT.locate;
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = TEXT.dismissReminder;
  actions.append(locate, dismiss);
  el.append(label, message, actions);
  let current = null;
  locate.addEventListener('click', () => { if (current) onLocate(current); });
  dismiss.addEventListener('click', () => { if (current) onDismiss(current); });

  function update(reminder) {
    current = reminder;
    if (el.hidden !== !reminder) el.hidden = !reminder;
    if (!reminder) return;
    const { id, trade, faces, have, pending, missing } = reminder;
    const unit = trade === 'crane' ? TEXT.craneUnit : TEXT.crewUnit;
    const detail = (pending > 0 ? TEXT.reminderDetailPending : TEXT.reminderDetail)
      .replace('{facesLabel}', trade === 'crane' ? TEXT.reminderFaces.crane : TEXT.reminderFaces.crew)
      .replace('{faces}', faces).replace('{have}', have).replace('{pending}', pending)
      .replaceAll('{unit}', unit);
    const text = TEXT.reminderMessage.replace('{phase}', TEXT.reminderPhases[id] || '')
      .replace('{trade}', TRADES[trade].name).replace('{missing}', missing)
      .replace('{detail}', detail).replaceAll('{unit}', unit);
    if (message.textContent !== text) message.textContent = text;
  }
  return { el, update };
}
