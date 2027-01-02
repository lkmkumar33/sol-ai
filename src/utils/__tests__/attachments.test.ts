import {
  attachmentBudget,
  readAttachments,
  withAttachments,
  withoutAttachments,
} from '../attachments';

describe('attachments', () => {
  const metadata = {
    attachments: [{name: 'a.txt', text: 'hello', truncated: true}],
  };

  it('adds file text for the model and can remove it again', () => {
    const content = withAttachments('Summarise', metadata);
    expect(content).toContain('a.txt (only the first part)');
    expect(content).toContain('hello');
    expect(withoutAttachments(content)).toBe('Summarise');
  });

  it('leaves a message without files unchanged', () => {
    expect(withAttachments('Hi', {})).toBe('Hi');
  });

  it('drops malformed entries', () => {
    expect(readAttachments({attachments: [null, {name: 1}]})).toEqual([]);
  });

  it('limits text by context size', () => {
    expect(attachmentBudget(2048)).toBe(4096);
    expect(attachmentBudget()).toBe(8000);
    expect(attachmentBudget(200000)).toBe(60000);
  });
});
