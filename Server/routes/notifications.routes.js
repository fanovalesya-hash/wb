const { Router } = require('express');
const { handle } = require('../utils/http');
const { requireAuth } = require('../middleware/auth');
const n = require('../controllers/notifications.controller');

const router = Router();

router.get('/notifications', requireAuth, handle(n.listNotifications));
router.get('/notifications/unread', requireAuth, handle(n.unreadCount));
router.post('/notifications/:id/read', requireAuth, handle(n.markRead));
router.post('/notifications/read-all', requireAuth, handle(n.markAllRead));

module.exports = router;