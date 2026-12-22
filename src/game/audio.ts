import { VehicleKind, WeatherType } from './types';

/**
 * Diurnal urban activity factor (0.08–1.0) driven by HUD `timeOfDayHours`.
 * Scales down late at night (23:00–05:00) and peaks during daytime market/campus hours (09:00–17:00).
 */
export function getUrbanActivityFactor(timeOfDayHours: number): number {
  const h = ((timeOfDayHours % 24) + 24) % 24;
  if (h >= 23 || h < 5) {
    // Late night quiet hours
    return 0.08;
  }
  if (h < 8.5) {
    // Dawn & morning commute ramp-up (05:00 -> 08:30)
    const t = (h - 5) / 3.5;
    return 0.08 + 0.72 * (0.5 - 0.5 * Math.cos(t * Math.PI));
  }
  if (h <= 16.5) {
    // Peak daylight market, traffic & campus hours (08:30 -> 16:30)
    const peakWave = Math.sin(((h - 8.5) / 8.0) * Math.PI);
    return 0.8 + 0.2 * peakWave;
  }
  if (h <= 20.5) {
    // Evening bazar & commute sustain (16:30 -> 20:30)
    const t = (h - 16.5) / 4.0;
    return 0.8 - 0.22 * t;
  }
  // Night wind-down (20:30 -> 23:00)
  const t = (h - 20.5) / 2.5;
  return 0.58 - 0.5 * (0.5 - 0.5 * Math.cos(t * Math.PI));
}

