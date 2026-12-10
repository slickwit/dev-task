// Synthesized Web Audio API cues for voice dictation (zero external audio files)

function createAudioContext(): AudioContext | null {
	if (typeof window === "undefined") {
		return null;
	}
	const Ctx = window.AudioContext
		|| (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
	if (!Ctx) {
		return null;
	}
	try {
		return new Ctx();
	}
	catch {
		return null;
	}
}

function playToneSequence(
	tones: Array<{ freq: number; startOffset: number; duration: number; gain?: number; type?: OscillatorType }>,
) {
	const ctx = createAudioContext();
	if (!ctx) {
		return;
	}

	const now = ctx.currentTime;
	let maxEnd = now;

	for (const tone of tones) {
		const osc = ctx.createOscillator();
		const gainNode = ctx.createGain();
		const start = now + tone.startOffset;
		const end = start + tone.duration;
		const peakGain = tone.gain ?? 0.14;

		osc.type = tone.type ?? "sine";
		osc.frequency.setValueAtTime(tone.freq, start);

		// Smooth attack/release envelope to avoid speaker clicks
		gainNode.gain.setValueAtTime(0.0001, start);
		gainNode.gain.exponentialRampToValueAtTime(peakGain, start + 0.012);
		gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

		osc.connect(gainNode);
		gainNode.connect(ctx.destination);

		osc.start(start);
		osc.stop(end + 0.01);

		if (end > maxEnd) {
			maxEnd = end;
		}
	}

	const closeDelayMs = Math.ceil((maxEnd - now) * 1000) + 120;
	setTimeout(() => {
		void ctx.close().catch(() => {});
	}, closeDelayMs);
}

/** Crisp ascending dual-tone chime when microphone turns on. */
export function playMicStartBeep() {
	playToneSequence([
		{
			freq: 620,
			startOffset: 0,
			duration: 0.075,
			gain: 0.13,
		},
		{
			freq: 880,
			startOffset: 0.07,
			duration: 0.11,
			gain: 0.15,
		},
	]);
}

/** Soft descending tone when microphone turns off. */
export function playMicStopBeep() {
	playToneSequence([
		{
			freq: 660,
			startOffset: 0,
			duration: 0.075,
			gain: 0.12,
		},
		{
			freq: 440,
			startOffset: 0.07,
			duration: 0.11,
			gain: 0.11,
		},
	]);
}

/** Subtle low tone when recording/transcription fails. */
export function playMicErrorBeep() {
	playToneSequence([
		{
			freq: 240,
			startOffset: 0,
			duration: 0.14,
			gain: 0.12,
			type: "triangle",
		},
	]);
}
