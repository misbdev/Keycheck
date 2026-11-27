"""Export the uploaded artifacts for server-side JavaScript inference.

Only the specific Normalization + Dense network architecture is supported.
The browser never receives the model weights or decision tree.
"""
import hashlib
import json
import sys
from pathlib import Path
import h5py

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from model_loader import load_tree


def export():
    tree = load_tree(ROOT / 'models/password_model.pkl')
    features = tree.feature_names_in_.tolist()
    assert features == ['length', 'uppercase', 'lowercase', 'digits', 'special']
    assert tree.classes_.tolist() == [0, 1, 2]
    with h5py.File(ROOT / 'models/password_model.h5') as file:
        config = json.loads(file.attrs['model_config'])['config']
        layers = config['layers']
        assert [layer['class_name'] for layer in layers] == ['InputLayer', 'Normalization', 'Dense', 'Dense', 'Dense']
        assert layers[0]['config']['batch_shape'] == [None, 5]
        assert layers[1]['config']['axis'] == [-1] and not layers[1]['config']['invert']
        normal = file['model_weights/normalization/normalization']
        dense = []
        for layer in layers[2:]:
            cfg = layer['config']
            assert cfg['activation'] in ['relu', 'softmax'] and cfg['use_bias']
            weights = file[f"model_weights/{cfg['name']}/{config['name']}/{cfg['name']}"]
            dense.append({'kernel': weights['kernel'][:].tolist(), 'bias': weights['bias'][:].tolist(), 'activation': cfg['activation']})
        assert dense[-1]['activation'] == 'softmax' and len(dense[-1]['bias']) == 3
        network = {'mean': normal['mean'][:].tolist(), 'variance': normal['variance'][:].tolist(), 'layers': dense}
    data = {
        'features': features, 'labels': ['Weak', 'Medium', 'Strong'],
        'labelMappingConfirmed': False,
        'network': network,
        'tree': {'left': tree.tree_.children_left.tolist(), 'right': tree.tree_.children_right.tolist(), 'feature': tree.tree_.feature.tolist(), 'threshold': tree.tree_.threshold.tolist(), 'values': tree.tree_.value[:, 0, :].tolist(), 'classes': tree.classes_.tolist()},
        'sha256': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in (ROOT / 'models').glob('password_model.*')}
    }
    (ROOT / 'models/exported.json').write_text(json.dumps(data, separators=(',', ':')))
    print('Exported neural-network weights and decision tree from the supplied files.')


if __name__ == '__main__':
    export()
