import {Alert, NativeModules, Platform} from 'react-native';
import {Buffer} from 'buffer';
import * as RNFS from '@dr.pogodin/react-native-fs';
import Share from 'react-native-share';
import {buildDocument, parseMarkdown, DocFormat} from './docBuilders';

const MIME: Record<DocFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export async function shareDocument(markdown: string, format: DocFormat) {
  try {
    const name = `SolAI-${Date.now()}.${format}`;
    const path = `${RNFS.CachesDirectoryPath}/${name}`;
    if (format === 'pdf' && Platform.OS === 'android') {
      await NativeModules.PdfExport.create(
        JSON.stringify(parseMarkdown(markdown)),
        path,
      );
    } else {
      const bytes = buildDocument(markdown, format);
      await RNFS.writeFile(
        path,
        Buffer.from(bytes).toString('base64'),
        'base64',
      );
    }
    await Share.open({
      url: `file://${path}`,
      type: MIME[format],
      filename: name,
      failOnCancel: false,
    });
  } catch (error) {
    Alert.alert(
      'Export failed',
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** The format a chat request asks for, e.g. "make an excel of my expenses". */
export function requestedFormat(prompt: string): DocFormat | null {
  if (
    !/\b(make|create|generate|export|save|prepare|give me|banao|bana do)\b|बनाओ|बना दो/i.test(
      prompt,
    )
  ) {
    return null;
  }
  if (/\b(excel|xlsx|spreadsheet)\b/i.test(prompt)) {
    return 'xlsx';
  }
  if (/\b(ppt|pptx|powerpoint|slides)\b/i.test(prompt)) {
    return 'pptx';
  }
  if (/\bpdf\b/i.test(prompt)) {
    return 'pdf';
  }
  return /\b(docx|word (file|document|doc))\b/i.test(prompt) ? 'docx' : null;
}
