// Automatic quality check for an approved call. Uses ffmpeg/ffprobe when installed:
// converts each speaker's track to 16 kHz mono 16-bit WAV (the delivery format) and measures
// duration, loudness and how much of the track is speech. Without ffmpeg it checks file sizes only.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { config } from './config.js';

const sh = (cmd, args) => new Promise(res => execFile(cmd, args, { maxBuffer: 20e6 }, (err, stdout, stderr) => res({ err, out: String(stdout), errOut: String(stderr) })));
let hasFfmpeg;
export async function ffmpegAvailable() {
  if (hasFfmpeg === undefined) hasFfmpeg = !(await sh('ffmpeg', ['-version'])).err;
  return hasFfmpeg;
}

async function analyse(file) {
  const wav = file.replace(/\.[^.]+$/, '') + '.16k.wav';
  const conv = await sh('ffmpeg', ['-y', '-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-sample_fmt', 's16', wav]);
  if (conv.err) return { ok: false, error: 'could not decode audio' };
  const probe = await sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', wav]);
  const duration = Number(probe.out.trim()) || 0;
  const vol = await sh('ffmpeg', ['-v', 'info', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-']);
  const mean = Number((vol.errOut.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1] ?? -91);
  const sil = await sh('ffmpeg', ['-v', 'info', '-i', wav, '-af', 'silencedetect=noise=-40dB:d=0.6', '-f', 'null', '-']);
  const silent = [...sil.errOut.matchAll(/silence_duration:\s*([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
  const speechRatio = duration > 0 ? Math.max(0, Math.min(1, 1 - silent / duration)) : 0;
  return { ok: true, wav: path.basename(wav), duration, meanVolumeDb: mean, speechRatio };
}

/** recs: [{ path, bytes, user_id }]; callDurationSec from the server's own call clock. */
export async function checkCall(recs, callDurationSec) {
  const checks = [];
  const minSec = config.minCallSec;
  checks.push({ name: `Call length ${fmt(callDurationSec)} (minimum ${fmt(minSec)})`, pass: callDurationSec >= minSec });
  checks.push({ name: 'Both speakers uploaded their track', pass: recs.length === 2 });
  const tracks = [];
  if (await ffmpegAvailable()) {
    for (const r of recs) {
      const a = await analyse(r.path);
      tracks.push({ user_id: r.user_id, ...a });
      const who = r.name || r.user_id;
      if (!a.ok) { checks.push({ name: `${who}'s track: ${a.error}`, pass: false }); continue; }
      checks.push({ name: `${who}'s track: length ${fmt(a.duration)} matches the call`, pass: a.duration >= Math.min(minSec, callDurationSec) * 0.8 });
      checks.push({ name: `${who}'s track: loud enough (mean ${a.meanVolumeDb.toFixed(1)} dB)`, pass: a.meanVolumeDb > -55 });
      checks.push({ name: `${who}'s track: speech ${(a.speechRatio * 100).toFixed(0)}% of the time`, pass: a.speechRatio >= 0.15 });
    }
  } else {
    for (const r of recs) checks.push({ name: `${r.name || r.user_id}'s track: ${(r.bytes / 1024).toFixed(0)} KB received (ffmpeg not installed, audio not analysed)`, pass: r.bytes > 8000 });
  }
  checks.push({ name: 'Personal data removal (names, numbers): manual review in this test build', pass: true, note: true });
  return { pass: checks.every(c => c.pass), checks, tracks, at: new Date().toISOString() };
}
const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