export class HabiganjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private thunderNoiseBuf: AudioBuffer | null = null;
  private cityGain: GainNode | null = null;
  private ambientPadGain: GainNode | null = null;

  private masterVolume = 0.75;
  private musicVolume = 0.55;
  private sfxVolume = 0.85;
  private muted = false;
  private stepTimer = 0;
  private lastFootstepMs = 0;
  private ambientHornTimer = 3.5;
  private ambientVoiceTimer = 2.2;
  private pendingThunder: { remaining: number; intensity: number }[] = [];

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    // Continuous Engine Synth (routed through SFX bus)
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 240;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start();

    // Procedural Noise Buffer for Rain & Distant City Ambience
    const bufLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.5;
    }

    // Monsoon Rain Layer
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1400;
    rainFilter.Q.value = 0.6;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxGain);
    rainSrc.start();

    // Dynamic Monsoon Wind Gust Layer
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windSrc.start();

    // Longer brown-ish thunder buffer (4.5s) reused across strikes
    const tLen = Math.floor(this.ctx.sampleRate * 4.5);
    this.thunderNoiseBuf = this.ctx.createBuffer(1, tLen, this.ctx.sampleRate);
    const tData = this.thunderNoiseBuf.getChannelData(0);
    let tLast = 0;
    for (let i = 0; i < tLen; i++) {
      const white = Math.random() * 2 - 1;
      tLast = (tLast + 0.08 * white) / 1.08;
      tData[i] = tLast * 3.2;
    }

    // Habiganj Urban City Hum (scaled dynamically by timeOfDayHours)
    const citySrc = this.ctx.createBufferSource();
    citySrc.buffer = noiseBuf;
    citySrc.loop = true;
    const cityFilter = this.ctx.createBiquadFilter();
    cityFilter.type = 'lowpass';
    cityFilter.frequency.value = 300;
    this.cityGain = this.ctx.createGain();
    this.cityGain.gain.value = 0.032;
    citySrc.connect(cityFilter);
    cityFilter.connect(this.cityGain);
    this.cityGain.connect(this.sfxGain);
    citySrc.start();

    // Warm Cinematic Atmospheric Pad (Music channel)
    this.ambientPadGain = this.ctx.createGain();
    this.ambientPadGain.gain.value = 0.025;
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 420;
    this.ambientPadGain.connect(padFilter);
    padFilter.connect(this.musicGain);

    [110.0, 164.81, 220.0, 277.18].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(this.ambientPadGain!);
      osc.start();
    });
  }

  public setChannels(master: number, music: number, sfx: number, muted: boolean): void {
    this.masterVolume = master;
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.muted = muted;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : master, now, 0.05);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(music, now, 0.06);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(sfx, now, 0.06);
    }
  }

  public setVolume(vol: number, muted: boolean): void {
    this.setChannels(vol, this.musicVolume, this.sfxVolume, muted);
  }

  public updateLoop(
    dt: number,
    weather: WeatherType,
    inVehicle: boolean,
    vehicleKind: VehicleKind | null,
    speedMs: number,
    isWalking: boolean,
    isTitle = false,
    timeOfDayHours = 11.5,
    windGust = 0.25
  ): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const activity = getUrbanActivityFactor(timeOfDayHours);

    // Gentle swell of cinematic ambient pad on title menu, calmer in city
    if (this.ambientPadGain) {
      this.ambientPadGain.gain.setTargetAtTime(isTitle ? 0.045 : 0.018, now, 0.4);
    }

    // Scale continuous urban road murmur by timeOfDayHours
    if (this.cityGain) {
      const targetCity = isTitle ? 0.014 : 0.006 + 0.036 * activity;
      this.cityGain.gain.setTargetAtTime(targetCity, now, 0.45);
    }

    // Rain & dynamic storm wind gust ambience
    const targetRain =
      weather === 'rain' ? 0.14 + 0.08 * windGust : weather === 'cloudy' ? 0.02 : 0;
    this.rainGain.gain.setTargetAtTime(targetRain, now, 0.3);

    if (this.windGain && this.windFilter) {
      const targetWind =
        weather === 'rain'
          ? 0.035 + windGust * 0.095
          : weather === 'cloudy'
            ? 0.015 + windGust * 0.02
            : 0.004;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.45);
      this.windFilter.frequency.setTargetAtTime(
        weather === 'rain' ? 240 + windGust * 420 : 210,
        now,
        0.4
      );
    }

    // Process delayed distance-based thunder events
    if (this.pendingThunder.length > 0) {
      for (let i = this.pendingThunder.length - 1; i >= 0; i--) {
        this.pendingThunder[i].remaining -= dt;
        if (this.pendingThunder[i].remaining <= 0) {
          const ev = this.pendingThunder.splice(i, 1)[0];
          this.playThunder(ev.intensity);
        }
      }
    }

    // Time-of-day scaled ambient urban traffic horns & street/campus voices
    if (!isTitle && !this.muted && this.ctx.state === 'running') {
      const rainDamp = weather === 'rain' ? 0.72 : 1.0;
      const effActivity = activity * rainDamp;

      // Distant Traffic Horns (frequent in peak daylight, very rare late at night)
      if (effActivity >= 0.12) {
        this.ambientHornTimer -= dt * (0.25 + effActivity * 1.15);
        if (this.ambientHornTimer <= 0) {
          this.playDistantUrbanHorn(effActivity);
          this.ambientHornTimer = (5.0 + Math.random() * 6.5) / Math.max(0.18, effActivity);
        }
      } else {
        // Late-night calm: slowly count down toward rare distant night horn
        this.ambientHornTimer -= dt * 0.08;
        if (this.ambientHornTimer <= 0) {
          this.playDistantUrbanHorn(0.12);
          this.ambientHornTimer = 28 + Math.random() * 24;
        }
      }

      // Distant Voices / Street & Campus Chatter (active during day/evening, quiet at night)
      if (effActivity >= 0.16) {
        this.ambientVoiceTimer -= dt * (0.2 + effActivity * 1.25);
        if (this.ambientVoiceTimer <= 0) {
          this.playAmbientVoiceMurmur(effActivity);
          this.ambientVoiceTimer = (3.0 + Math.random() * 4.5) / Math.max(0.2, effActivity);
        }
      }
    }

    // Vehicle Engine Synth
    if (!isTitle && inVehicle && vehicleKind && vehicleKind !== 'bicycle' && vehicleKind !== 'rickshaw') {
      const absSpeed = Math.abs(speedMs);
      const baseFreq =
        vehicleKind === 'cng' ? 72 : vehicleKind === 'motorcycle' ? 88 : vehicleKind === 'bus' ? 42 : 58;
      const freq = baseFreq + absSpeed * 3.4;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.engineGain.gain.setTargetAtTime(0.03 + Math.min(0.07, absSpeed * 0.004), now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    // Footstep cadence
    if (!isTitle && !inVehicle && isWalking) {
      this.stepTimer += dt * (Math.abs(speedMs) > 6 ? 2.8 : 1.9);
      if (this.stepTimer >= 1) {
        this.stepTimer = 0;
        const ms = performance.now();
        if (ms - this.lastFootstepMs > 180) {
          this.lastFootstepMs = ms;
          this.playStep();
        }
      }
    }
  }

  private playDistantUrbanHorn(activity: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const roll = Math.random();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 850 + activity * 450;
    filter.connect(this.sfxGain);

    const vol = (0.012 + 0.022 * activity) * (0.75 + Math.random() * 0.35);

    if (roll < 0.32) {
      // Distant cycle rickshaw bell (ting-ting)
      [0, 0.14].forEach((offset) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2150 + Math.random() * 260, now + offset);
        g.gain.setValueAtTime(vol * 0.85, now + offset);
        g.gain.exponentialRampToValueAtTime(0.0005, now + offset + 0.11);
        osc.connect(g);
        g.connect(filter);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
    } else {
      // Distant CNG / Bus / Car horn beep
      const isBus = roll > 0.78;
      const baseFreq = isBus ? 180 + Math.random() * 35 : 360 + Math.random() * 110;
      const dur = isBus ? 0.28 : 0.16;
      const beeps = Math.random() < 0.45 ? [0, 0.22] : [0];
      beeps.forEach((offset) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(baseFreq, now + offset);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(vol, now + offset + 0.02);
        g.gain.setValueAtTime(vol, now + offset + dur * 0.65);
        g.gain.exponentialRampToValueAtTime(0.0005, now + offset + dur);
        osc.connect(g);
        g.connect(filter);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
    }
  }

  private playAmbientVoiceMurmur(activity: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 3);
    const basePitch = 125 + Math.random() * 115;

    for (let i = 0; i < syllables; i++) {
      const start = now + i * (0.14 + Math.random() * 0.09);
      const dur = 0.16 + Math.random() * 0.12;
      const osc = this.ctx.createOscillator();
      const formant = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(basePitch * (0.94 + Math.random() * 0.14), start);
      osc.frequency.linearRampToValueAtTime(basePitch * (0.88 + Math.random() * 0.18), start + dur);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(340 + Math.random() * 320, start);
      formant.Q.value = 3.2;

      const peak = 0.009 + 0.017 * activity;
      g.gain.setValueAtTime(0.0005, start);
      g.gain.linearRampToValueAtTime(peak, start + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0005, start + dur);

      osc.connect(formant);
      formant.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }

  private playStep(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(45, this.ctx.currentTime + 0.055);
    g.gain.setValueAtTime(0.04, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.065);
  }

  public playHorn(kind: VehicleKind | null): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'rickshaw' || kind === 'bicycle') {
      [0, 0.13].forEach((offset) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2480, now + offset);
        g.gain.setValueAtTime(0.14, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
        osc.connect(g);
        g.connect(this.sfxGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
      return;
    }

    const freqs = kind === 'bus' ? [185, 220] : kind === 'cng' ? [440, 554] : [360, 450];
    freqs.forEach((f) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.09, now);
      g.gain.setValueAtTime(0.09, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  public playMissionComplete(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      g.gain.setValueAtTime(0.12, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.3);
    });
  }

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(this.ctx.currentTime + 0.055);
  }

  public scheduleThunder(delaySec: number, intensity = 0.85): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    this.pendingThunder.push({
      remaining: Math.max(0.05, delaySec),
      intensity: Math.max(0.25, Math.min(1.0, intensity)),
    });
  }

  public playThunder(intensity = 0.85): void {
    if (!this.ctx || !this.sfxGain || !this.thunderNoiseBuf || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sharp high-mid electric crackle burst
    const crackSrc = this.ctx.createBufferSource();
    crackSrc.buffer = this.thunderNoiseBuf;
    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1100 + intensity * 700, now);
    crackFilter.frequency.exponentialRampToValueAtTime(220, now + 0.42);
    crackFilter.Q.value = 0.9;
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, now);
    crackGain.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.018);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.sfxGain);
    crackSrc.start(now);
    crackSrc.stop(now + 0.52);

    // 2. Deep rolling sub-rumble with undulating storm echo tail
    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = this.thunderNoiseBuf;
    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(140 + intensity * 90, now);
    rumbleFilter.frequency.exponentialRampToValueAtTime(42, now + 3.8);
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, now);
    rumbleGain.gain.linearRampToValueAtTime(0.36 * intensity, now + 0.09);
    rumbleGain.gain.exponentialRampToValueAtTime(0.14 * intensity, now + 0.75);
    rumbleGain.gain.linearRampToValueAtTime(0.22 * intensity, now + 1.12);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 4.1);
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.sfxGain);
    rumbleSrc.start(now);
    rumbleSrc.stop(now + 4.2);
  }

  public dispose(): void {
    this.pendingThunder.length = 0;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
