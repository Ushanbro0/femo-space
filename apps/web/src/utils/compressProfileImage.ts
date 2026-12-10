export async function compressProfileImage(file: File, maxBytes = 2 * 1024 * 1024): Promise<File> {
    if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
    if (file.size <= maxBytes) return file;
    if (typeof createImageBitmap === 'undefined') {
        throw new Error('This browser cannot compress the selected image. Please choose an image smaller than 2 MB.');
    }

    const bitmap = await createImageBitmap(file);
    try {
        let scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
        let quality = 0.82;
        for (let attempt = 0; attempt < 8; attempt++) {
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Could not process this image.');
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const blob: Blob = await new Promise((resolve, reject) => {
                canvas.toBlob(value => value ? resolve(value) : reject(new Error('Image compression failed.')), 'image/jpeg', quality);
            });
            if (blob.size <= maxBytes) {
                const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
                return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
            }
            if (quality > 0.55) quality -= 0.1;
            else { quality = 0.72; scale *= 0.8; }
        }
        throw new Error('Image is too large to compress. Please choose another image.');
    } finally {
        bitmap.close();
    }
}
