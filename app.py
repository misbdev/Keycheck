"""Python backend: loads and runs both original user-provided model files."""
import os
os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '3')
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock
import json
import string
import numpy as np
import pandas as pd
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, FileResponse
from tensorflow import keras
from model_loader import load_tree

ROOT = Path(__file__).parent
FEATURES = ['length', 'uppercase', 'lowercase', 'digits', 'special']
LABELS = ['Weak', 'Medium', 'Strong']  # Assumed training mapping; confirm against training code.
lock = Lock()


@asynccontextmanager
async def lifespan(app):
    app.state.tree = load_tree(ROOT / 'models/password_model.pkl')
    app.state.network = keras.models.load_model(ROOT / 'models/password_model.h5', compile=False, safe_mode=True)
    assert app.state.tree.feature_names_in_.tolist() == FEATURES
    assert app.state.tree.classes_.tolist() == [0, 1, 2]
    assert app.state.network.input_shape == (None, 5)
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware('http')
async def no_cache(request, call_next):
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'no-referrer'
    return response


def extract(password):
    if not isinstance(password, str) or not 1 <= len(password) <= 256:
        raise ValueError('Enter a password between 1 and 256 characters.')
    if any(ord(c) < 32 or ord(c) > 126 for c in password):
        raise ValueError('Use English letters, numbers, spaces, and standard keyboard symbols. These models are configured for printable ASCII.')
    return dict(zip(FEATURES, [len(password), sum(c in string.ascii_uppercase for c in password), sum(c in string.ascii_lowercase for c in password), sum(c in string.digits for c in password), sum(c not in string.ascii_letters + string.digits for c in password)]))


def predict(password):
    features = extract(password)
    frame = pd.DataFrame([features], columns=FEATURES)
    with lock:
        h5 = int(np.argmax(app.state.network(np.asarray(frame, dtype=np.float32), training=False).numpy()[0]))
        pkl = int(app.state.tree.predict(frame)[0])
    return {'strength': LABELS[min(h5, pkl)], 'predictions': {'h5': LABELS[h5], 'pkl': LABELS[pkl]}, 'features': features, 'disagreement': h5 != pkl, 'label_mapping_confirmed': False}


@app.get('/api/health')
def health():
    return {'ready': True, 'models': ['h5', 'pkl'], 'label_mapping_confirmed': False}


@app.post('/api/check')
async def check(request: Request):
    origin = request.headers.get('origin')
    if origin and origin != str(request.base_url).rstrip('/'):
        return JSONResponse({'error': 'Cross-origin checks are not allowed.'}, status_code=403)
    if not request.headers.get('content-type', '').lower().startswith('application/json'):
        return JSONResponse({'error': 'Send a JSON request.'}, status_code=415)
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 4096:
            return JSONResponse({'error': 'Request is too large.'}, status_code=413)
    try:
        data = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        return JSONResponse({'error': 'Send valid JSON.'}, status_code=400)
    if not isinstance(data, dict) or set(data) != {'password'}:
        return JSONResponse({'error': 'Send only the password field.'}, status_code=400)
    try:
        # Small model inference runs off the event loop. No input or results are logged.
        from starlette.concurrency import run_in_threadpool
        return await run_in_threadpool(predict, data['password'])
    except ValueError as error:
        return JSONResponse({'error': str(error)}, status_code=400)


@app.get('/')
def index():
    return FileResponse(ROOT / 'web/index.html')


@app.get('/app.js')
def javascript():
    return FileResponse(ROOT / 'web/app.js', media_type='text/javascript')


@app.get('/source.zip')
def source():
    path = ROOT / 'work/keycheck.zip'
    if not path.exists():
        return JSONResponse({'error': 'Run python scripts/package_source.py to create the source download.'}, status_code=404)
    return FileResponse(path, filename='keycheck.zip')
