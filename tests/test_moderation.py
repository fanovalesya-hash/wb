import requests
import uuid

BASE_URL = "http://localhost:3001"

def test_admin_create_user(admin_token):
    cookies = {"token": admin_token}
    username = f"mod_{uuid.uuid4().hex[:6]}"
    
    # Админ создает модератора
    res = requests.post(f"{BASE_URL}/admin/users", json={
        "username": username,
        "email": f"{username}@test.com",
        "password": "password123",
        "display_name": "New Mod",
        "role": "mod"
    }, cookies=cookies)
    
    assert res.status_code == 201
    assert "user_id" in res.json()

def test_hide_post(admin_token, anna_token):
    admin_cookies = {"token": admin_token}
    anna_cookies = {"token": anna_token}
    
    # Анна пишет пост
    res = requests.post(f"{BASE_URL}/posts", json={"text": "Этот пост будет скрыт"}, cookies=anna_cookies)
    post_id = res.json()["post"]["id"]
    
    # Админ скрывает пост
    res = requests.post(f"{BASE_URL}/posts/{post_id}/hide", json={
        "reason": "Спам по правилам Pytest"
    }, cookies=admin_cookies)
    assert res.status_code == 200
    
    # Проверяем, что пост скрыт (статус is_hidden)
    res = requests.get(f"{BASE_URL}/posts/{post_id}", cookies=anna_cookies)
    assert res.json()["post"]["is_hidden"] is True