"""Generate reference predictions from the original files, not the JS implementation."""
import os
os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '3')
from pathlib import Path
import sys
import json
import random
import numpy as np
import pandas as pd
from tensorflow import keras

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from model_loader import load_tree

rng = random.Random(2026)
vectors = []
for length in [1, 7, 8, 13, 14, 16, 32, 128, 256]:
    for category in range(4):
        counts = [0]*4
        counts[category] = length
        vectors.append([length] + counts)
for _ in range(500):
    length = rng.randint(1, 256)
    counts = [0]*4
    for _ in range(length):
        counts[rng.randrange(4)] += 1
    vectors.append([length] + counts)
network = keras.models.load_model(ROOT / 'models/password_model.h5', compile=False, safe_mode=True)
tree = load_tree(ROOT / 'models/password_model.pkl')
h5 = network(np.asarray(vectors, dtype=np.float32), training=False).numpy()
pkl = tree.predict(pd.DataFrame(vectors, columns=tree.feature_names_in_))
cases = [{'x':x, 'h5':p.tolist(), 'pkl':int(t)} for x,p,t in zip(vectors,h5,pkl)]
(ROOT / 'tests/parity.json').write_text(json.dumps(cases,separators=(',',':')))
print(f'Generated {len(cases)} reference predictions from TensorFlow and sklearn.')
