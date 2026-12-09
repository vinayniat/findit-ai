import { Notification } from '../models/Notification.js';

export async function listNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({ recipient: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    return res.json({ notifications, unreadCount });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const { notificationId } = req.params;
    const notif = await Notification.findOneAndUpdate(
      { notificationId, recipient: req.user._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!notif) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    return res.json({ notification: notif });
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}
