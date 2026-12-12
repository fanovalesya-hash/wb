const { Router } = require('express');
const authRoutes = require('./auth.routes');
const postsRoutes = require('./posts.routes');
const usersRoutes = require('./users.routes');
const messagesRoutes = require('./messages.routes');
const tagsRoutes = require('./tags.routes');
const communitiesRoutes = require('./communities.routes');
const moderationRoutes = require('./moderation.routes');
const notificationsRoutes = require('./notifications.routes'); // <-- Уведомления
const searchRoutes = require('./search.routes');
const adminRoutes = require('./admin.routes'); // <-- Админка

const router = Router();

router.get('/health', (_req, res) => res.json({ ok: true }));

router.use(authRoutes);
router.use(postsRoutes);
router.use(usersRoutes);
router.use(messagesRoutes);
router.use(tagsRoutes);
router.use(communitiesRoutes);
router.use(moderationRoutes);
router.use(notificationsRoutes);
router.use(searchRoutes);
router.use('/admin', adminRoutes); // Префикс /admin

module.exports = router;