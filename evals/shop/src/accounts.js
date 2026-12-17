import bcrypt from 'bcrypt'
import { db } from './db.js'
import { startSession } from './session.js'

export async function signUp(req, res) {
  const { email, password } = req.body
  if (typeof email !== 'string' || !email.includes('@')) return res.status(400).json({ error: 'Enter a valid email.' })
  if (typeof password !== 'string' || password.length < 10) return res.status(400).json({ error: 'Use at least 10 characters.' })
  const hash = await bcrypt.hash(password, 12)
  try {
    const { rows } = await db.query('insert into users (email, password_hash) values ($1, $2) returning id', [email.toLowerCase(), hash])
    await startSession(res, rows[0].id)
    res.status(201).json({ ok: true })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'That email already has an account. Sign in instead.' })
    throw e
  }
}

export async function signIn(req, res) {
  const { email, password } = req.body
  const { rows } = await db.query('select id, password_hash from users where email = $1', [String(email).toLowerCase()])
  const ok = rows[0] && (await bcrypt.compare(String(password), rows[0].password_hash))
  if (!ok) return res.status(401).json({ error: 'Wrong email or password.' })
  await startSession(res, rows[0].id)
  res.json({ ok: true })
}
