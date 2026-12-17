/**
 * Behavior for the ADAPT page frame around each mock-up: the Share dialog, and
 * a short notice for the parts of ADAPT that a mock-up does not include.
 */
const $ = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;

const dialog = $<HTMLDialogElement>('#share-dialog');
const link = $<HTMLInputElement>('#share-link');
const status = $('#share-status');

export function openShare() {
  link.value = location.href;
  status.textContent = '';
  dialog.showModal();
  $('#share-title').focus();
}
$('#share').addEventListener('click', openShare);
$('#share-close').addEventListener('click', () => dialog.close());
$('#share-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link.value);
    status.textContent = 'Link copied.';
  } catch {
    link.select();
    status.textContent = 'Press Ctrl+C or Command+C to copy the selected link.';
  }
});

const notice = $('#outside-notice');
let hideNotice = 0;
document.querySelectorAll('[data-outside]').forEach((control) =>
  control.addEventListener('click', () => {
    notice.textContent = 'This mock-up includes only the report.';
    clearTimeout(hideNotice);
    hideNotice = window.setTimeout(() => (notice.textContent = ''), 6000);
  }),
);
