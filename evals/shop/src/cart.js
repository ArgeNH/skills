import { db } from './db.js'

export async function loadCart(client, userId) {
  const { rows: items } = await client.query(
    'select i.product_id, i.quantity, p.name, p.price_cents from cart_items i join products p on p.id = i.product_id where i.user_id = $1',
    [userId],
  )
  const { rows } = await client.query(
    'select c.address, c.coupon_code, coalesce(k.percent_off, 0) as percent_off from carts c left join coupons k on k.code = c.coupon_code where c.user_id = $1',
    [userId],
  )
  const subtotal = items.reduce((sum, i) => sum + i.price_cents * i.quantity, 0)
  const percentOff = rows[0]?.percent_off ?? 0
  return { items, address: rows[0]?.address ?? null, couponCode: rows[0]?.coupon_code ?? null, total: Math.round((subtotal * (100 - percentOff)) / 100) }
}

export async function getCart(req, res) {
  res.json(await loadCart(db, req.user.id))
}

export async function addItem(req, res) {
  const { productId, quantity } = req.body
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return res.status(400).json({ error: 'Choose between 1 and 99.' })
  const { rowCount } = await db.query(
    'insert into cart_items (user_id, product_id, quantity) select $1, id, $3 from products where id = $2 on conflict (user_id, product_id) do update set quantity = excluded.quantity',
    [req.user.id, productId, quantity],
  )
  if (!rowCount) return res.status(404).json({ error: 'That product is no longer available.' })
  res.json(await loadCart(db, req.user.id))
}

export async function setAddress(req, res) {
  const { address } = req.body
  if (typeof address !== 'string' || address.trim().length < 10) return res.status(400).json({ error: 'Enter your full address.' })
  await db.query('insert into carts (user_id, address) values ($1, $2) on conflict (user_id) do update set address = excluded.address', [req.user.id, address.trim()])
  res.json({ ok: true })
}

export async function applyCoupon(req, res) {
  const { rows } = await db.query('select code from coupons where code = $1 and expires_at > now() and used_at is null', [String(req.body.code).toUpperCase()])
  if (!rows[0]) return res.status(400).json({ error: 'That coupon is not valid or was already used.' })
  await db.query('insert into carts (user_id, coupon_code) values ($1, $2) on conflict (user_id) do update set coupon_code = excluded.coupon_code', [req.user.id, rows[0].code])
  res.json(await loadCart(db, req.user.id))
}
