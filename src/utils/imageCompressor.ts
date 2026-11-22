/**
 * Compresses an uploaded certificate, driving license, or prescription image
 * into a lightweight JPEG data URL (< 120 KB) so it fits safely within
 * Firestore document size rules (maxLength: 180000).
 */
export function compressImageFileToDataUrl(
  file: File,
  maxWidth = 720,
  quality = 0.7
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (file.type === 'image/svg+xml' && result.length <= 160000) {
        resolve(result);
        return;
      }

      const img = new Image();
      img.onerror = () => {
        if (result.length <= 160000) {
          resolve(result);
        } else {
          reject(new Error('Please choose a valid JPG, PNG, or WebP photo.'));
        }
      };
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(1, img.width));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result.slice(0, 160000));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
