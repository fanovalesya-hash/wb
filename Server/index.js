
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { config } = require('./config');
const { initDb } = require('./db/db');
const { seedIfEmpty } = require('./db/seed');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errors');
const path = require('path');
const multer = require('multer');

const http = require('http');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const socketModule = require('./socket');

const app = express();

// Middleware
app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: true, // Разрешаем запросы с клиента (localhost:3000)
    credentials: true, // Важно! Разрешает передачу куки
  })
);
// Разрешаем доступ к загруженным картинкам по ссылке /uploads/имя_файла
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Настройка хранилища для картинок
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const fs = require('fs');
    if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// Роут для загрузки фото (принимает до 4 файлов)
app.post('/upload', upload.array('images', 4), (req, res) => {
  if (!req.files) return res.status(400).json({ error: 'Нет файлов' });
  const urls = req.files.map(f => `http://localhost:3001/uploads/${f.filename}`);
  res.json({ urls });
});

// Подключаем все роуты (без префикса /api, как ты и просила)
app.use(apiRoutes);

// Обработка ошибок (должна быть в самом конце)
app.use(notFoundHandler);
app.use(errorHandler);

// Запуск сервера
const port = config.port;

const server = http.createServer(app);
const io = socketModule.init(server);

// Авторизация сокетов
io.use((socket, next) => {
  const rawCookies = socket.handshake.headers.cookie || '';
  const cookies = {};
  rawCookies.split(';').forEach(c => {
    const [key, ...val] = c.trim().split('=');
    if (key) cookies[key] = val.join('=');
  });
  
  const token = cookies[config.cookieName];
  if (!token) return next(new Error('Authentication error'));
  
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    socket.userId = payload.sub;
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user_${socket.userId}`);
  console.log(`⚡ User ${socket.userId} connected to real-time`);
  
  socket.on('disconnect', () => {
    console.log(`User ${socket.userId} disconnected`);
  });
});