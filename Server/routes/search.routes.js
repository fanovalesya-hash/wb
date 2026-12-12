const { Router } = require('express');
const { handle } = require('../utils/http');
const { optionalAuth } = require('../middleware/auth');
const search = require('../controllers/search.controller');

const router = Router();
router.get('/search', optionalAuth, handle(search.search));

module.exports = router;