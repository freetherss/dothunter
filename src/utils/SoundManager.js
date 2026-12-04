/**
 * Web Audio API 기반의 레트로 사운드 매니저 (외부 오디오 파일 없이 즉시 재생)
 */
export default class SoundManager {
    constructor() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = AudioCtx ? new AudioCtx() : null;
        this.muted = false;
    }

    _playTone(freq, duration, type = 'square', volume = 0.08, slideTo = null) {
        if (!this.ctx || this.muted) return;
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        if (slideTo) {
            osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
        }

        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playShoot() { this._playTone(600, 0.08, 'square', 0.06, 200); }
    playMagic() { this._playTone(440, 0.15, 'sine', 0.08, 880); }
    playSword() { this._playTone(300, 0.1, 'sawtooth', 0.07, 100); }
    playHit() { this._playTone(150, 0.07, 'triangle', 0.08, 60); }
    playPlayerHit() { this._playTone(120, 0.2, 'sawtooth', 0.1, 40); }
    playPickup() { this._playTone(520, 0.12, 'sine', 0.08, 1040); }
    playGachaTick() { this._playTone(750, 0.04, 'square', 0.05, 900); }
    playLevelUp() {
        if (!this.ctx || this.muted) return;
        [440, 554.37, 659.25].forEach((freq, i) => {
            setTimeout(() => this._playTone(freq, 0.14, 'sine', 0.1), i * 80);
        });
    }

    playFanfare() {
        if (!this.ctx || this.muted) return;
        const notes = [523.25, 659.25, 783.99, 1046.5]; // 도-미-솔-높은도
        notes.forEach((freq, i) => {
            setTimeout(() => {
                this._playTone(freq, i === 3 ? 0.4 : 0.12, 'triangle', 0.12);
            }, i * 110);
        });
    }

    playCrit() {
        if (!this.ctx || this.muted) return;
        this._playTone(880, 0.06, 'square', 0.08, 1320);
        setTimeout(() => this._playTone(1320, 0.08, 'triangle', 0.09, 660), 45);
    }

    playDash() {
        this._playTone(520, 0.12, 'sawtooth', 0.07, 140);
    }

    playJackpot() {
        if (!this.ctx || this.muted) return;
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
        notes.forEach((freq, i) => {
            setTimeout(() => {
                this._playTone(freq, i === 5 ? 0.45 : 0.1, 'triangle', 0.13);
            }, i * 75);
        });
    }

    playFail() {
        if (!this.ctx || this.muted) return;
        this._playTone(220, 0.18, 'sawtooth', 0.1, 150);
        setTimeout(() => this._playTone(150, 0.25, 'sawtooth', 0.1, 95), 140);
    }

    playReroll() {
        if (!this.ctx || this.muted) return;
        [480, 640, 820].forEach((freq, i) => {
            setTimeout(() => this._playTone(freq, 0.05, 'square', 0.06), i * 45);
        });
    }
}
