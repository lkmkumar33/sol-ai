import * as RNFS from '@dr.pogodin/react-native-fs';
import {Buffer} from 'buffer';
import {zipSync, strToU8} from 'fflate';
import {extractDocumentText} from '../documentExtraction';

it('decodes DOCX entities once', async () => {
  const xml = '<w:p><w:t>Type &amp;lt;b&amp;gt; for bold</w:t></w:p>';
  const zip = zipSync({'word/document.xml': strToU8(xml)});
  (RNFS.readFile as jest.Mock).mockResolvedValueOnce(
    Buffer.from(zip).toString('base64'),
  );
  expect(await extractDocumentText('f', 'a.docx')).toBe(
    'Type &lt;b&gt; for bold',
  );
});
