export const neuralAudioPlayer = {
  play: jest.fn().mockResolvedValue(undefined),
  stop: jest.fn().mockResolvedValue(undefined),
};

export const stripMarkdown = (text: string): string =>
  text.replace(/[*_`#]+/g, '');
