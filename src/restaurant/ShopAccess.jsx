import React, { useState } from 'react';
import { Icon, useToast } from '../ui.jsx';
import { useApp } from '../App.jsx';
import { bulk, patch, parseMails, mailOps, emailKey, SUPER_EMAILS } from '../lib/fb.js';
import { PAY_WAYS } from '../admin/RestTools.jsx';
import { t } from '../i18n/index.js';

/* Restaurant → Shop: payment ways the shop accepts.
   payOffShop = the shop's own switches; payOff = switched off by FoodGaon admin (locked here). */
export function ShopPayWays({ rest }) {
  const { config } = useApp();
  const toast = useToast();
  const adminOff = rest.payOff || {};
  const globalOff = { upi_live: config.upiLiveEnabled === false, upi_now: config.upiNowEnabled === false, upi_rider: config.upiEnabled === false, cod: config.codEnabled === false, online: !config.gatewayEnabled };
  const locked = (k) => !!(adminOff[k] || globalOff[k]);
  const ways = PAY_WAYS.filter(([k]) => k !== 'online' || rest.onlinePay);
  const [on, setOn] = useState(() => Object.fromEntries(PAY_WAYS.map(([k]) => [k, !rest.payOffShop?.[k]])));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!ways.some(([k]) => on[k] && !locked(k))) { toast(t('Keep at least one payment way on'), 'err'); return; }
    setBusy(true);
    try { await patch('restaurants', rest.id, { payOffShop: Object.fromEntries(PAY_WAYS.map(([k]) => [k, !on[k]])) }); toast(t('Saved')); }
    catch { toast(t('Could not save'), 'err'); }
    setBusy(false);
  };
  return (
    <div className="card">
      <h4><Icon name="wallet" size={18} /> {t('Payment ways for your customers')}</h4>
      {ways.map(([k, l]) => (
        <label key={k} className="check-row">
          <input type="checkbox" disabled={locked(k)} checked={!locked(k) && !!on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} /> {t(l)}
          {locked(k) && <small className="muted"> · {t('off by FoodGaon')}</small>}
        </label>
      ))}
      {k_cod(rest) && <p className="tiny muted">{t('Cash on delivery is paused because FoodGaon dues are pending.')}</p>}
      <p className="tiny muted">{t('Switch off a way you do not want to take. A way switched off by FoodGaon cannot be switched on here.')}</p>
      <button className="btn primary block" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Save')}</button>
    </div>
  );
}
const k_cod = (rest) => !!rest.codBlocked;

/* Restaurant → Shop: up to 3 Gmail IDs that open this restaurant panel (one box each) */
export function ShopLoginMails({ rest }) {
  const { user, staff, phone } = useApp();
  const toast = useToast();
  const old = [...new Set([...(rest.ownerEmails || []), ...(rest.ownerEmail ? [rest.ownerEmail] : [])].map(emailKey).filter(Boolean))];
  const [box, setBox] = useState(() => [0, 1, 2].map((i) => old[i] || ''));
  const [busy, setBusy] = useState(false);
  const me = emailKey(user?.email);
  // typing "@" fills "gmail.com" at once; it can be erased or changed like normal text
  const type = (i, v) => {
    const prev = box[i];
    const val = v.length > prev.length && v.endsWith('@') && v.indexOf('@') === v.length - 1 ? v + 'gmail.com' : v;
    setBox(box.map((x, j) => (j === i ? val.replace(/\s/g, '') : x)));
  };
  const clear = (i) => setBox(box.map((x, j) => (j === i ? '' : x)));
  const save = async () => {
    const mails = parseMails(box.filter(Boolean).join(','));
    if (!mails) { toast(t('Enter a full Gmail ID, e.g. name@gmail.com'), 'err'); return; }
    if (mails.some((m) => SUPER_EMAILS.includes(m))) { toast(t('This Gmail ID cannot be used for a shop'), 'err'); return; }
    if (me && old.includes(me) && !mails.includes(me) && !window.confirm(t('You are logged in with this Gmail ID. If you remove it, you will be logged out of the shop panel. Continue?'))) return;
    const ph = phone || staff?.phone || (rest.ownerPhone ? '+91' + rest.ownerPhone : '');
    if (!ph) { toast(t('Shop mobile number is missing'), 'err'); return; }
    setBusy(true);
    try {
      await bulk([...mailOps(old, mails, { phone: ph, restId: rest.id, kind: 'owner' }), ['update', 'restaurants', rest.id, { ownerEmails: mails }]]);
      setBox([0, 1, 2].map((i) => mails[i] || ''));
      toast(t('Saved'));
    } catch (e) { console.warn(e); toast(t('Could not save. This Gmail ID may already be linked to another shop.'), 'err'); }
    setBusy(false);
  };
  return (
    <div className="card">
      <h4><Icon name="user" size={18} /> {t('Login Gmail IDs (up to 3)')}</h4>
      <p className="tiny muted">{t('Anyone logging in with these Gmail IDs opens this restaurant panel.')}</p>
      {box.map((v, i) => (
        <div key={i} className="row gap" style={{ alignItems: 'center', marginBottom: 8 }}>
          <b className="muted" style={{ width: 18 }}>{i + 1}.</b>
          <input className="input grow" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-notr=""
            placeholder={i ? 'manager@gmail.com' : 'owner@gmail.com'} value={v} onChange={(e) => type(i, e.target.value)} />
          {v && <button type="button" className="icon-btn" aria-label={t('Remove')} onClick={() => clear(i)}><Icon name="trash" size={16} /></button>}
        </div>
      ))}
      <button className="btn primary block" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Save Gmail IDs')}</button>
    </div>
  );
}
