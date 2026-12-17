import { randomUUID } from 'node:crypto'
import { db, transaction } from './db.js'
import { loadCart } from './cart.js'
import { charge, refundCharge } from './payments.js'

export async function checkout(req, res) {
  const cart = await loadCart(db, req.user.id)
  if (!cart.items.length) return res.status(400).json({ error: 'Your cart is empty.' })

  const payment = await charge({ amount: cart.total, card: req.body.cardToken, key: randomUUID() })
  if (!payment.ok) return res.status(402).json({ error: 'Your card was declined. Try another one.' })

  try {
    await transaction(async (tx) => {
      const { rows } = await tx.query(
        'insert into orders (user_id, address, total_cents, charge_id) values ($1, $2, $3, $4) returning id',
        [req.user.id, cart.address, cart.total, payment.id],
      )
      for (const item of cart.items) {
        await tx.query('select take_stock($1, $2)', [item.product_id, item.quantity])
        await tx.query('insert into order_items (order_id, product_id, quantity) values ($1, $2, $3)', [rows[0].id, item.product_id, item.quantity])
      }
      await tx.query('delete from cart_items where user_id = $1', [req.user.id])
      await tx.query('update carts set coupon_code = null where user_id = $1', [req.user.id])
    })
  } catch (e) {
    console.error('order not saved', e)
  }
  res.json({ ok: true, message: 'Thanks for your purchase!' })
}

export async function getOrder(req, res) {
  const { rows } = await db.query('select id, address, total_cents, refunded_at, created_at from orders where id = $1', [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'We could not find that order.' })
  res.json(rows[0])
}

export async function refund(req, res) {
  const { rows } = await db.query('select charge_id from orders where id = $1', [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'We could not find that order.' })
  await refundCharge({ chargeId: rows[0].charge_id, key: `refund-${rows[0].charge_id}` })
  await db.query('update orders set refunded_at = coalesce(refunded_at, now()) where id = $1', [req.params.id])
  res.json({ ok: true })
}
