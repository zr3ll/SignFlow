const db = require('../db');
const config = require('../config');
const { sendMail } = require('./mailer');

/** Creates an in-app notification and sends the same text by e-mail. */
async function notify(userId, { title, message, link }) {
  if (!userId) return;
  await db('notifications').insert({ user_id: userId, title, message, link: link || null, channel: 'IN_APP' });
  const user = await db('users').where({ id: userId }).first('email');
  if (user) await sendMail(user.email, `SignFlow: ${title}`, `${message}\n\nOpen SignFlow: ${config.appUrl}${link || ''}`);
}

async function notifyMany(userIds, payload) {
  for (const id of [...new Set(userIds.filter(Boolean))]) await notify(id, payload);
}

module.exports = { notify, notifyMany };
