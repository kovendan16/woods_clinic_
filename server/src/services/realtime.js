/**
 * Live updates for the admin/staff panel over Server-Sent Events.
 * Each open admin tab keeps one connection; new notifications are sent to it at once.
 */
const clients = new Map(); // userId -> Set of { res, user }

export function addClient(user, res) {
  const id = String(user._id);
  if (!clients.has(id)) clients.set(id, new Set());
  const entry = { res, user };
  clients.get(id).add(entry);
  return () => {
    const set = clients.get(id);
    if (!set) return;
    set.delete(entry);
    if (!set.size) clients.delete(id);
  };
}

/** Sends a notification to every connected staff member allowed to see it (not the person who caused it). */
const payload = (notification) => JSON.stringify({
    id: String(notification._id), type: notification.type, title: notification.title,
    body: notification.body || '', link: notification.link, createdAt: notification.createdAt
});

export function publish(notification, actorId) {
  const data = payload(notification);
  for (const [userId, set] of clients) {
    if (actorId && String(actorId) === userId) continue;
    for (const { res, user } of set) {
      if (!user.can(notification.perm)) continue;
      try { res.write(`event: notification\ndata: ${data}\n\n`); } catch { /* closed; cleaned up on 'close' */ }
    }
  }
}

/** Sends to one person's open tabs only (used for "Send test"). */
export function publishToUser(userId, notification) {
  const data = payload(notification);
  for (const { res } of clients.get(String(userId)) || []) {
    try { res.write(`event: notification\ndata: ${data}\n\n`); } catch { /* closed */ }
  }
}

/** Refreshes the cached account (permissions, active) on a user's open connections. */
export function updateClientUser(user) {
  const set = clients.get(String(user._id));
  if (set) for (const entry of set) entry.user = user;
}

export const connectedCount = () => [...clients.values()].reduce((n, s) => n + s.size, 0);
