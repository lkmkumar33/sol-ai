// Mock RNFS with our expected path first
const mockDocumentPath = '/mock/documents';
jest.mock('@dr.pogodin/react-native-fs', () => ({
  exists: jest.fn(),
  mkdir: jest.fn(),
  downloadFile: jest.fn(),
  unlink: jest.fn(),
  readDir: jest.fn(),
  DocumentDirectoryPath: '/mock/documents',
}));

import * as RNFS from '@dr.pogodin/react-native-fs';
import {
  downloadStudioThumbnail,
  deleteStudioThumbnail,
  localThumbnailExists,
  getLocalThumbnailPath,
  cleanupOrphanedThumbnails,
  getAbsoluteThumbnailPath,
} from '../imageUtils';

const mockRNFS = RNFS as jest.Mocked<typeof RNFS>;

describe('imageUtils', () => {
  const mockStudioId = 'test-studio-123';
  const mockImageUrl = 'https://example.com/image.jpg';
  const expectedLocalPath = `${mockDocumentPath}/studio-images/${mockStudioId}_thumbnail.jpg`;
  const expectedFilename = `${mockStudioId}_thumbnail.jpg`;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('downloadStudioThumbnail', () => {
    it('should create directory and download image successfully', async () => {
      // Setup mocks
      mockRNFS.exists.mockResolvedValueOnce(false); // Directory doesn't exist
      mockRNFS.mkdir.mockResolvedValueOnce(undefined);
      mockRNFS.exists.mockResolvedValueOnce(false); // File doesn't exist
      mockRNFS.downloadFile.mockReturnValueOnce({
        jobId: 1,
        promise: Promise.resolve({statusCode: 200}),
      } as any);

      // Execute
      const result = await downloadStudioThumbnail(mockStudioId, mockImageUrl);

      // Verify
      expect(mockRNFS.mkdir).toHaveBeenCalledWith(
        `${mockDocumentPath}/studio-images`,
      );
      expect(mockRNFS.downloadFile).toHaveBeenCalledWith({
        fromUrl: mockImageUrl,
        toFile: expectedLocalPath,
        background: false,
        discretionary: false,
        progressInterval: 1000,
      });
      expect(result).toBe(expectedFilename);
    });

    it('should return existing file path if image already exists', async () => {
      // Setup mocks
      mockRNFS.exists.mockResolvedValueOnce(true); // Directory exists
      mockRNFS.exists.mockResolvedValueOnce(true); // File exists

      // Execute
      const result = await downloadStudioThumbnail(mockStudioId, mockImageUrl);

      // Verify
      expect(mockRNFS.downloadFile).not.toHaveBeenCalled();
      expect(result).toBe(expectedFilename);
    });

    it('should throw error if download fails', async () => {
      // Setup mocks
      mockRNFS.exists.mockResolvedValueOnce(true); // Directory exists
      mockRNFS.exists.mockResolvedValueOnce(false); // File doesn't exist
      mockRNFS.downloadFile.mockReturnValueOnce({
        jobId: 1,
        promise: Promise.resolve({statusCode: 404}),
      } as any);

      // Execute & Verify
      await expect(
        downloadStudioThumbnail(mockStudioId, mockImageUrl),
      ).rejects.toThrow('Download failed with status: 404');
    });
  });

  describe('deleteStudioThumbnail', () => {
    it('should delete existing file', async () => {
      // Setup mocks
      mockRNFS.exists.mockResolvedValueOnce(true);
      mockRNFS.unlink.mockResolvedValueOnce(undefined);

      // Execute
      await deleteStudioThumbnail(expectedFilename);

      // Verify
      expect(mockRNFS.exists).toHaveBeenCalledWith(expectedLocalPath);
      expect(mockRNFS.unlink).toHaveBeenCalledWith(expectedLocalPath);
    });

    it('should not fail if file does not exist', async () => {
      // Setup mocks
      mockRNFS.exists.mockResolvedValueOnce(false);

      // Execute
      await deleteStudioThumbnail(expectedFilename);

      // Verify
      expect(mockRNFS.exists).toHaveBeenCalledWith(expectedLocalPath);
      expect(mockRNFS.unlink).not.toHaveBeenCalled();
    });
  });

  describe('localThumbnailExists', () => {
    it('should return true if file exists', async () => {
      mockRNFS.exists.mockResolvedValueOnce(true);

      const result = await localThumbnailExists(expectedFilename);

      expect(result).toBe(true);
      expect(mockRNFS.exists).toHaveBeenCalledWith(expectedLocalPath);
    });

    it('should return false if file does not exist', async () => {
      mockRNFS.exists.mockResolvedValueOnce(false);

      const result = await localThumbnailExists(expectedFilename);

      expect(result).toBe(false);
    });
  });

  describe('getLocalThumbnailPath', () => {
    it('should return filename if file exists', async () => {
      mockRNFS.exists.mockResolvedValueOnce(true);

      const result = await getLocalThumbnailPath(mockStudioId, mockImageUrl);

      expect(result).toBe(expectedFilename);
    });

    it('should return null if file does not exist', async () => {
      mockRNFS.exists.mockResolvedValueOnce(false);

      const result = await getLocalThumbnailPath(mockStudioId, mockImageUrl);

      expect(result).toBe(null);
    });
  });

  describe('cleanupOrphanedThumbnails', () => {
    it('should remove thumbnails for inactive studio IDs', async () => {
      const activeStudioIds = ['studio-1', 'studio-2'];
      const mockFiles = [
        {
          name: 'studio-1_thumbnail.jpg',
          path: '/path/studio-1_thumbnail.jpg',
          isFile: () => true,
        },
        {
          name: 'studio-2_thumbnail.png',
          path: '/path/studio-2_thumbnail.png',
          isFile: () => true,
        },
        {
          name: 'studio-3_thumbnail.jpg',
          path: '/path/studio-3_thumbnail.jpg',
          isFile: () => true,
        }, // Orphaned
        {
          name: 'other-file.txt',
          path: '/path/other-file.txt',
          isFile: () => true,
        },
      ];

      mockRNFS.exists.mockResolvedValueOnce(true); // Directory exists
      mockRNFS.readDir.mockResolvedValueOnce(mockFiles as any);
      mockRNFS.unlink.mockResolvedValue(undefined);

      await cleanupOrphanedThumbnails(activeStudioIds);

      // Should only delete the orphaned thumbnail
      expect(mockRNFS.unlink).toHaveBeenCalledTimes(1);
      expect(mockRNFS.unlink).toHaveBeenCalledWith(
        '/path/studio-3_thumbnail.jpg',
      );
    });

    it('should handle missing directory gracefully', async () => {
      mockRNFS.exists.mockResolvedValueOnce(false); // Directory doesn't exist
      (mockRNFS as any).readDir = jest.fn();

      await cleanupOrphanedThumbnails(['studio-1']);

      expect((mockRNFS as any).readDir).not.toHaveBeenCalled();
      expect(mockRNFS.unlink).not.toHaveBeenCalled();
    });
  });

  describe('thumbnail paths stay inside studio-images', () => {
    const UNSAFE_NAMES = [
      '..',
      '../..',
      '/etc/hosts',
      'file:///data/local/tmp/x',
      '',
      'a\u0000b.jpg',
    ];

    it.each(UNSAFE_NAMES)('%j has no absolute path', name => {
      expect(getAbsoluteThumbnailPath(name)).toBeNull();
    });

    it('a plain name maps into studio-images', () => {
      expect(getAbsoluteThumbnailPath(expectedFilename)).toBe(
        expectedLocalPath,
      );
    });

    it.each(UNSAFE_NAMES)('%j is neither checked nor deleted', async name => {
      mockRNFS.exists.mockResolvedValue(true);
      await deleteStudioThumbnail(name);
      expect(await localThumbnailExists(name)).toBe(false);
      expect(mockRNFS.exists).not.toHaveBeenCalled();
      expect(mockRNFS.unlink).not.toHaveBeenCalled();
    });

    it.each(['https://h/a.b/../x', 'https://h/a.b//etc/hosts'])(
      'download from %s throws before touching disk',
      async url => {
        await expect(
          downloadStudioThumbnail(mockStudioId, url),
        ).rejects.toThrow('Invalid thumbnail filename');
        expect(mockRNFS.exists).not.toHaveBeenCalled();
        expect(mockRNFS.downloadFile).not.toHaveBeenCalled();
      },
    );
  });
});
