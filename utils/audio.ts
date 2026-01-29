// Simple synth SFX via Web Audio API + streamed BGM tracks

const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
let ctx: AudioContext | null = null;
export type BGMTrack = 'menu' | 'gameplay' | 'halloween';
let currentTrack: BGMTrack | null = null;
let currentAudio: HTMLAudioElement | null = null;
let isMuted = false;
let isAudioPaused = false;

const getCtx = () => {
  if (!ctx && AudioContextClass) {
    ctx = new AudioContextClass();
  }
  return ctx;
};

const playTone = (freq: number, type: OscillatorType, duration: number, startTime = 0, vol = 0.1) => {
  const c = getCtx();
  if (!c) return;

  try {
      const osc = c.createOscillator();
      const gain = c.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime + startTime);
      
      gain.gain.setValueAtTime(vol, c.currentTime + startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + startTime + duration);

      osc.connect(gain);
      gain.connect(c.destination);

      osc.start(c.currentTime + startTime);
      osc.stop(c.currentTime + startTime + duration);
  } catch (e) {
      // Ignore audio errors
  }
};

const BGM_URLS: Record<BGMTrack, string> = {
  menu: 'https://files.catbox.moe/65ag9t.mp3',
  gameplay: 'https://files.catbox.moe/xd93kt.mp3',
  halloween: 'https://files.catbox.moe/8dtpx2.mp3',
};

const BGM_VOLUME: Record<BGMTrack, number> = {
  menu: 0.35,
  gameplay: 0.4,
  halloween: 0.4,
};

const bgmCache: Partial<Record<BGMTrack, HTMLAudioElement>> = {};

const getBgmAudio = (track: BGMTrack) => {
  if (!bgmCache[track]) {
    const audio = new Audio(BGM_URLS[track]);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = BGM_VOLUME[track];
    bgmCache[track] = audio;
  }
  return bgmCache[track] as HTMLAudioElement;
};

export const playSound = (type: 'flip' | 'match' | 'error' | 'win' | 'lose' | 'click' | 'finish', combo = 0) => {
  if (isMuted || isAudioPaused || (typeof document !== 'undefined' && document.hidden)) return;
  const c = getCtx();
  if (!c) return;
  
  if (c.state === 'suspended') {
      c.resume().catch(() => {});
  }

  switch (type) {
    case 'click':
      playTone(800, 'sine', 0.05);
      break;
    case 'flip':
      playTone(400, 'triangle', 0.05, 0, 0.05);
      break;
    case 'match':
      // Pitch goes up with combo
      const baseFreq = 440 + (combo * 100); 
      playTone(baseFreq, 'sine', 0.1);
      playTone(baseFreq * 1.5, 'square', 0.2, 0.1, 0.05); 
      break;
    case 'error':
      playTone(150, 'sawtooth', 0.2);
      playTone(100, 'sawtooth', 0.2, 0.1);
      break;
    case 'finish':
      // Checkpoint sound
      playTone(880, 'square', 0.1);
      playTone(1760, 'square', 0.4, 0.1);
      break;
    case 'win':
      // Fanfare
      playTone(523.25, 'square', 0.2); 
      playTone(659.25, 'square', 0.2, 0.2); 
      playTone(783.99, 'square', 0.2, 0.4); 
      playTone(1046.50, 'square', 0.8, 0.6); 
      break;
    case 'lose':
      playTone(300, 'sawtooth', 0.3);
      playTone(250, 'sawtooth', 0.3, 0.2);
      playTone(150, 'sawtooth', 0.6, 0.4);
      break;
  }
};

// BGM (MP3)
export const startBGM = (track: BGMTrack = 'menu') => {
    if (isMuted || isAudioPaused || (typeof document !== 'undefined' && document.hidden)) return;
    if (currentTrack === track && currentAudio && !currentAudio.paused) return;

    stopBGM();
    currentTrack = track;
    const audio = getBgmAudio(track);
    audio.currentTime = 0;
    currentAudio = audio;
    audio.play().catch(() => {});
};

export const stopBGM = () => {
    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
    }
};

export const toggleMute = () => {
    isMuted = !isMuted;
    if (isMuted) stopBGM();
    else startBGM(currentTrack || 'menu');
    return isMuted;
};

export const setAudioPaused = (paused: boolean) => {
    isAudioPaused = paused;
    const c = getCtx();
    if (paused) {
        stopBGM();
        if (c && c.state === 'running') {
            c.suspend().catch(() => {});
        }
        return;
    }
    if (c && c.state === 'suspended') {
        c.resume().catch(() => {});
    }
    if (!isMuted && currentTrack) {
        startBGM(currentTrack);
    }
};
