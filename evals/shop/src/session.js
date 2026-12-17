import { randomUUID } from 'node:crypto'
import { db } from './db.js'

export async function startSession(res, userId) {
  const id = randomUUID()
  await db.query("insert into sessions (id, user_id, expires_at) values ($1, $2, now() + interval '7 days')", [id, userId])
  res.cookie('sid', id, { httpOnly: true, secure: true, sameSite: 'lax' })
}

async function currentUser(req) {
  const sid = /(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]
  if (!sid) return null
  const { rows } = await db.query(
    'select u.id, u.is_staff from sessions s join users u on u.id = s.user_id where s.id = $1 and s.expires_at > now()',
    [sid],
  )
  return rows[0] ?? null
}

export async function requireUser(req, res, next) {
  req.user = await currentUser(req)
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' })
  next()
}

export async function requireStaff(req, res, next) {
  req.user = await currentUser(req)
  if (!req.user?.is_staff) return res.status(403).json({ error: 'Staff only.' })
  next()
}
