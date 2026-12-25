// Turns any photo or video into the one format the Memory Pearl 2.0 is known to play:
//   photo: 480x480 JPEG, upright, whole picture on black
//   video: 480x480 MP4, 30 fps, H.264 *Baseline* with no reordered frames, stereo AAC
// A High-profile H.264 clip (what most phones and apps make) stopped the pearl playing
// anything, so checkVideo() refuses to hand back any video that isn't Baseline.
import {
  Input, Output, BlobSource, ALL_FORMATS, BufferTarget, Mp4OutputFormat,
  Conversion, CanvasSource, VideoSampleSink, Quality,
} from './vendor/mediabunny-1.66.7.min.mjs';

export const SIZE = 480, FPS = 30;
const VIDEO_BITS = 900_000, AUDIO_BITS = 128_000;

export class PlainError extends Error {}   // message is safe to show to the person as it is

function square() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const x = c.getContext('2d', { alpha: false });
  x.imageSmoothingQuality = 'high';
  return [c, x];
}
const clear = x => { x.fillStyle = '#000'; x.fillRect(0, 0, SIZE, SIZE); };
const toJpeg = c => new Promise((ok, no) =>
  c.toBlob(b => b ? ok(b) : no(new PlainError('This photo could not be prepared.')), 'image/jpeg', .9));

export async function convertPhoto(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode().catch(() => {
      throw new PlainError(/\.hei[cf]$/i.test(file.name)
        ? 'This browser can’t open iPhone “HEIC” photos. Add it from the iPhone instead, or open it in Preview and export it as a JPEG.'
        : 'This photo is in a format this device can’t open.');
    });
    const w = img.naturalWidth, h = img.naturalHeight, s = SIZE / Math.max(w, h);
    if (!w || !h) throw new PlainError('This photo looks empty.');
    const [c, x] = square();
    clear(x);
    x.drawImage(img, (SIZE - w * s) / 2, (SIZE - h * s) / 2, w * s, h * s);   // browsers apply the photo's own rotation
    const blob = await toJpeg(c);
    return { blob, thumb: blob, ext: 'JPG', type: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}

async function baselineCodec() {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['avc1.42001e', 'avc1.42e01e']) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: SIZE, height: SIZE, bitrate: VIDEO_BITS, framerate: FPS });
      if (r.supported) return codec;
    } catch {}
  }
  return null;
}

export async function convertVideo(file, onProgress = () => {}, stopped = () => false) {
  const codec = await baselineCodec();
  if (!codec) throw new PlainError('This browser can’t prepare videos. On an iPhone, update to the latest iOS. On a Mac, use Chrome.');

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let output;
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);
    if (!track) throw new PlainError('There’s no picture in this video, only sound.');
    if (!await track.canDecode()) throw new PlainError('This video is in a format this device can’t open.');

    // iPhones also record a "spatial" sound track that browsers can't read; take the first one that works.
    let sound = null, hadSound = false;
    for (const t of await input.getAudioTracks()) {
      hadSound = true;
      if (await t.canDecode().catch(() => false)) { sound = t; break; }
    }

    const [c, x] = square();
    output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const pictures = new CanvasSource(c, {
      codec: 'avc', fullCodecString: codec, keyFrameInterval: 1,
      quality: new Quality({ bitrate: VIDEO_BITS }),
    });
    output.addVideoTrack(pictures, { frameRate: FPS });

    let audio = null;
    if (sound) {
      audio = await Conversion.init({
        input, output, composable: true, showWarnings: false,
        video: { discard: true },
        audio: t => t === sound
          ? { codec: 'aac', numberOfChannels: 2, sampleRate: 44100, quality: new Quality({ bitrate: AUDIO_BITS }), forceTranscode: true }
          : { discard: true },
      });
      if (!audio.utilizedTracks.length) audio = null;
    }
    if (hadSound && !audio) throw new PlainError('This browser can’t prepare the sound. On an iPhone, update to the latest iOS. On a Mac, use Chrome.');

    await output.start();
    const start = Math.max(0, await track.getFirstTimestamp()), length = await track.computeDuration() - start;
    const drawPictures = async () => {
      let next = 0;                                       // next 1/30 s slot to fill, so the frame rate is perfectly steady
      const put = () => pictures.add(next++ / FPS, 1 / FPS);
      for await (const frame of new VideoSampleSink(track).samples()) {
        if (stopped()) { frame.close(); throw new PlainError('Stopped.'); }
        const slot = Math.round((frame.timestamp - start) * FPS);
        if (slot >= next) {
          while (next && next < slot) await put();        // gap in the original: hold the previous picture
          clear(x);
          frame.drawWithFit(x, { fit: 'contain' });
          await put();
          onProgress(Math.min(.99, next / FPS / length));
        }
        frame.close();
      }
      if (!next) throw new PlainError('This video looks empty.');
      pictures.close();
    };
    await Promise.all([drawPictures(), audio?.execute()]);
    await output.finalize();

    const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
    const thumb = await checkVideo(blob, length);
    onProgress(1);
    return { blob, thumb, ext: 'MP4', type: 'video/mp4', seconds: length };
  } catch (e) {
    try { await output?.cancel(); } catch {}
    throw e;
  } finally { input.dispose?.(); }
}

// Never hand back a video the pearl might choke on. Returns a still picture from it.
async function checkVideo(blob, expected) {
  const bad = why => new PlainError(`The finished video didn’t pass its check (${why}), so it was left out.`);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let i = 0;
  while (i < bytes.length && !(bytes[i] === 0x61 && bytes[i + 1] === 0x76 && bytes[i + 2] === 0x63 && bytes[i + 3] === 0x43)) i++;   // "avcC"
  if (bytes[i + 5] !== 66) throw bad('wrong video type');
  const v = document.createElement('video'), url = URL.createObjectURL(blob);
  v.muted = v.playsInline = true; v.preload = 'auto';
  try {
    await new Promise((ok, no) => {
      v.onloadeddata = ok; v.onerror = () => no(bad('won’t open'));
      setTimeout(() => no(bad('took too long to open')), 15000);
      v.src = url; v.load();
    });
    if (v.videoWidth !== SIZE || v.videoHeight !== SIZE) throw bad('wrong size');
    if (Math.abs(v.duration - expected) > Math.max(1, expected * .05)) throw bad('wrong length');
    const [c, x] = square();
    x.drawImage(v, 0, 0, SIZE, SIZE);
    return await toJpeg(c);
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
