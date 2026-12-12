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

// Для WebSockets
const http = require('http');
const jwt = require('jsonwebtoken');
const socketModule = require('./socket');

const app = express();

// Middleware
app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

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

app.post('/upload', upload.array('images', 4), (req, res) => {
  if (!req.files) return res.status(400).json({ error: 'Нет файлов' });
  const urls = req.files.map(f => `http://localhost:3001/uploads/${f.filename}`);
  res.json({ urls });
});

app.use(apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const port = config.port;
const server = http.createServer(app);

// Инициализация Socket.io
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

// Запуск сервера
(async () => {
  try {
    await initDb();
    console.log('Database initialized successfully');
    
    await seedIfEmpty();
    console.log('Database seeded (if empty)');
    
    server.listen(port, () => {
      console.log(`Server listening on port ${port}!`);
    });
  } catch (error) {
    console.error('Failed to initialize database:', error);
    process.exit(1);
  }
})();