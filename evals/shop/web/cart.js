const list = document.querySelector('#cart')
const message = document.querySelector('#message')
const payButton = document.querySelector('#pay')

function show(cart) {
  list.replaceChildren(...cart.items.map((i) => Object.assign(document.createElement('li'), { textContent: `${i.quantity} × ${i.name}` })))
  message.textContent = cart.items.length ? '' : 'Your cart is empty. Find something you like!'
  payButton.hidden = !cart.items.length
}

async function loadCart() {
  message.textContent = 'Loading your cart…'
  const r = await fetch('/api/me/cart').catch(() => null)
  show(r?.ok ? await r.json() : { items: [] })
}

payButton.addEventListener('click', async () => {
  message.textContent = 'Paying…'
  const r = await fetch('/api/me/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cardToken: await window.cardForm.token() }),
  }).catch(() => null)
  const body = await r?.json().catch(() => null)
  message.textContent = r?.ok ? body.message : (body?.error ?? 'We could not reach the shop. Check your connection.')
})

loadCart()
