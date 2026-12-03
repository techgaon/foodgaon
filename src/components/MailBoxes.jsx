import React from 'react';
import { Icon } from '../ui.jsx';
import { t } from '../i18n/index.js';

/** ['a@x', 'b@y'] → always 3 boxes */
export const toBoxes = (list) => [0, 1, 2].map((i) => (list || [])[i] || '');

/* 1. 2. 3. Gmail boxes — typing "@" fills "gmail.com" at once (can be erased); bin clears a box */
export default function MailBoxes({ value, onChange, placeholder = 'name@gmail.com' }) {
  const box = toBoxes(value);
  const type = (i, v) => {
    const prev = box[i];
    const val = v.length > prev.length && v.endsWith('@') && v.indexOf('@') === v.length - 1 ? v + 'gmail.com' : v;
    onChange(box.map((x, j) => (j === i ? val.replace(/\s/g, '') : x)));
  };
  return (
    <div className="mail-boxes">
      {box.map((v, i) => (
        <div key={i} className="row gap" style={{ alignItems: 'center', marginBottom: 8 }}>
          <b className="muted" style={{ width: 18 }}>{i + 1}.</b>
          <input className="input grow" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" data-notr=""
            placeholder={placeholder} value={v} onChange={(e) => type(i, e.target.value)} />
          {v && <button type="button" className="icon-btn" aria-label={t('Remove')} onClick={() => onChange(box.map((x, j) => (j === i ? '' : x)))}><Icon name="trash" size={16} /></button>}
        </div>
      ))}
    </div>
  );
}
