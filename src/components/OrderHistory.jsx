import React, { useState } from 'react';
import { StatusChip } from '../ui.jsx';
import { rupee, fmtDateTime, plain } from '../lib/utils.js';
import { t } from '../i18n/index.js';

/* Old orders: who ordered what, when — newest first, with search (name, mobile, order no., dish, shop) */
export default function OrderHistory({ orders, showRest, extra }) {
  const [q, setQ] = useState('');
  const [n, setN] = useState(20);
  if (!orders) return <p className="muted small">{t('Loading…')}</p>;
  const k = q.trim().toLowerCase();
  const hit = (o) => !k || [o.code, o.customerName, o.customerPhone, o.restaurantName, ...(o.items || []).map((x) => x.name)].some((v) => String(v || '').toLowerCase().includes(k));
  const list = orders.filter(hit).sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0));
  return (
    <div className="order-history">
      <input className="input" type="search" placeholder={t('Search name, mobile, order no. or dish')} value={q} onChange={(e) => { setQ(e.target.value); setN(20); }} />
      <p className="tiny muted">{`${list.length} ${t('orders')}`}</p>
      {list.slice(0, n).map((o) => (
        <div key={o.id} className="past-row">
          <div className="grow">
            <b>#{o.code}</b> <StatusChip s={o.status} />
            <small className="muted" data-notr="">{fmtDateTime(o.createdMs)}{showRest && o.restaurantName ? ` · ${o.restaurantName}` : ''}</small>
            <small data-notr="">{`${o.customerName || t('Customer')}${o.customerPhone ? ` · ${plain(o.customerPhone)}` : ''}`}</small>
            <small className="muted" data-notr="">{(o.items || []).map((x) => `${x.qty}× ${x.name}`).join(', ')}</small>
          </div>
          <b>{rupee(o.total)}</b>
          {extra && extra(o)}
        </div>
      ))}
      {list.length > n && <button className="btn ghost small block" onClick={() => setN(n + 50)}>{t('Show more')}</button>}
    </div>
  );
}
