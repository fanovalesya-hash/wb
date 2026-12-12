import sqlite3
import os

# Укажи правильный путь к базе данных от папки tests
DB_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "Server", "database.db"))

def test_db_tables_exist():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Получаем список всех таблиц
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    tables = [row[0] for row in cursor.fetchall()]
    
    # Проверяем, что наши новые таблицы созданы
    assert "tags" in tables
    assert "communities" in tables
    assert "site_settings" in tables
    assert "notifications" in tables
    
    conn.close()

def test_db_site_settings():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("SELECT value FROM site_settings WHERE key='crystallization_threshold';")
    result = cursor.fetchone()
    
    assert result is not None
    assert result[0] == '20' # Порог кристаллизации по умолчанию
    
    conn.close()