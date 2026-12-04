import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import FeedPage from './pages/FeedPage';
import ForumPage from './pages/ForumPage';
import CategoryPage from './pages/CategoryPage'; // <-- Импортируем
import TopicPage from './pages/TopicPage';       // <-- Импортируем
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import MessagesPage from './pages/MessagesPage'; // <-- Добавили импорт
import EditProfilePage from './pages/EditProfilePage';
import PostPage from './pages/PostPage';
import CreatePostPage from './pages/CreatePostPage';
import EditPostPage from './pages/EditPostPage';




function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<FeedPage />} />
          <Route path="forum" element={<ForumPage />} />
          <Route path="forum/category/:id" element={<CategoryPage />} /> {/* <-- Добавили */}
          <Route path="forum/topic/:id" element={<TopicPage />} />       {/* <-- Добавили */}
          <Route path="/register" element={<RegisterPage />} />
           <Route path="profile/edit" element={<EditProfilePage />} /> {/* <-- СТРОГО ПЕРЕД profile/:id */}
          <Route path="profile/:id" element={<ProfilePage />} />
          <Route path="edit/:id" element={<EditPostPage />} /> {/* <-- Добавили */}
          <Route path="post/:id" element={<PostPage />} />
          <Route path="compose" element={<CreatePostPage />} />
          <Route path="messages" element={<MessagesPage />} />          {/* <-- Добавили */}
          <Route path="messages/:userId" element={<MessagesPage />} />
        </Route>

        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
