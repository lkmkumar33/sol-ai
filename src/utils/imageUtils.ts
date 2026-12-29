import * as RNFS from '@dr.pogodin/react-native-fs';

import {isSafePathSegment} from './pathGuard';

/**
 * Utility functions for downloading and managing studio thumbnail images
 */

const STUDIO_IMAGES_DIR = `${RNFS.DocumentDirectoryPath}/studio-images`;

/**
 * Check if a thumbnail URL is a local filename (not a remote URL)
 */
export const isLocalThumbnailPath = (thumbnailUrl: string): boolean => {
  return (
    !thumbnailUrl.startsWith('http://') && !thumbnailUrl.startsWith('https://')
  );
};

/**
 * Check if a thumbnail URL is a remote HTTP/HTTPS URL
 */
export const isRemoteThumbnailUrl = (thumbnailUrl: string): boolean => {
  return (
    thumbnailUrl.startsWith('http://') || thumbnailUrl.startsWith('https://')
  );
};

/**
 * Convert a thumbnail filename to a full file:// URI for React Native Image component
 * @param filename - Filename like "studioId_thumbnail.jpg"
 * @returns Full file:// URI like "file:///path/to/documents/studio-images/studioId_thumbnail.jpg"
 */
export const getFullThumbnailUri = (filename: string): string => {
  if (isRemoteThumbnailUrl(filename)) {
    return filename; // Return remote URLs as-is
  }

  // Convert filename to full file:// URI
  const fullPath = `${STUDIO_IMAGES_DIR}/${filename}`;
  return `file://${fullPath}`;
};

/**
 * Get the absolute file system path from a thumbnail filename (for file operations)
 * @param filename - Filename like "studioId_thumbnail.jpg"
 * @returns Absolute file system path, or null when the filename is not a plain file name
 */
export const getAbsoluteThumbnailPath = (filename: string): string | null =>
  isSafePathSegment(filename) ? `${STUDIO_IMAGES_DIR}/${filename}` : null;

/**
 * Ensure the studio images directory exists
 */
const ensureStudioImagesDirectory = async (): Promise<void> => {
  try {
    const exists = await RNFS.exists(STUDIO_IMAGES_DIR);
    if (!exists) {
      await RNFS.mkdir(STUDIO_IMAGES_DIR);
      console.log('Created studio images directory:', STUDIO_IMAGES_DIR);
    }
  } catch (error) {
    console.error('Failed to create studio images directory:', error);
    throw error;
  }
};

/**
 * Extract file extension from URL, default to jpg if not found
 */
const getFileExtension = (url: string): string => {
  const urlParts = url.split('.');
  return urlParts.length > 1 ? urlParts.pop()?.split('?')[0] || 'jpg' : 'jpg';
};

/**
 * Generate thumbnail filename for a studio
 */
const generateThumbnailFilename = (
  studioId: string,
  originalUrl: string,
): string => {
  const extension = getFileExtension(originalUrl);
  return `${studioId}_thumbnail.${extension}`;
};

/**
 * Download a thumbnail image from a URL and save it locally
 * @param studioId - The ID of the studio
 * @param imageUrl - The remote URL of the image
 * @returns Promise<string> - The filename of the downloaded image (for storage)
 */
export const downloadStudioThumbnail = async (
  studioId: string,
  imageUrl: string,
): Promise<string> => {
  try {
    const filename = generateThumbnailFilename(studioId, imageUrl);
    const absolutePath = getAbsoluteThumbnailPath(filename);
    if (!absolutePath) {
      throw new Error(`Invalid thumbnail filename: ${filename}`);
    }

    await ensureStudioImagesDirectory();

    // Check if file already exists
    const exists = await RNFS.exists(absolutePath);
    if (exists) {
      console.log('Thumbnail already exists locally:', absolutePath);
      return filename; // Return filename for storage
    }

    console.log('Downloading thumbnail:', imageUrl, 'to:', absolutePath);

    // Download the image
    const downloadResult = await RNFS.downloadFile({
      fromUrl: imageUrl,
      toFile: absolutePath,
      background: false,
      discretionary: false,
      progressInterval: 1000,
    }).promise;

    if (downloadResult.statusCode === 200) {
      console.log('Successfully downloaded thumbnail:', absolutePath);
      return filename; // Return filename for storage
    } else {
      throw new Error(
        `Download failed with status: ${downloadResult.statusCode}`,
      );
    }
  } catch (error) {
    console.error('Failed to download studio thumbnail:', error);
    throw error;
  }
};

/**
 * Delete a local thumbnail image
 * @param filename - The thumbnail filename like "studioId_thumbnail.jpg"
 */
export const deleteStudioThumbnail = async (
  filename: string,
): Promise<void> => {
  if (isRemoteThumbnailUrl(filename)) {
    return;
  }
  try {
    const absolutePath = getAbsoluteThumbnailPath(filename);
    if (!absolutePath) {
      console.warn('Skipped deleting invalid thumbnail filename:', filename);
      return;
    }

    const exists = await RNFS.exists(absolutePath);
    if (exists) {
      await RNFS.unlink(absolutePath);
      console.log('Deleted local thumbnail:', absolutePath);
    }
  } catch (error) {
    console.error('Failed to delete local thumbnail:', error);
    // Don't throw error for cleanup operations
  }
};

/**
 * Check if a local thumbnail exists
 * @param filename - The thumbnail filename like "studioId_thumbnail.jpg"
 * @returns Promise<boolean> - Whether the file exists
 */
export const localThumbnailExists = async (
  filename: string,
): Promise<boolean> => {
  try {
    const absolutePath = getAbsoluteThumbnailPath(filename);
    return absolutePath ? await RNFS.exists(absolutePath) : false;
  } catch (error) {
    console.error('Failed to check if local thumbnail exists:', error);
    return false;
  }
};

/**
 * Get the local thumbnail filename for a studio if it exists
 * @param studioId - The ID of the studio
 * @param originalUrl - The original remote URL (used to determine file extension)
 * @returns Promise<string | null> - The filename if it exists, null otherwise
 */
export const getLocalThumbnailPath = async (
  studioId: string,
  originalUrl: string,
): Promise<string | null> => {
  try {
    const filename = generateThumbnailFilename(studioId, originalUrl);
    const exists = await localThumbnailExists(filename);
    return exists ? filename : null;
  } catch (error) {
    console.error('Failed to get local thumbnail path:', error);
    return null;
  }
};

/**
 * Clean up all orphaned thumbnail images (images without corresponding studios)
 * @param activeStudioIds - Array of currently active studio IDs
 */
export const cleanupOrphanedThumbnails = async (
  activeStudioIds: string[],
): Promise<void> => {
  try {
    const exists = await RNFS.exists(STUDIO_IMAGES_DIR);
    if (!exists) {
      return;
    }

    const files = await RNFS.readDir(STUDIO_IMAGES_DIR);
    const activeIdSet = new Set(activeStudioIds);

    for (const file of files) {
      if (file.isFile() && file.name.includes('_thumbnail.')) {
        // Extract studio ID from filename (format: studioId_thumbnail.ext)
        const studioId = file.name.split('_thumbnail.')[0];

        if (!activeIdSet.has(studioId)) {
          console.log('Cleaning up orphaned thumbnail:', file.path);
          await RNFS.unlink(file.path);
        }
      }
    }
  } catch (error) {
    console.error('Failed to cleanup orphaned thumbnails:', error);
    // Don't throw error for cleanup operations
  }
};
