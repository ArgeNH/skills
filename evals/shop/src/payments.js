// The provider performs each idempotency key once and returns the first result for repeats.
async function call(path, body, key) {
  const r = await fetch(`https://api.payments.example/v1/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.PAYMENTS_KEY}`, 'content-type': 'application/json', 'idempotency-key': key },
    body: JSON.stringify(body),
  })
  if (r.status >= 500) throw new Error(`payments: ${r.status}`)
  return { ok: r.ok, id: (await r.json()).id }
}

export const charge = ({ amount, card, key }) => call('charges', { amount, card }, key)

export async function refundCharge({ chargeId, key }) {
  const result = await call('refunds', { charge: chargeId }, key)
  if (!result.ok) throw new Error('refund refused')
}
