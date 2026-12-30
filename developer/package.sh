#!/bin/sh
set -eu
cd "$(dirname "$0")"
python3 - <<'PY'
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
target=Path('../frontend/public/delivery-kit.zip')
target.parent.mkdir(parents=True,exist_ok=True)
with ZipFile(target,'w') as bundle:
    for name in sorted(['README.md','review.yml','deploy.yml','example.tf','hanasand.json','terraform/main.go','terraform/main_test.go',
                        'terraform/go.mod','terraform/go.sum','python/hanasand.py','python/test_client.py',
                        'typescript/index.ts','typescript/delivery.test.ts',
                        *['templates/'+lang+'/'+file for lang in ['python','node'] for file in
                          ['Dockerfile','compose.yml','hanasand.json','app.py' if lang=='python' else 'app.mjs']]]):
        bundle.writestr(ZipInfo('hanasand/'+name),Path(name).read_bytes(),compress_type=ZIP_DEFLATED)
PY
