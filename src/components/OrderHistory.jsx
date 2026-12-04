import React, { useState } from 'react';
import { StatusChip, Sheet } from '../ui.jsx';
import { OrderCard } from '../restaurant/RestaurantApp.jsx';
import { rupee, fmtDateTime, plain } from '../lib/utils.js';
import { t } from '../i18n/index.js';

/* Old orders: who ordered what, when — newest first, with search (name, mobile, order no., dish, shop) */
/* tap a row → the full order (bill, address, payment, timeline) opens in a sheet */
export default function OrderHistory({ orders, showRest, extra, admin }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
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
        <div key={o.id} className="past-row" role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setOpen(o)} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(o); }}>
          <div className="grow">
            <b>#{o.code}</b> <StatusChip s={o.status} />
            <small className="muted" data-notr="">{fmtDateTime(o.createdMs)}{showRest && o.restaurantName ? ` · ${o.restaurantName}` : ''}</small>
            <small data-notr="">{`${o.customerName || t('Customer')}${o.customerPhone ? ` · ${plain(o.customerPhone)}` : ''}`}</small>
            <small className="muted" data-notr="">{(o.items || []).map((x) => `${x.qty}× ${x.name}`).join(', ')}</small>
          </div>
          <b>{rupee(o.total)}</b>
          {extra && <span onClick={(e) => e.stopPropagation()}>{extra(o)}</span>}
        </div>
      ))}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `#${open.code}` : ''} full>
        {open && <OrderCard o={orders.find((x) => x.id === open.id) || open} showRest={showRest} admin={admin} />}
      </Sheet>
      {list.length > n && <button className="btn ghost small block" onClick={() => setN(n + 50)}>{t('Show more')}</button>}
    </div>
  );
}
