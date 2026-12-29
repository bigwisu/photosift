const sharp = require('sharp');
const path = require('path');

/**
 * Image Scaler
 * Scales down large raster images to a maximum width/height while preserving EXIF metadata.
 */
class ImageScaler {
  constructor(
    defaultMaxDimension = parseInt(process.env.IMAGE_MAX_DIMENSION, 10) || 1920,
    defaultQuality = parseInt(process.env.IMAGE_SCALE_QUALITY, 10) || 85
  ) {
    this.defaultMaxDimension = defaultMaxDimension;
    this.defaultQuality = defaultQuality;
  }

  /**
   * Check if file extension is a scalable raster image.
   * Skips videos, GIFs (animation), BMPs, and unconverted HEICs.
   */
  isScalable(filename) {
    const ext = path.extname(filename).toLowerCase();
    return ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp';
  }

  /**
   * Scale down image buffer if either dimension exceeds maxDimension.
   * Preserves aspect ratio, auto-orients from EXIF, and keeps metadata.
   * @param {Buffer} inputBuffer
   * @param {string} filename
   * @param {Object} options - { maxDimension?: number, quality?: number }
   * @returns {Promise<{ buffer: Buffer, scaled: boolean, originalSize: number, newSize: number }>}
   */
  async scaleImage(inputBuffer, filename, options = {}) {
    const maxDimension = Math.min(Math.max(parseInt(options.maxDimension, 10) || this.defaultMaxDimension, 100), 10000);
    const quality = Math.min(Math.max(parseInt(options.quality, 10) || this.defaultQuality, 1), 100);
    const ext = path.extname(filename).toLowerCase();

    const metadata = await sharp(inputBuffer).metadata();
    const width = metadata.width || 0;
    const height = metadata.height || 0;

    if (!width || !height || (width <= maxDimension && height <= maxDimension)) {
      return {
        buffer: inputBuffer,
        scaled: false,
        originalSize: inputBuffer.length,
        newSize: inputBuffer.length
      };
    }

    let pipeline = sharp(inputBuffer)
      .rotate()
      .resize(maxDimension, maxDimension, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .withMetadata();

    if (ext === '.jpg' || ext === '.jpeg') {
      pipeline = pipeline.jpeg({ quality, mozjpeg: true });
    } else if (ext === '.png') {
      pipeline = pipeline.png({ compressionLevel: 9 });
    } else if (ext === '.webp') {
      pipeline = pipeline.webp({ quality });
    }

    const scaledBuffer = await pipeline.toBuffer();

    return {
      buffer: scaledBuffer,
      scaled: true,
      originalSize: inputBuffer.length,
      newSize: scaledBuffer.length
    };
  }
}

module.exports = ImageScaler;
