export type ChessSoundKind = 'move' | 'capture' | 'check' | 'castle' | 'gameEnd';

type SampleKey = 'move' | 'capture' | 'notify';

const SAMPLE_URLS: Record<SampleKey, string> = {
	move: '/chess/sounds/Move.mp3',
	capture: '/chess/sounds/Capture.mp3',
	notify: '/chess/sounds/GenericNotify.mp3',
};

let audioCtx: AudioContext | null = null;
const bufferCache = new Map<SampleKey, Promise<AudioBuffer | null>>();

function getContext(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	const Ctor =
		window.AudioContext ||
		(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
	if (!Ctor) return null;
	if (!audioCtx) {
		audioCtx = new Ctor();
	}
	if (audioCtx.state === 'suspended') {
		void audioCtx.resume().catch(() => {});
	}
	return audioCtx;
}

function loadSample(ctx: AudioContext, key: SampleKey): Promise<AudioBuffer | null> {
	const existing = bufferCache.get(key);
	if (existing) return existing;

	const promise = fetch(SAMPLE_URLS[key], { credentials: 'same-origin' })
		.then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
		.then((arr) => ctx.decodeAudioData(arr))
		.catch(() => {
			bufferCache.delete(key);
			return null;
		});

	bufferCache.set(key, promise);
	return promise;
}

function playBuffer(ctx: AudioContext, buffer: AudioBuffer, offsetSec = 0, volume = 0.75): void {
	const source = ctx.createBufferSource();
	const gain = ctx.createGain();
	source.buffer = buffer;
	gain.gain.value = volume;
	source.connect(gain);
	gain.connect(ctx.destination);
	source.start(ctx.currentTime + offsetSec);
}

/**
 * Plays authentic recorded wood chess sounds (Lichess standard set) fetched
 * same-origin and decoded once into Web Audio buffers for zero-latency playback.
 */
export function playChessSound(kind: ChessSoundKind, muted = false): void {
	if (muted) return;
	const ctx = getContext();
	if (!ctx) return;

	if (kind === 'castle') {
		void loadSample(ctx, 'move').then((buf) => {
			if (!buf) return;
			playBuffer(ctx, buf, 0, 0.75);
			playBuffer(ctx, buf, 0.11, 0.65);
		});
		return;
	}

	if (kind === 'check') {
		void Promise.all([loadSample(ctx, 'move'), loadSample(ctx, 'notify')]).then(([mv, nt]) => {
			if (mv) playBuffer(ctx, mv, 0, 0.7);
			if (nt) playBuffer(ctx, nt, 0.05, 0.55);
		});
		return;
	}

	const key: SampleKey =
		kind === 'capture' ? 'capture' : kind === 'gameEnd' ? 'notify' : 'move';

	void loadSample(ctx, key).then((buf) => {
		if (buf) playBuffer(ctx, buf, 0, kind === 'gameEnd' ? 0.65 : 0.78);
	});
}
