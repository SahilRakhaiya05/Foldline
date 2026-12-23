import zipfile
from xml.etree import ElementTree as ET


def parse(archive, name):
    raw = archive.read(name)
    if b'<!' in raw.replace(b'\0', b''):
        raise ValueError('Unsupported XML declaration')
    return ET.fromstring(raw)


def tag(node):
    return node.tag.split('}')[-1]


def spreadsheet(archive, names):
    shared = []
    if 'xl/sharedStrings.xml' in names:
        shared = [''.join(node.itertext()) for node in parse(archive, 'xl/sharedStrings.xml')]
    for name in names:
        if not name.startswith('xl/worksheets/sheet') or not name.endswith('.xml'):
            continue
        for cell in parse(archive, name).iter():
            if tag(cell) != 'c':
                continue
            for value in cell.iter():
                if tag(value) in ('v', 't') and value.text:
                    yield shared[int(value.text)] if cell.get('t') == 's' else value.text


def office_text(path):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        if len(names) > 2000 or sum(i.file_size for i in archive.infolist()) > 16777216:
            raise ValueError('Office document exceeds extraction limits')
        if 'content.xml' in names:
            return ' '.join(parse(archive, 'content.xml').itertext())
        if any(n.startswith('xl/') for n in names):
            return '\n'.join(spreadsheet(archive, names))
        parts = [n for n in names if n == 'word/document.xml'
                 or (n.startswith('ppt/slides/slide') and n.endswith('.xml'))]
        return '\n'.join(''.join(p.itertext()) for name in parts
                         for p in parse(archive, name).iter() if tag(p) == 'p')
