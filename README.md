# Keycheck

A complete password checker with the supplied `password_model.h5` and `password_model.pkl`, a Python FastAPI backend, and a responsive web interface. Both models run for every check; the lower rating is used if they disagree. Passwords are never saved or logged by application code.

## Run the Python app

Requires Python 3.11–3.13. From this folder:

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/package_source.py
uvicorn app:app --host 0.0.0.0 --port 3000 --no-access-log
```

Open http://localhost:3000. Windows activation: `.venv\Scripts\activate`. For an internet deployment, place the app behind HTTPS. Models load once at startup; a missing or incompatible artifact stops startup instead of substituting a fake prediction.

## Model contract and assumptions

- PKL is a scikit-learn 1.6.1 `DecisionTreeClassifier`, not a preprocessing object. Its stored feature order is `length, uppercase, lowercase, digits, special`.
- H5 is a Keras neural network: 5 inputs, embedded normalization, Dense(32, relu), Dense(16, relu), Dense(3, softmax). Its normalization is preserved; no extra scaling is applied.
- Feature extraction uses character counts, and `special` counts non-alphanumeric characters including spaces. Accepts 1–256 printable ASCII characters. No trimming or lowercasing is performed.
- **Provisional label mapping:** 0 = Weak, 1 = Medium, 2 = Strong. These names and the precise training feature extraction are not stored in the artifacts. Counts match the normalization statistics; label order is consistent with the tree's length thresholds and test predictions. Confirm against the original training code before relying on the labels. `label_mapping_confirmed` is false in the API until that confirmation.
- The PKL tree uses length only: up to 7 characters → class 0, 8–13 → class 1, 14+ → class 2. A repeated string can therefore receive a Strong prediction. These models do not assess breaches, reuse, personal information, or all predictable patterns. The UI states this limitation. Predictions are not a security guarantee.
- The aggregate lower rating is an application policy; neither uploaded model was retrained or modified.

## Hosted implementation

The hosted site uses a server-side JavaScript implementation of the same network and tree. `scripts/export_models.py` extracts original normalization parameters, weights, biases, tree nodes, and artifact hashes. This enables inference in the hosting platform without TensorFlow. The browser sends the password only to the same-origin API; model parameters stay on the server.

The downloadable Python app runs the original H5 through TensorFlow/Keras and the original PKL through scikit-learn. The exporter supports this specific architecture and rejects unsupported layers. Only trusted administrator-managed artifacts should replace these files; there is no public model-upload route. The PKL loader allows only the classes used by this supplied artifact.

```sh
python scripts/export_models.py
python scripts/make_parity_fixture.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
```

JavaScript tests compare server inference with native TensorFlow/sklearn outputs on seeded inputs and length boundaries. Native Python tests exercise the real HTTP API and artifacts. Hosted build: `npm run build` (requires a Sites identity in `.openai/hosting.json`). Local Node preview: `python scripts/package_source.py` then `npm run dev`.

## API

`GET /api/health`: readiness of both models.

`POST /api/check`, JSON body `{"password":"Garden42!"}` returns `strength`, individual `predictions`, five `features`, and `disagreement`. No submitted password is echoed. The API rejects malformed JSON, non-string values, unsupported characters, and oversized requests. Responses use `Cache-Control: no-store`.
