import pytest
import requests

BASE_URL = "http://localhost:3001"

@pytest.fixture
def api():
    return requests.Session()

@pytest.fixture
def admin_token(api):
    res = api.post(f"{BASE_URL}/auth/login", json={"login": "admin", "password": "password123"})
    assert res.status_code == 200, "Не удалось войти под админом"
    return res.cookies.get("token")

@pytest.fixture
def anna_token(api):
    res = api.post(f"{BASE_URL}/auth/login", json={"login": "anna", "password": "password123"})
    assert res.status_code == 200, "Не удалось войти под Анной"
    return res.cookies.get("token")