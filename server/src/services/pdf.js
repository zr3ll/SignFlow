// Document generation engine: turns a completed request into a final,
// digitally signed PDF with every approver's signature and a QR code.
const puppeteer = require('puppeteer');
const QRCode = require('qrcode');
const db = require('../db');
const config = require('../config');
const storage = require('./storage');
const audit = require('./audit');
const { notify } = require('./notify');
const { signPdf } = require('./signer');
const { sha256, verificationCode } = require('../utils/helpers');

const fs = require('fs');

// Finds a browser to render PDFs: the configured path, Puppeteer's own Chrome,
// or (fallback) Chrome / Edge already installed on the computer.
function browserPath() {
  if (config.puppeteerPath) return config.puppeteerPath;
  try {
    const own = puppeteer.executablePath();
    if (own && fs.existsSync(own)) return undefined; // Puppeteer's downloaded Chrome
  } catch { /* not downloaded */ }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  return candidates.find((c) => fs.existsSync(c));
}

let browserPromise = null;
function getBrowser() {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      headless: true,
      executablePath: browserPath(),
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'],
    }).catch((e) => {
      browserPromise = null;
      throw e;
    });
  }
  return browserPromise;
}

async function closeBrowser() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    browserPromise = null;
    if (b) await b.close();
  }
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman' }) : '');

/** Converts stored form values into readable text (select labels, faculty names...). */
async function displayValues(fields, data) {
  const out = [];
  for (const f of fields) {
    let v = data[f.key];
    if (Array.isArray(v)) v = v.join(', ');
    if (v === undefined || v === null || v === '') v = '—';
    else if (f.field_type === 'select') {
      const opt = (f.options || []).find((o) => String(o.value) === String(v));
      v = opt ? `${opt.label}${opt.labelAr ? ` / ${opt.labelAr}` : ''}` : v;
    } else if (f.field_type === 'faculty') {
      const u = await db('users').where({ id: Number(v) }).first('full_name', 'title');
      v = u ? `${u.title ? `${u.title} ` : ''}${u.full_name}` : v;
    }
    out.push({ label: f.label, labelAr: f.label_ar, value: String(v) });
  }
  return out;
}

function fillTemplate(tpl, data) {
  return esc(tpl).replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => esc(Array.isArray(data[k]) ? data[k].join(', ') : (data[k] ?? ''))).replace(/\n/g, '<br/>');
}

