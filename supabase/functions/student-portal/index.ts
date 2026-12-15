import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

function encodeHex(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256(value: string) {
  return encodeHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
}

function randomBase32(length: number) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => alphabet[byte & 31]).join('')
}

function randomPin() {
  let pin = ''
  while (pin.length < 8) {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    for (const byte of bytes) {
      if (byte < 250) pin += String(byte % 10)
      if (pin.length === 8) break
    }
  }
  return pin
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido.' })
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json(415, { error: 'Solicitação inválida.' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const rateLimitSecret = Deno.env.get('PORTAL_RATE_LIMIT_SECRET')
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !rateLimitSecret || rateLimitSecret.length < 32) {
    return json(503, { error: 'Serviço temporariamente indisponível.' })
  }

  let body: Record<string, unknown>
  try {
    const rawBody = await request.text()
    if (new TextEncoder().encode(rawBody).byteLength > 2048) return json(413, { error: 'Solicitação inválida.' })
    body = JSON.parse(rawBody)
  } catch {
    return json(400, { error: 'Solicitação inválida.' })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'Solicitação inválida.' })

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })

  if (body.action === 'consult') {
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
    const pin = typeof body.pin === 'string' ? body.pin : ''
    if (code.length > 64 || !/^[A-Z2-7-]{20,32}$/.test(code) || !/^\d{8}$/.test(pin)) return json(400, { error: 'Código ou PIN inválido.' })
    const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    const address = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-real-ip') ?? forwarded ?? 'unknown-client'
    const ipHash = await sha256(`${rateLimitSecret}\0${address}`)
    const { data, error } = await serviceClient.rpc('consult_student_portal', { p_access_code: code, p_pin: pin, p_ip_hash: ipHash })
    if (error) return json(503, { error: 'Não foi possível consultar os dados agora.' })
    if (!data) return json(401, { error: 'Código ou PIN inválido. Confira os dados e tente novamente.' })
    return json(200, { data })
  }

  if (body.action === 'issue' || body.action === 'revoke') {
    const authorization = request.headers.get('authorization') ?? ''
    const token = authorization.replace(/^Bearer\s+/i, '')
    if (!token || token === anonKey) return json(401, { error: 'Sessão de gestão necessária.' })
    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } })
    const { data: userData, error: userError } = await authClient.auth.getUser(token)
    if (userError || !userData.user) return json(401, { error: 'Sessão inválida.' })
    const studentProfileId = typeof body.studentProfileId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.studentProfileId) ? body.studentProfileId : ''
    if (!studentProfileId) return json(400, { error: 'Cadastro de aluno inválido.' })

    if (body.action === 'revoke') {
      const { error } = await serviceClient.rpc('revoke_student_portal_credential', { p_actor: userData.user.id, p_student_profile_id: studentProfileId })
      if (error) return json(error.code === '42501' ? 403 : 400, { error: error.code === '42501' ? 'Somente a gestão pode alterar o acesso do aluno.' : 'Não foi possível revogar o acesso.' })
      return json(200, { ok: true })
    }

    const code = randomBase32(20)
    const pin = randomPin()
    const { error } = await serviceClient.rpc('rotate_student_portal_credential', {
      p_actor: userData.user.id,
      p_student_profile_id: studentProfileId,
      p_access_code: code,
      p_pin: pin,
    })
    if (error) return json(error.code === '42501' ? 403 : 400, { error: error.code === '42501' ? 'Somente a gestão pode gerar códigos.' : 'Não foi possível gerar o código. Confira se a migration 013 está aplicada.' })
    return json(200, { code, pin })
  }

  return json(400, { error: 'Ação inválida.' })
})
