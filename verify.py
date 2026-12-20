import hashlib
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parent
archive = Path(sys.argv[1])
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
if digest != '879ca04e4f6c3b56004fc64728bf24d783091368598f6c67a7b6ccc3443f67af':
    sys.exit('Different archive SHA-256: ' + digest)
manifest = (root / 'PLAYER-SHA256.txt').read_bytes()
entries = dict(line.split('  ', 1)[::-1] for line in manifest.decode().splitlines())
prefix = 'Meadow_1.0.1/'
with zipfile.ZipFile(archive) as z:
    if z.read(prefix + 'SHA256SUMS.txt') != manifest:
        sys.exit('Manifest mismatch')
    files = sorted(i.filename for i in z.infolist() if not i.is_dir())
    if files != sorted(prefix + n for n in [*entries, 'SHA256SUMS.txt']):
        sys.exit('Inventory mismatch')
    for name, expected in entries.items():
        data = z.read(prefix + name)
        if hashlib.sha256(data).hexdigest() != expected:
            sys.exit('Checksum mismatch: ' + name)
        if '/' not in name and name != 'Meadow.exe':
            if (root / 'app' / name).read_bytes() != data:
                sys.exit('Source mismatch: ' + name)
print('Verified archive, app files and', len(entries), 'checksums')
