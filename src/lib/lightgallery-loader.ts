type LightGalleryFn = (el: HTMLElement, options?: Record<string, unknown>) => void;

let lightGalleryPromise: Promise<LightGalleryFn | null> | null = null;

function getGlobalLightGallery(): LightGalleryFn | null {
	const candidate = (window as typeof window & { lightGallery?: unknown }).lightGallery;
	return typeof candidate === 'function' ? (candidate as LightGalleryFn) : null;
}

export function loadLightGallery(): Promise<LightGalleryFn | null> {
	const ready = getGlobalLightGallery();
	if (ready) return Promise.resolve(ready);
	if (lightGalleryPromise) return lightGalleryPromise;

	lightGalleryPromise = new Promise((resolve) => {
		const cssHref = '/lightgallery/css/lightgallery.min.css';
		if (!document.querySelector(`link[href="${cssHref}"]`)) {
			const link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = cssHref;
			document.head.appendChild(link);
		}

		const scriptSrc = '/lightgallery/js/lightgallery.min.js';
		const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${scriptSrc}"]`);
		if (existingScript) {
			if (getGlobalLightGallery()) {
				resolve(getGlobalLightGallery());
				return;
			}
			existingScript.addEventListener('load', () => resolve(getGlobalLightGallery()), { once: true });
			existingScript.addEventListener(
				'error',
				() => {
					lightGalleryPromise = null;
					resolve(null);
				},
				{ once: true },
			);
			return;
		}

		const script = document.createElement('script');
		script.src = scriptSrc;
		script.async = true;
		script.onload = () => resolve(getGlobalLightGallery());
		script.onerror = () => {
			lightGalleryPromise = null;
			resolve(null);
		};
		document.body.appendChild(script);
	});

	return lightGalleryPromise;
}
