import React from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider, DatePicker} from 'antd';
import dayjs from 'dayjs';

const theme = {token: {colorPrimary: '#00474f', borderRadius: 6}};
// Keep the form controls authoritative for validation, keyboard entry and resets.
const dialog = document.createElement('dialog');
dialog.className = 'rental-calendar';
dialog.setAttribute('closedby','any');
dialog.setAttribute('aria-label','Choose a date');
const mount = document.createElement('div');
const cancel = document.createElement('button');
cancel.type = 'button';
cancel.textContent = 'Close calendar';
cancel.onclick = () => dialog.close();
dialog.append(mount, cancel);
document.body.append(dialog);
const root = createRoot(mount);
dialog.addEventListener('close', () => root.render(null));
document.addEventListener('click', event => {
  const field = event.target;
  if (!(field instanceof HTMLInputElement) || field.type !== 'date' || field.disabled || field.readOnly) return;
  event.preventDefault();
  dialog.showModal();
  root.render(<ConfigProvider theme={theme}><DatePicker open autoFocus inputReadOnly
    aria-label="Choose a date" format="YYYY-MM-DD" allowClear={!field.required}
    value={field.value ? dayjs(field.value) : null}
    minDate={field.min ? dayjs(field.min) : undefined} maxDate={field.max ? dayjs(field.max) : undefined}
    getPopupContainer={() => mount}
    onChange={date => {
      field.value = date ? date.format('YYYY-MM-DD') : '';
      field.dispatchEvent(new Event('input', {bubbles:true}));
      field.dispatchEvent(new Event('change', {bubbles:true}));
      dialog.close();
    }}/></ConfigProvider>);
});
