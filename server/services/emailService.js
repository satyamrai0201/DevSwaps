const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { getSupabase, throwIfError } = require('./supabase');

let transporter;
function getTransporter() {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error('Email delivery is not configured. Add RESEND_API_KEY and EMAIL_FROM to the server environment.');
  if (!transporter) transporter = nodemailer.createTransport({ host: 'smtp.resend.com', port: 465, secure: true, auth: { user: 'resend', pass: process.env.RESEND_API_KEY }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000, pool: true, maxConnections: 3 });
  return transporter;
}
function unsubscribeUrl(userId) {
  if (!userId) return '';
  const expiry = Date.now() + 365 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: expiry })).toString('base64url');
  const signature = crypto.createHmac('sha256', process.env.SUPABASE_SECRET_KEY || '').update(payload).digest('base64url');
  const origin = (process.env.FRONTEND_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://127.0.0.1:5173')).replace(/\/$/, '');
  return `${origin}/api/email/unsubscribe/${payload}.${signature}`;
}
function verifyUnsubscribeToken(token) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature) throw new Error('This unsubscribe link is invalid.');
  const expected = Buffer.from(crypto.createHmac('sha256', process.env.SUPABASE_SECRET_KEY || '').update(payload).digest('base64url'));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) throw new Error('This unsubscribe link is invalid.');
  const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!value.sub || value.exp < Date.now()) throw new Error('This unsubscribe link has expired.');
  return value.sub;
}
function applyTemplate(value, variables) {
  return String(value || '').replace(/\{([a-z_]+)\}/gi, (match, key) => String(variables[key] ?? match));
}
async function getTemplate(recruiterId, templateKey) {
  const db = getSupabase();
  const specific = recruiterId ? throwIfError(await db.from('email_templates').select('template_key,subject,body').eq('recruiter_id', recruiterId).eq('template_key', templateKey).maybeSingle()) : null;
  if (specific) return specific;
  const fallback = throwIfError(await db.from('email_templates').select('template_key,subject,body').is('recruiter_id', null).eq('template_key', templateKey).maybeSingle());
  if (!fallback) throw new Error(`Email template “${templateKey}” was not found.`);
  return fallback;
}
async function enqueueEmail({ userId = null, recruiterId = null, recipientEmail, relatedType = 'system', relatedId = null, templateKey, variables = {}, idempotencyKey, respectUnsubscribe = false, subjectOverride, bodyOverride }) {
  if (!recipientEmail || !templateKey || !idempotencyKey) throw new Error('Email recipient, template, and idempotency key are required.');
  const db = getSupabase();
  if (respectUnsubscribe && userId) {
    const preference = throwIfError(await db.from('email_preferences').select('unsubscribed_at').eq('user_id', userId).maybeSingle());
    if (preference?.unsubscribed_at) return { skipped: true, reason: 'unsubscribed' };
  }
  const template = await getTemplate(recruiterId, templateKey);
  const enriched = { ...variables, unsubscribe_link: unsubscribeUrl(userId) };
  const subject = applyTemplate(subjectOverride || template.subject, enriched).slice(0, 250);
  const body = applyTemplate(bodyOverride || template.body, enriched).slice(0, 20000);
  const result = await db.from('email_outbox').insert({
    user_id: userId, recruiter_id: recruiterId, recipient_email: recipientEmail, related_type: relatedType,
    related_id: relatedId, template_key: templateKey, subject, body, variables: enriched, idempotency_key: idempotencyKey
  }).select('id').single();
  if (result.error?.code === '23505') return { duplicate: true };
  if (result.error) throw result.error;
  return { queued: true, id: result.data.id };
}
async function claimEmails(batchSize = 20) {
  return throwIfError(await getSupabase().rpc('claim_email_outbox', { batch_size: batchSize }));
}
async function deliverEmail(row) {
  const link = row.user_id ? unsubscribeUrl(row.user_id) : '';
  const headers = link ? { 'List-Unsubscribe': `<${link}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};
  await getTransporter().sendMail({ from: process.env.EMAIL_FROM, to: row.recipient_email, subject: row.subject, text: row.body, headers });
}
async function processEmailBatch() {
  const db = getSupabase();
  // Recover jobs that a function lost after claiming them.
  throwIfError(await db.from('email_outbox').update({ status: 'queued', next_attempt_at: new Date().toISOString() }).eq('status', 'sending').lt('updated_at', new Date(Date.now() - 5 * 60 * 1000).toISOString()));
  const rows = await claimEmails(20);
  const results = [];
  for (const row of rows) {
    try {
      await deliverEmail(row);
      throwIfError(await db.from('email_outbox').update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_error: '' }).eq('id', row.id));
      results.push({ id: row.id, status: 'sent' });
    } catch (error) {
      const delayMinutes = Math.min(60, 2 ** Math.min(row.attempts, 6));
      const failed = row.attempts >= 8;
      throwIfError(await db.from('email_outbox').update({ status: failed ? 'failed' : 'queued', updated_at: new Date().toISOString(), next_attempt_at: new Date(Date.now() + delayMinutes * 60000).toISOString(), last_error: String(error.message || 'Delivery failed').slice(0, 600) }).eq('id', row.id));
      results.push({ id: row.id, status: failed ? 'failed' : 'retry' });
    }
  }
  return { claimed: rows.length, results };
}

module.exports = { getTemplate, enqueueEmail, processEmailBatch, verifyUnsubscribeToken };
