const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

/**
 * HEIC to JPEG Converter
 * Converts Apple HEIC/HEIF images to JPEG format
 * Preserves EXIF metadata during conversion
 */
class HeicConverter {
  constructor(quality = 90) {
    this.quality = quality;
  }

  /**
   * Check if file is HEIC/HEIF format
   */
  isHeic(filename) {
    const ext = path.extname(filename).toLowerCase();
    return ext === '.heic' || ext === '.heif';
  }

  /**
   * Convert HEIC buffer to JPEG buffer.
   * Tries Sharp first; falls back to `heif-convert` (libheif-examples) when Sharp's
   * prebuilt libvips lacks HEVC/libde265 support.
   * @param {Buffer} inputBuffer - HEIC file buffer
   * @param {string} originalFilename - Original filename
   * @returns {Object} - { buffer, filename, mimeType }
   */
  async convertToJpeg(inputBuffer, originalFilename) {
    const newFilename = originalFilename
      .replace(/\.heic$/i, '.jpg')
      .replace(/\.heif$/i, '.jpg');

    try {
      const jpegBuffer = await sharp(inputBuffer)
        .rotate()
        .withMetadata()
        .jpeg({
          quality: this.quality,
          mozjpeg: true
        })
        .toBuffer();

      return {
        buffer: jpegBuffer,
        filename: newFilename,
        mimeType: 'image/jpeg',
        originalFormat: 'heic'
      };
    } catch (sharpErr) {
      // Fallback to heif-convert CLI (uses system libheif + libde265)
      const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const tmpIn = path.join('/tmp', `heic_in_${unique}.heic`);
      const tmpOut = path.join('/tmp', `heic_out_${unique}.jpg`);

      try {
        await fs.promises.writeFile(tmpIn, inputBuffer);
        await execFileAsync('heif-convert', ['-q', String(this.quality), tmpIn, tmpOut]);
        const rawJpeg = await fs.promises.readFile(tmpOut);
        // Normalize orientation with Sharp while keeping EXIF/GPS metadata
        const jpegBuffer = await sharp(rawJpeg)
          .rotate()
          .withMetadata()
          .jpeg({ quality: this.quality, mozjpeg: true })
          .toBuffer();

        return {
          buffer: jpegBuffer,
          filename: newFilename,
          mimeType: 'image/jpeg',
          originalFormat: 'heic'
        };
      } catch (cliErr) {
        throw new Error(`HEIC conversion failed for ${originalFilename}: ${cliErr.message || sharpErr.message}`);
      } finally {
        fs.promises.unlink(tmpIn).catch(() => {});
        fs.promises.unlink(tmpOut).catch(() => {});
      }
    }
  }

  /**
   * Convert HEIC file from disk to JPEG buffer
   * @param {string} filePath - Path to HEIC file
   * @returns {Object} - { buffer, filename, mimeType }
   */
  async convertFile(filePath) {
    try {
      const buffer = await fs.promises.readFile(filePath);
      const filename = path.basename(filePath);
      return await this.convertToJpeg(buffer, filename);
    } catch (error) {
      throw new Error(`Failed to read HEIC file ${filePath}: ${error.message}`);
    }
  }

  /**
   * Get conversion statistics
   * @param {Buffer} originalBuffer - Original HEIC buffer
   * @param {Buffer} convertedBuffer - Converted JPEG buffer
   * @returns {Object} - Size comparison stats
   */
  getConversionStats(originalBuffer, convertedBuffer) {
    const originalSize = originalBuffer.length;
    const convertedSize = convertedBuffer.length;
    const savings = originalSize - convertedSize;
    const savingsPercent = ((savings / originalSize) * 100).toFixed(1);

    return {
      originalSize,
      convertedSize,
      savings,
      savingsPercent: parseFloat(savingsPercent)
    };
  }
}

module.exports = HeicConverter;
