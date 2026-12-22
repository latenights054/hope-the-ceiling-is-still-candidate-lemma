import hashlib, json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent
manifest = json.loads((root / 'MANIFEST.json').read_text(encoding='utf-8'))
errors = []
for entry in manifest['entries']:
    path = root / entry['path']
    if not path.is_file():
        errors.append('missing: ' + entry['path']); continue
    data = path.read_bytes()
    if len(data) != entry['bytes'] or hashlib.sha256(data).hexdigest() != entry['sha256']:
        errors.append('mismatch: ' + entry['path'])
markers = [
    'C:' + chr(92) * 2 + 'Users',
    'C:' + '/Users',
    '10_' + 'MATH_DISCOVERY_CAMPAIGN_01/',
    'THEOREM_FLUX_AI_NATIVE_' + 'COGNITIVE_WORLD_001/',
    '_' + 'scratch/',
    'GOD_' + 'MASTERPASS',
    'MEGA_' + 'OVERNIGHT',
]
for path in root.rglob('*'):
    if path.is_file() and path.name != 'MANIFEST.json':
        text = path.read_text(encoding='utf-8', errors='ignore')
        for marker in markers:
            if marker in text: errors.append('private marker in ' + path.relative_to(root).as_posix())
print(json.dumps({'status':'PASS' if not errors else 'FAIL','files':len(manifest['entries']),'errors':errors}, indent=2))
sys.exit(bool(errors))
