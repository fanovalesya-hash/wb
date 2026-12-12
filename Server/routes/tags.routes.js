const { Router } = require('express');
const { handle } = require('../utils/http');
const tags = require('../controllers/tags.controller');

const router = Router();
router.get('/tags', handle(tags.listTags));
router.get('/tags/popular', handle(tags.popularTags));

module.exports = router;