async function buildHtml(requestId, verifyCode, baseUrl) {
  const r = await db('requests').where({ id: requestId }).first();
  const form = await db('form_templates').where({ id: r.form_id }).first();
  const fields = await db('form_fields').where({ form_id: form.id }).orderBy('display_order');
  const student = await db('users').where({ id: r.student_id }).first();
  const profile = await db('student_profiles').where({ user_id: student.id }).first();
  const dept = student.department_id ? await db('departments').where({ id: student.department_id }).first() : null;
  const approvals = await db('approvals as a')
    .join('workflow_steps as s', 's.id', 'a.step_id')
    .join('users as u', 'u.id', 'a.approver_id')
    .leftJoin('users as ob', 'ob.id', 'a.on_behalf_of_id')
    .leftJoin('signatures as sg', 'sg.id', 'a.signature_id')
    .where('a.request_id', requestId)
    .where('a.action', 'APPROVE')
    .orderBy('a.acted_at', 'asc')
    .select('a.*', 's.step_name', 's.step_order', 'u.full_name', 'u.title', 'ob.full_name as on_behalf_name', 'sg.image_path');

  // Keep only the latest approval of each step (a step can be approved again after a return).
  const latest = new Map();
  for (const a of approvals) latest.set(a.step_id, a);
  const rows = [...latest.values()].sort((a, b) => a.step_order - b.step_order);

  const values = await displayValues(fields, r.form_data || {});
  const verifyUrl = `${(baseUrl || config.appUrl).replace(/\/$/, '')}/verify/${verifyCode}`;
  const qr = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 220 });
  const u = config.university;

  const sigRows = rows.map((a) => {
    let img = '';
    if (a.image_path && storage.exists(a.image_path)) img = `<img src="data:image/png;base64,${storage.read(a.image_path).toString('base64')}"/>`;
    return `<tr>
      <td>${esc(a.step_name)}</td>
      <td>${esc(`${a.title ? `${a.title} ` : ''}${a.full_name}`)}${a.on_behalf_name ? `<div class="small">on behalf of ${esc(a.on_behalf_name)}</div>` : ''}</td>
      <td>Approved<div class="small">${esc(fmtDate(a.acted_at))}</div>${a.comment ? `<div class="small">“${esc(a.comment)}”</div>` : ''}</td>
      <td class="sig">${img}</td>
    </tr>`;
  }).join('');

  return `<!doctype html><html><head><meta charset="utf-8"/>
  <style>
    @page { size: A4; margin: 12mm 14mm 12mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', 'Noto Naskh Arabic', 'Noto Sans Arabic', Tahoma, Arial, sans-serif; color: #1b2733; font-size: 11px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1F3B57; padding-bottom: 10px; }
    .head .en { text-align: left; } .head .ar { text-align: right; direction: rtl; }
    .uni { font-size: 15px; font-weight: 700; color: #1F3B57; }
    .fac { font-size: 12px; color: #4a5b6c; }
    h1 { text-align: center; font-size: 17px; margin: 12px 0 2px; color: #1F3B57; }
    h1 + .ar-title { text-align: center; direction: rtl; font-size: 15px; color: #4a5b6c; margin-bottom: 10px; }
    .meta { display: flex; justify-content: space-between; font-size: 11px; color: #4a5b6c; margin-bottom: 10px; }
    h2 { font-size: 12.5px; color: #1F3B57; border-bottom: 1px solid #c9d4df; padding-bottom: 3px; margin: 11px 0 5px; }
    table { width: 100%; border-collapse: collapse; }
    td, th { border: 1px solid #c9d4df; padding: 4px 7px; vertical-align: top; text-align: left; }
    th { background: #eef3f8; font-weight: 600; }
    .kv td:first-child { width: 34%; background: #f6f8fb; }
    .kv .arl { display: inline; float: right; direction: rtl; text-align: right; color: #6a7a8a; font-size: 10.5px; }
    .small { font-size: 9.5px; color: #6a7a8a; margin-top: 2px; }
    td.sig { width: 30%; height: 50px; text-align: center; }
    td.sig img { max-height: 46px; max-width: 100%; }
    .note { margin-top: 8px; line-height: 1.5; }
    .foot { page-break-inside: avoid; margin-top: 12px; display: flex; gap: 14px; align-items: center; border-top: 1px solid #c9d4df; padding-top: 10px; }
    .foot img { width: 88px; height: 88px; }
    .foot .txt { font-size: 10px; color: #4a5b6c; line-height: 1.5; }
    .code { font-family: Consolas, monospace; color: #1b2733; }
  </style></head><body>
    <div class="head">
      <div class="en"><div class="uni">${esc(u.name)}</div><div class="fac">${esc(u.faculty)}</div></div>
      <div class="ar"><div class="uni">${esc(u.nameAr)}</div><div class="fac">${esc(u.facultyAr)}</div></div>
    </div>
    <h1>${esc(form.title)}</h1><div class="ar-title">${esc(form.title_ar)}</div>
    <div class="meta"><span>Reference: <b>${esc(r.reference_no)}</b></span><span>Submitted: ${esc(fmtDate(r.submitted_at))}</span><span>Completed: ${esc(fmtDate(r.completed_at))}</span></div>

    <h2>Student information</h2>
    <table class="kv">
      <tr><td>Name<span class="arl">الاسم</span></td><td>${esc(student.full_name)}${student.full_name_ar ? ` — <span dir="rtl">${esc(student.full_name_ar)}</span>` : ''}</td></tr>
      <tr><td>Student number<span class="arl">الرقم الجامعي</span></td><td>${esc(profile?.student_no)}</td></tr>
      <tr><td>Major / Department<span class="arl">التخصص / القسم</span></td><td>${esc(profile?.major)}${dept ? ` — ${esc(dept.name)}` : ''}</td></tr>
      <tr><td>Academic year<span class="arl">السنة الدراسية</span></td><td>${esc(profile?.academic_year)}</td></tr>
    </table>

    <h2>Request details</h2>
    <table class="kv">${values.map((v) => `<tr><td>${esc(v.label)}<span class="arl">${esc(v.labelAr)}</span></td><td>${esc(v.value).replace(/\n/g, '<br/>')}</td></tr>`).join('')}</table>
    ${form.html_template ? `<div class="note">${fillTemplate(form.html_template, r.form_data || {})}</div>` : ''}

    <h2>Approvals and signatures</h2>
    <table><tr><th>Step</th><th>Approver</th><th>Decision</th><th>Signature</th></tr>${sigRows}</table>

    <div class="foot">
      <img src="${qr}"/>
      <div class="txt">
        This document was approved electronically through SignFlow and digitally signed by the system.
        Any change to this file invalidates its digital signature.<br/>
        To verify it, scan the QR code or open <span class="code">${esc(verifyUrl)}</span><br/>
        Verification code: <span class="code">${esc(verifyCode)}</span>
      </div>
    </div>
  </body></html>`;
}

async function renderPdf(html) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'load' });
    return Buffer.from(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
  } finally {
    await page.close();
  }
}

/** Generates (or regenerates) the signed final document for an APPROVED request. */
async function generateFinalDocument(requestId, { userId = null, ip = null, baseUrl = null } = {}) {
  const existing = await db('signed_documents').where({ request_id: requestId }).first();
  const code = existing?.verification_code || verificationCode();
  const html = await buildHtml(requestId, code, baseUrl);
  const pdf = await renderPdf(html);
  const signed = await signPdf(pdf, 'Approved through the SignFlow workflow');
  const filePath = storage.save('documents', signed, '.pdf');
  const hash = sha256(signed);
  if (existing) {
    await db('signed_documents').where({ id: existing.id }).update({ file_path: filePath, sha256_hash: hash, generated_at: db.fn.now() });
  } else {
    await db('signed_documents').insert({ request_id: requestId, file_path: filePath, sha256_hash: hash, verification_code: code });
  }
  await audit.record({ userId, requestId, action: existing ? 'DOCUMENT_REGENERATED' : 'DOCUMENT_GENERATED', details: { sha256: hash, verificationCode: code }, ip });
  if (!existing) {
    const r = await db('requests').where({ id: requestId }).first();
    const form = await db('form_templates').where({ id: r.form_id }).first();
    await notify(r.student_id, {
      title: 'Request approved',
      message: `${form.title} (${r.reference_no}) has been fully approved. Your signed document is ready to download.`,
      link: `/requests/${r.id}`,
    });
  }
  return { filePath, hash, code };
}

module.exports = { generateFinalDocument, closeBrowser, buildHtml };
