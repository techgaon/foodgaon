import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { patch } from '../lib/fb.js';
import QRCode from 'qrcode';
import { upiPay, isNative, saveImage } from '../lib/native.js';
import { directUpiLink, upiClaim } from '../lib/directUpi.js';
import { rupee, LS } from '../lib/utils.js';
import { UpiAppStrip } from '../components/Pay.jsx';

/* web (phone browser): open one chosen UPI app directly — some apps (PhonePe) do not show in the phone's general list */
const WEB_APPS = [
  ['com.phonepe.app', 'PhonePe'], ['com.google.android.apps.nbu.paisa.user', 'Google Pay'], ['net.one97.paytm', 'Paytm'],
  ['com.dreamplug.androidapp', 'CRED'], ['in.org.npci.upiapp', 'BHIM'],
];
const isAndroidWeb = !isNative && /Android/i.test(navigator.userAgent || '');
const appIntent = (link, pkg) => `intent://pay?${link.split('?')[1]}#Intent;scheme=upi;package=${pkg};end`;

export default function PayDirect({ order, merchant, onDone, onClose, autoOpen = false }) {
  const [state, setState] = useState('ready');
  const [message, setMessage] = useState('');
  useEffect(() => { if (state !== 'sent') return; const timer = setTimeout(() => onDone(order.id), 1200); return () => clearTimeout(timer); }, [state]);
  const saving = useRef(false);
  const launched = useRef(false);
  const hidden = useRef(false);
  const autoStarted = useRef(false);
  useEffect(() => { if (autoOpen && !autoStarted.current) { autoStarted.current = true; pay(); } }, []); // eslint-disable-line
  const result = useRef({ status: 'CUSTOMER_CONFIRMED' });
  const [utr, setUtr] = useState('');
  // back from the UPI app → place the order by itself after a short countdown (customer can stop it if payment failed)
  const [auto, setAuto] = useState(0);
  useEffect(() => {
    if (auto <= 0 || state !== 'confirm') return undefined;
    const tm = setTimeout(() => { if (auto === 1) submit({ ...result.current, status: result.current.status === 'WEB' ? 'CUSTOMER_RETURNED' : result.current.status, utr }); setAuto(auto - 1); }, 1000);
    return () => clearTimeout(tm);
  }, [auto, state]); // eslint-disable-line
  const link = directUpiLink(merchant, order.amount, order.id);
  useEffect(() => {
    const returned = () => {
      if (document.hidden) { if (launched.current) hidden.current = true; return; }
      if (!isNative && launched.current && hidden.current) { launched.current = false; setState('confirm'); setAuto(5); }
    };
    document.addEventListener('visibilitychange', returned);
    return () => document.removeEventListener('visibilitychange', returned);
  }, []);
  const submit = async (reply) => {
    if (saving.current) return;
    saving.current = true; setMessage(''); setState('saving');
    try {
      // This is a customer claim only. The restaurant is the only client allowed to mark paid.
      await patch('orders', order.id, { status: 'placed', 'timeline.placed': Date.now(), claimMs: Date.now(), ...upiClaim(reply) });
      setState('sent');
    } catch { saving.current = false; setState('confirm'); setMessage('ऑर्डर भेजा नहीं गया। इंटरनेट जाँचकर दोबारा पुष्टि करें।'); }
  };
  const [tries, setTries] = useState(0);
  const [pkg, setPkg] = useState(() => LS.get('pp_upi_pkg', ''));
  const pay = async (variant = 'amount', app = pkg) => {
    launched.current = true; hidden.current = false; setState('waiting'); setMessage('');
    setTries((n) => n + 1);
    if (variant === 'plain') { try { await navigator.clipboard.writeText(order.amount.toFixed(2)); } catch { /* ignore */ } }
    const url = variant === 'plain' ? directUpiLink(merchant, order.amount, order.id, 'plain') : link;
    let reply;
    if (isAndroidWeb && app) { location.href = appIntent(url, app); reply = { ok: true, status: 'WEB' }; } // open that exact app
    else reply = await upiPay(url, isNative ? app : ''); // chosen app, or the phone's UPI list
    result.current = reply;
    if (reply.status === 'SUCCESS') { await submit(reply); return; }
    if (reply.status === 'WEB') { result.current = { status: 'CUSTOMER_CONFIRMED' }; setState('confirm'); return; }
    setState('confirm');
    if (['SUBMITTED', 'UNKNOWN', 'PENDING'].includes(reply.status)) setAuto(5); // app did not say failed → place by itself
    setMessage(reply.status === 'NOAPP' ? 'UPI ऐप नहीं खुला। फ़ोन में UPI ऐप उपलब्ध होना चाहिए।' : `UPI स्थिति: ${reply.status}। पहले अपने UPI ऐप में रकम कटने की स्थिति जाँचें। भुगतान नहीं हुआ हो तो नीचे के दूसरे तरीके आज़माएँ।`);
  };
  const saveQr = async () => {
    try {
      const png = await QRCode.toDataURL(directUpiLink(merchant, order.amount, order.id), { width: 640, margin: 2, errorCorrectionLevel: 'M' });
      const ok = await saveImage(png, `FoodGaon-${order.id.slice(-6)}.png`);
      setMessage(ok ? 'QR गैलरी में सेव हो गया (Pictures/FoodGaon)। अब PhonePe/GPay/Paytm खोलें → Scan QR → गैलरी आइकॉन → यह QR चुनें → भुगतान करें, फिर यहाँ लौटकर "मैंने भुगतान किया" दबाएँ।' : 'QR सेव नहीं हुआ।');
      setState('confirm');
    } catch { setMessage('QR नहीं बन पाया।'); }
  };
  const cancel = async () => { if (saving.current) return; try { await patch('orders', order.id, { status: 'payment_failed' }); onClose(); } catch { setMessage('इंटरनेट जाँचें। ऑर्डर बंद नहीं हुआ।'); } };
  return createPortal(<div className="paywait direct-pay" data-notr=""><div className="pw-card" role="dialog" aria-label="Direct Merchant UPI">
    <h3>Pay via UPI Live</h3><p className="pw-amt">{rupee(order.amount)}</p>
    <p>{merchant.name}</p><p className="tiny muted">{merchant.vpa}</p>
    {['waiting', 'saving'].includes(state) && <><div className="pw-spin"><span className="pw-ring" /><span className="pw-ring r2" /><b>₹</b></div><h4>{state === 'saving' ? 'Processing…' : 'UPI ऐप में भुगतान पूरा करें'}</h4></>}
    {message && <p role="status" className="small">{message}</p>}
    {state === 'sent' ? <><div className="pw-icon" style={{ color: '#168447', background: '#e7f8ec' }}>✓</div><h3>ऑर्डर भेज दिया गया</h3><p>भुगतान मिलने की पुष्टि रेस्टोरेंट करेगा।</p><button className="btn green block" onClick={() => onDone(order.id)}>ऑर्डर देखें</button></> : <>
      <p className="small muted">रकम सीधे रेस्टोरेंट को जाएगी। बैंक/बिजनेस ऐप से मिलान के बाद भुगतान की पुष्टि होगी।</p>
      {state === 'ready' && <>
        {isNative && <><p className="small"><b>UPI ऐप चुनें (PhonePe, Paytm, GPay…)</b></p><UpiAppStrip value={pkg} onChange={(p) => { setPkg(p); pay('amount', p); }} /></>}
        {isAndroidWeb && <><p className="small"><b>UPI ऐप चुनें</b></p><div className="upi-strip">{WEB_APPS.map(([p, l]) => <button key={p} type="button" className={'btn ghost small' + (pkg === p ? ' on' : '')} onClick={() => { LS.set('pp_upi_pkg', p); setPkg(p); pay('amount', p); }}>{l}</button>)}</div></>}
        <button className="btn primary block lg" onClick={() => pay('amount', '')}>{(isNative || isAndroidWeb) ? 'फ़ोन की UPI ऐप सूची से भुगतान करें' : 'UPI ऐप चुनें और भुगतान करें'}</button>
      </>}
      {state === 'waiting' && !isNative && <button className="btn ghost block" onClick={() => setState('confirm')}>UPI ऐप से वापस आ गए</button>}
      {state === 'confirm' && auto > 0 && <div className="alert alert-green"><b>{auto} सेकंड में ऑर्डर अपने-आप भेजा जा रहा है…</b><button className="btn ghost small block" onClick={() => setAuto(0)}>रुकें — भुगतान नहीं हुआ</button></div>}
      {state === 'confirm' && <><input className="input" aria-label="UTR" placeholder="UTR / Approval Ref (यदि उपलब्ध हो)" value={utr} maxLength={100} onChange={e => setUtr(e.target.value)} /><button className="btn green block lg" onClick={() => submit({ ...result.current, status: 'CUSTOMER_CONFIRMED', approvalRef: utr.trim() || result.current.approvalRef || '' })}>मैंने भुगतान किया — ऑर्डर भेजें</button><p className="tiny muted">रकम कट गई हो तो दोबारा भुगतान न करें।</p><button className="btn ghost block" onClick={() => pay()}>भुगतान ऐप फिर खोलें</button>
        <div className="pd-alt"><b>भुगतान नहीं हो रहा? ये तरीके आज़माएँ:</b>
          <button className="btn ghost block" onClick={() => pay('plain')}>① रकम ख़ुद भरकर भुगतान ({rupee(order.amount)} कॉपी हो जाएगा)</button>
          <button className="btn ghost block" onClick={saveQr}>② QR गैलरी में सेव करें → UPI ऐप में स्कैन करें</button>
        </div></>}
      {state !== 'saving' && <button className="btn ghost block" onClick={cancel}>अभी ऑर्डर न भेजें</button>}
    </>}
  </div></div>, document.body);
}
