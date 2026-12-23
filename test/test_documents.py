import unittest
import tempfile
import sys
from pathlib import Path
from zipfile import ZipFile

sys.path.insert(0, str(Path('src/repo').resolve()))
from measure import measure
from office import office_text


class Documents(unittest.TestCase):
    def test_unicode_and_duplicates(self):
        self.assertTrue(measure(['Résumé café 中文'], 'résumé café 中文', [])['pass'])
        self.assertFalse(measure(['TAX'], 'TAX TAX', [])['pass'])
        self.assertFalse(measure(['Invoice', ''], 'Invoice', [])['pass'])
        self.assertFalse(measure(['Signed'], '', [])['pass'])
        self.assertTrue(measure(['Signed'], '', ['Signed'])['pass'])
        self.assertFalse(measure(['Account 5'], '', ['Account 6'])['pass'])

    def test_office_content(self):
        for member, xml in [('word/document.xml', '<p><t>Signed</t></p>'),
                            ('ppt/slides/slide1.xml', '<p><t>Signed</t></p>'),
                            ('xl/worksheets/sheet1.xml', '<c t="s"><v>0</v></c>'),
                            ('content.xml', '<p>Signed</p>')]:
            with self.subTest(member=member), tempfile.TemporaryDirectory() as temp:
                path = Path(temp)/'test.zip'
                with ZipFile(path,'w') as archive:
                    archive.writestr(member, xml)
                    if member.startswith('xl/'):
                        archive.writestr('xl/sharedStrings.xml','<sst><si><t>Signed</t></si></sst>')
                self.assertEqual(office_text(path), 'Signed')

