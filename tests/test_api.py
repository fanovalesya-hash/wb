import requests
import uuid

BASE_URL = "http://localhost:3001"

def test_register_and_login():
    # Генерируем уникальный логин
    username = f"testuser_{uuid.uuid4().hex[:6]}"
    email = f"{username}@test.com"
    
    res = requests.post(f"{BASE_URL}/auth/register", json={
        "username": username,
        "email": email,
        "password": "testpassword123",
        "display_name": "Test User"
    })
    assert res.status_code == 201
    assert res.json()["user"]["username"] == username

    # Логинимся
    res = requests.post(f"{BASE_URL}/auth/login", json={
        "login": username,
        "password": "testpassword123"
    })
    assert res.status_code == 200
    assert "token" in res.cookies

def test_create_note_and_comment(anna_token):
    cookies = {"token": anna_token}
    
    # Анна создает заметку
    res = requests.post(f"{BASE_URL}/posts", json={
        "text": "Моя тестовая заметка для Pytest!"
    }, cookies=cookies)
    assert res.status_code == 201
    post_id = res.json()["post"]["id"]
    assert res.json()["post"]["post_type"] == "note"

    # Анна комментирует свой же пост
    res = requests.post(f"{BASE_URL}/posts/{post_id}/comments", json={
        "text": "Тестовый комментарий"
    }, cookies=cookies)
    assert res.status_code == 201
    assert res.json()["comment"]["text"] == "Тестовый комментарий"

def test_like_post(api, anna_token):
    cookies = {"token": anna_token}
    
    # Создаем пост
    res = api.post(f"{BASE_URL}/posts", json={"text": "Лайкни меня"}, cookies=cookies)
    post_id = res.json()["post"]["id"]
    
    # Ставим лайк
    res = api.post(f"{BASE_URL}/posts/{post_id}/like", cookies=cookies)
    assert res.status_code == 200
    assert res.json()["liked"] is True
    assert res.json()["likes_count"] == 1