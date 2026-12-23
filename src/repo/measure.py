import sys
import json
import re
from collections import Counter
from unicodedata import normalize
from pathlib import Path

import fitz
from office import office_text


def words(text):
    return re.findall(r'[^\W_]+', normalize("NFKC", text).casefold())


def compact(text):
    return ' '.join(normalize("NFKC", text).casefold().split())


def read_pages(path):
    if path.suffix.lower() != '.pdf':
        payload = office_text(path) if path.suffix.lower() not in ('.md','.txt','.csv','.tsv') else path.read_text(encoding='utf-8-sig')
        return [payload]
    with fitz.open(path) as doc:
        if not 0 < len(doc) <= 80:
            raise ValueError('Expected one to eighty pages')
        page = doc[0]
        scale = min(1.2, 1000 / max(1, page.rect.width, page.rect.height))
        page.get_pixmap(matrix=fitz.Matrix(scale, scale)).save(path.with_name('preview.png'))
        if len(doc)>1:
            last = doc[-1]
            zoom = min(1.2, 1000 / max(1, last.rect.width, last.rect.height))
            last.get_pixmap(matrix=fitz.Matrix(zoom, zoom)).save(path.with_name('last.png'))
        return [page.get_text() for page in doc]


def measure(pages, screen, required):
    text = '\n'.join(pages)
    expected = Counter(words(screen))
    observed = Counter(words(text))
    missing = expected - observed
    blank = [i for i, page in enumerate(pages, 1) if not page.strip()]
    rendered = compact(text)
    absent = [token for token in required if compact(token) not in rendered]
    comparable = bool(expected or required)
    return dict(pages=len(pages), expected=sum(expected.values()),
                found=sum((expected & observed).values()), extracted=sum(observed.values()),
                missingCount=sum(missing.values()), examples=list(missing)[:5],
                blankPages=blank, requiredMissing=absent, comparable=comparable,
                replacementGlyphs=text.count('\ufffd'),
                **{'pass': bool(observed and comparable and not (missing or blank or absent or '\ufffd' in text))})


if __name__ == '__main__':
    data = json.loads(sys.stdin.buffer.read())
    allowed = ['print.pdf'] + ['document.'+ext for ext in 'pdf md txt csv tsv docx xlsx pptx odt ods odp'.split()]
    source, = [Path(name) for name in allowed if Path(name).is_file() and not Path(name).is_symlink()]
    print(json.dumps(measure(read_pages(source), data.get('text', ''), data.get('required', []))))
