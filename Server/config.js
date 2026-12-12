const path = require('path');

const config = {
  port: Number(process.env.PORT) || 3001,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: '7d',
  cookieName: 'token',
  dbFile: path.resolve(__dirname, 'database.db'),

  noteMaxLength: 400,
  postMaxLength: 40000,
  titleMaxLength: 250,
  commentMaxLength: 1000,
  messageMaxLength: 4000,
  pageSize: 20,
};

module.exports = { config };