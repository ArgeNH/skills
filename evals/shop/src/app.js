import express from 'express'
import { requireUser, requireStaff } from './session.js'
import { signUp, signIn } from './accounts.js'
import { getCart, addItem, setAddress, applyCoupon } from './cart.js'
import { checkout, getOrder, refund } from './orders.js'

const app = express()
app.use(express.json())

app.post('/api/signup', signUp)
app.post('/api/signin', signIn)

app.use('/api/me', requireUser)
app.get('/api/me/cart', getCart)
app.post('/api/me/cart/items', addItem)
app.put('/api/me/cart/address', setAddress)
app.post('/api/me/cart/coupon', applyCoupon)
app.post('/api/me/checkout', checkout)
app.get('/api/me/orders/:id', getOrder)

app.use('/api/staff', requireStaff)
app.post('/api/staff/orders/:id/refund', refund)

app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong. Please try again.' })
})

app.listen(3000)
