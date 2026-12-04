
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

(async () => {
  try {
    await initDb();
    console.log('Database initialized successfully');
    
    await seedIfEmpty();
    console.log('Database seeded (if empty)');
    
    app.listen(port, () => {
      console.log(`Server listening on port ${port}!`);
    });
  } catch (error) {
    console.error('Failed to initialize database:', error);
    process.exit(1);
  }
})();