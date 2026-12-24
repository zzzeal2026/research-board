"""Package the portable skill, excluding reports, caches and unrelated files."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'skills/research-board'
DEST = ROOT / 'dist/research-board.zip'

if __name__ == '__main__':
    DEST.parent.mkdir(exist_ok=True)
    patterns = ['SKILL.md', 'LICENSE', 'agents/openai.yaml', 'assets/*.js', 'assets/*.html', 'assets/*.css',
                'assets/*.txt', 'assets/explorer/*.html', 'assets/explorer/*.css',
                'assets/explorer/*.js', 'scripts/*.py', 'references/*.md']
    with ZipFile(DEST, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for pattern in patterns:
            for path in sorted(SOURCE.glob(pattern)):
                archive.write(path, path.relative_to(SOURCE.parent))
    print(DEST)
