import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import FeedPage from './pages/FeedPage';
import LoginPage from './pages/LoginPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Главная страница теперь - это лента */}
        <Route path="/" element={<FeedPage />} />
        
        {/* Страница логина */}
        <Route path="/login" element={<LoginPage />} />
        
        {/* Если роут не найден, кидаем на главную */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

