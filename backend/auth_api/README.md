# Andaaz Se Authentication API

The local authentication service uses SQLite and bcrypt password hashes. Set `AUTH_JWT_SECRET` to a strong random value outside development.

```powershell
python -m pip install -r backend/auth_api/requirements.txt
$env:AUTH_JWT_SECRET = "replace-with-a-long-random-secret"
python -m uvicorn backend.auth_api.app:app --host 127.0.0.1 --port 8001 --reload
```
