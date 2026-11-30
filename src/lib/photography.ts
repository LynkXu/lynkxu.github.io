import type { ImageMetadata } from 'astro';
import exifr from 'exifr';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

export interface PhotoExif {
	Make?: string;
	Model?: string;
	ISO?: number;
	FNumber?: string | number;
	ExposureTime?: number;
	DateTimeOriginal?: Date | string;
	LensModel?: string;
}

export interface PhotographyImage extends ImageMetadata {
	exif: PhotoExif;
	isHeic: boolean;
	filename: string;
}

const imageModules = import.meta.glob<{ default: ImageMetadata }>(
	'/src/content/photography/*.{jpg,jpeg,png,webp,gif,heic,HEIC}',
	{ eager: true },
);

let cachedImagesPromise: Promise<PhotographyImage[]> | null = null;

async function loadPhotographyImages(): Promise<PhotographyImage[]> {
	const publicDir = path.join(process.cwd(), 'public');
	const convertedDir = path.join(publicDir, 'converted-heic');
	if (!fs.existsSync(convertedDir)) {
		fs.mkdirSync(convertedDir, { recursive: true });
	}

	const processedImagesAll = await Promise.all(
		Object.entries(imageModules).map(async ([filepath, img]) => {
			const absolutePath = path.join(process.cwd(), filepath);
			const filename = filepath.split('/').pop() || '';
			const isHeic = filename.toLowerCase().endsWith('.heic');

			let imageMetadata: ImageMetadata;

			if (isHeic) {
				const outputFilename = filename.replace(/\.(heic|HEIC)$/, '.webp');
				const outputPath = path.join(convertedDir, outputFilename);
				const publicPath = path.join('/converted-heic', outputFilename);

				if (!fs.existsSync(outputPath)) {
					try {
						await sharp(absolutePath)
							.toFormat('webp', { quality: 90 })
							.toFile(outputPath);
					} catch {
						console.warn(`Failed to convert HEIC: ${filepath}`);
					}
				}

				try {
					if (fs.existsSync(outputPath)) {
						const metadata = await sharp(outputPath).metadata();
						imageMetadata = {
							src: publicPath,
							width: metadata.width ?? 0,
							height: metadata.height ?? 0,
							format: 'webp',
						};
					} else {
						imageMetadata = { src: '', width: 0, height: 0, format: 'webp' };
					}
				} catch {
					console.warn(`Failed to read converted image metadata: ${outputPath}`);
					imageMetadata = { src: '', width: 0, height: 0, format: 'webp' };
				}
			} else {
				imageMetadata = img.default;
			}

			let exif: PhotoExif = {};
			try {
				const parsed = await exifr.parse(absolutePath, [
					'Make',
					'Model',
					'ISO',
					'FNumber',
					'ExposureTime',
					'DateTimeOriginal',
					'LensModel',
				]);
				exif = parsed || {};
				if (exif.FNumber) {
					let fNumber = Number(exif.FNumber).toFixed(1);
					if (fNumber.endsWith('.0')) {
						fNumber = fNumber.slice(0, -2);
					}
					exif.FNumber = fNumber;
				}
			} catch (e) {
				console.error(`Error reading EXIF for ${filepath}`, e);
			}

			return {
				...imageMetadata,
				exif,
				isHeic,
				filename,
			};
		}),
	);

	const processedImages = processedImagesAll.filter(
		(img) => img && typeof img.src === 'string' && img.src.length > 0,
	);

	processedImages.sort((a, b) => {
		const dateA = a.exif?.DateTimeOriginal ? new Date(a.exif.DateTimeOriginal).getTime() : 0;
		const dateB = b.exif?.DateTimeOriginal ? new Date(b.exif.DateTimeOriginal).getTime() : 0;
		if (dateA === dateB) {
			return b.filename.localeCompare(a.filename);
		}
		return dateB - dateA;
	});

	return processedImages;
}

export function getPhotographyImages(): Promise<PhotographyImage[]> {
	if (!cachedImagesPromise) {
		cachedImagesPromise = loadPhotographyImages();
	}
	return cachedImagesPromise;
}
