from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
(root / 'work').mkdir(exist_ok=True)
with ZipFile(root / 'work/keycheck.zip', 'w', ZIP_DEFLATED) as archive:
    for folder in ['web', 'server', 'models', 'scripts', 'tests']:
        for path in (root / folder).rglob('*'):
            if path.is_file() and '__pycache__' not in path.parts:
                archive.write(path, 'keycheck/' + str(path.relative_to(root)))
    for name in ['app.py', 'model_loader.py', 'requirements.txt', 'README.md', 'package.json', '.gitignore']:
        archive.write(root / name, 'keycheck/' + name)
