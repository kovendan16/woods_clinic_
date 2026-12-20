import webpush from 'web-push';
import mongoose from 'mongoose';
import { PushSubscription } from '../models/PushSubscription.js';
import { User } from '../models/User.js';

/**
 * Web Push: notifications that reach staff even when the site is closed.
 * Keys come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in .env. If they are not set,
 * a key pair is created once and kept in the database, so subscriptions keep working after restarts.
 */
let ready = null;

async function loadKeys() {
  let publicKey = process.env.VAPID_PUBLIC_KEY;
  let privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    const col = mongoose.connection.db.collection('appkeys');
    let doc = await col.findOne({ _id: 'vapid' });
    if (!doc) {
      const keys = webpush.generateVAPIDKeys();
      doc = { _id: 'vapid', publicKey: keys.publicKey, privateKey: keys.privateKey, createdAt: new Date() };
      await col.insertOne(doc);
    }
    ({ publicKey, privateKey } = doc);
  }
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@woodsclinic.online';
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return { publicKey };
}

export function pushKeys() {
  if (!ready) ready = loadKeys().catch((e) => { ready = null; throw e; });
  return ready;
}

/** Sends a push to every device of every active staff member who may see this notification. Never throws. */
export async function pushNotification(notification, actorId) {
  try {
    await pushKeys();
    const users = await User.find({ active: true }).select('_id role permissions active');
    const allowed = users.filter((u) => u.can(notification.perm) && String(u._id) !== String(actorId || '')).map((u) => u._id);
    if (!allowed.length) return;
    await sendTo(await PushSubscription.find({ user: { $in: allowed } }).lean(), notification);
  } catch (e) {
    console.error('[push] failed:', e.message);
  }
}

/** Sends to one person's devices only (used for "Send test"). Returns how many devices. */
export async function pushToUser(userId, notification) {
  await pushKeys();
  const subs = await PushSubscription.find({ user: userId }).lean();
  await sendTo(subs, notification);
  return subs.length;
}

async function sendTo(subs, notification) {
    const payload = JSON.stringify({
      title: notification.title,
      body: notification.body || '',
      url: notification.link || '/admin',
      tag: `wc-${notification._id}`,
      type: notification.type
    });
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 60 * 60 * 12, urgency: 'high' });
      } catch (e) {
        // 404/410: the browser dropped this subscription (uninstalled, permission removed).
        if (e.statusCode === 404 || e.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
        else console.error('[push] send failed:', e.statusCode || '', e.body || e.message);
      }
    }));
}
