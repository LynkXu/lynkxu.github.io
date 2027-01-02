import path from 'node:path';
import sharp from 'sharp';

export const REMOTE_IMAGE_DIMENSIONS_PATH = path.resolve('src/data/image-dimensions.json');

export function parsePositiveInt(value) {
	const num = Number.parseInt(String(value ?? ''), 10);
	return Number.isFinite(num) && num > 0 ? num : null;
}

export function normalizeDimensions(width, height) {
	const w = parsePositiveInt(width);
	const h = parsePositiveInt(height);
	return w && h ? { width: w, height: h } : null;
}

/**
 * Convert sharp metadata into display-oriented width/height, swapping dimensions
 * for EXIF orientations 5-8.
 */
export function extractDisplayDimensions(metadata) {
	const dims = normalizeDimensions(metadata?.width, metadata?.height);
	if (!dims) return null;
	const rotated = typeof metadata?.orientation === 'number' && metadata.orientation >= 5;
	return rotated ? { width: dims.height, height: dims.width } : dims;
}

export async function readImageDimensions(input) {
	try {
		const metadata = await sharp(input).metadata();
		return extractDisplayDimensions(metadata);
	} catch {
		return null;
	}
}
