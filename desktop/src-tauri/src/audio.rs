use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use serde::Serialize;
use std::sync::{
    atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::Duration;

const MAX_BUFFER_SECS: u32 = 52;
/// WASAPI loopback hiss sits well below this. The old 0.00035 floor treated
/// residual speaker noise as speech, so a 1–2s question stayed "open" ~15s.
/// Quiet Chrome/Translate TTS often sits ~0.0015–0.003 RMS. 0.004 was deaf; 0.0025
/// still missed some speaker playback — 0.0018 keeps hiss out while catching TTS.
const SPEECH_RMS_THRESHOLD: f32 = 0.0018;
const SPEECH_PEAK_THRESHOLD: f32 = 0.006;
/// After real speech, drop below this fraction of peak RMS = pause (TTS tail / hiss).
const TRAILING_SILENCE_RATIO: f32 = 0.18;
const FRAME_MS: u32 = 20;
const PRE_ROLL_MS: u32 = 80;
const POST_ROLL_MS: u32 = 40;
/// Long spoken prompts (Translate / interviewer reading) need one coherent clip.
/// 8s forced mid-problem splits → slow STT per fragment + broken merge → no answer.
const MAX_UTTERANCE_MS: u32 = 45_000;
/// Mid-speech preview clips keep only the last ~1.8s so each STT call stays
/// under about a second. The full utterance length is still reported so the
/// next preview fires as speech grows, instead of freezing once the window fills.
const PROGRESS_PEEK_MAX_MS: u32 = 1_800;

/// How long a pause must last before we treat speech as "ended".
/// Short Qs need enough silence that a breath between words ("args" … "and kwargs")
/// does not split the question into a truncated clip.
fn silence_end_ms(speech_ms: u32) -> u32 {
    if speech_ms < 900 {
        // "Yes," / "Okay," before constraint facts — 280ms split into yes + N is up to…
        520
    } else if speech_ms < 2_200 {
        // Comma breath before "and how…" ("What is polymorphism, and how…").
        // 360ms ended the clip on the first clause and the next take replaced it.
        640
    } else if speech_ms < 7_000 {
        // Breath before "and regular synchronous…" after "async await" was splitting the ask.
        480
    } else if speech_ms < 18_000 {
        // NaturalReader / Translate pause between sentences (~500–700ms). 560ms split
        // "…explain your approach" from "first and then write the code".
        620
    } else {
        920
    }
}

fn peek_silence_ms(speech_ms: u32) -> u32 {
    silence_end_ms(speech_ms).saturating_sub(80).max(120)
}

struct UtteranceBounds {
    speech_at: usize,
    last_speech_end: usize,
    trailing_silence_ms: u32,
}

#[derive(Debug, Clone, Copy)]
struct AudioFormat {
    sample_rate: u32,
    channels: u16,
    block_align: u16,
    bits_per_sample: u16,
    is_float: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioStatus {
    pub available: bool,
    pub capturing: bool,
    pub speaking: bool,
    pub backend: String,
    pub frames: u64,
    pub buffered_ms: u32,
    pub note: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioChunk {
    pub audio_base64: String,
    pub duration_ms: u32,
    pub sample_rate: u32,
    /// Progress preview heard only the end of a longer utterance.
    #[serde(default)]
    pub tail: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LivePcm {
    pub pcm_base64: String,
    pub sample_rate: u32,
    pub duration_ms: u32,
    pub speech: bool,
}

#[derive(Clone)]
pub struct AudioEngine {
    stop: Arc<AtomicBool>,
    capturing: Arc<AtomicBool>,
    frames: Arc<AtomicU64>,
    error: Arc<Mutex<Option<String>>>,
    pcm: Arc<Mutex<Vec<u8>>>,
    format: Arc<Mutex<Option<AudioFormat>>>,
    backend: Arc<Mutex<String>>,
    /// Byte offset already forwarded to the live caption socket.
    live_read: Arc<AtomicUsize>,
    /// Wall-clock ms of the last successful live pull. Zero means no live reader.
    last_live_pull_ms: Arc<AtomicU64>,
}

impl AudioEngine {
    pub fn new() -> Self {
        Self {
            stop: Arc::new(AtomicBool::new(false)),
            capturing: Arc::new(AtomicBool::new(false)),
            frames: Arc::new(AtomicU64::new(0)),
            error: Arc::new(Mutex::new(None)),
            pcm: Arc::new(Mutex::new(Vec::new())),
            format: Arc::new(Mutex::new(None)),
            backend: Arc::new(Mutex::new("idle".into())),
            live_read: Arc::new(AtomicUsize::new(0)),
            last_live_pull_ms: Arc::new(AtomicU64::new(0)),
        }
    }

    fn buffered_ms(&self) -> u32 {
        let format = self.format.lock().ok().and_then(|slot| *slot);
        let pcm_len = self.pcm.lock().ok().map(|buf| buf.len()).unwrap_or(0);
        let Some(format) = format else {
            return 0;
        };
        if format.sample_rate == 0 || format.block_align == 0 {
            return 0;
        }
        let bytes_per_sec = format.sample_rate as u64 * format.block_align as u64;
        ((pcm_len as u64 * 1000) / bytes_per_sec) as u32
    }

    pub fn status(&self) -> AudioStatus {
        AudioStatus {
            available: cfg!(windows),
            capturing: self.capturing.load(Ordering::SeqCst),
            speaking: self.is_speaking_now(),
            backend: self
                .backend
                .lock()
                .ok()
                .map(|name| name.clone())
                .unwrap_or_else(|| "idle".into()),
            frames: self.frames.load(Ordering::SeqCst),
            buffered_ms: self.buffered_ms(),
            note: "Captures whatever plays through your speakers or headphones (Chrome, Zoom, Translate, YouTube).".into(),
            error: self.error.lock().ok().and_then(|g| g.clone()),
        }
    }

    /// True while speech is in the buffer — no silence pause required (for UI indicators).
    fn is_speaking_now(&self) -> bool {
        let format = match self.format.lock().ok().and_then(|slot| *slot) {
            Some(format) => format,
            None => return false,
        };
        let pcm = match self.pcm.lock().ok() {
            Some(pcm) => pcm,
            None => return false,
        };
        if pcm.is_empty() {
            return false;
        }

        let frame_bytes = bytes_for_ms(&format, FRAME_MS);
        if frame_bytes == 0 {
            return false;
        }

        if let Some(found) = find_utterance(&pcm, &format, frame_bytes) {
            let speech_ms = pcm_duration_ms(
                found.last_speech_end.saturating_sub(found.speech_at),
                &format,
            );
            if found.trailing_silence_ms < silence_end_ms(speech_ms) {
                return true;
            }
        }

        let tail_frames = 2usize;
        let check_bytes = frame_bytes * tail_frames;
        let start = pcm.len().saturating_sub(check_bytes);
        let tail = &pcm[start..];
        let mut offset = 0usize;
        while offset + frame_bytes <= tail.len() {
            if has_speech(&tail[offset..offset + frame_bytes], &format) {
                return true;
            }
            offset += frame_bytes;
        }

        false
    }

    pub fn start(&self) -> Result<AudioStatus, String> {
        if self.capturing.load(Ordering::SeqCst) {
            return Ok(self.status());
        }
        if !cfg!(windows) {
            return Err("System audio capture is Windows-only (WASAPI).".into());
        }

        self.stop.store(false, Ordering::SeqCst);
        self.frames.store(0, Ordering::SeqCst);
        self.live_read.store(0, Ordering::Relaxed);
        self.last_live_pull_ms.store(0, Ordering::Relaxed);
        if let Ok(mut pcm) = self.pcm.lock() {
            pcm.clear();
        }
        if let Ok(mut format) = self.format.lock() {
            *format = None;
        }
        if let Ok(mut backend) = self.backend.lock() {
            *backend = "starting".into();
        }
        if let Ok(mut err) = self.error.lock() {
            *err = None;
        }

        let stop = self.stop.clone();
        let capturing = self.capturing.clone();
        let frames = self.frames.clone();
        let error = self.error.clone();
        let pcm = self.pcm.clone();
        let format_slot = self.format.clone();
        let backend = self.backend.clone();
        let live_read = self.live_read.clone();

        capturing.store(true, Ordering::SeqCst);
        thread::Builder::new()
            .name("audio-capture".into())
            .spawn(move || {
                #[cfg(windows)]
                {
                    if let Err(e) =
                        run_capture_orchestrator(&stop, &frames, &pcm, &format_slot, &backend, &live_read)
                    {
                        if let Ok(mut slot) = error.lock() {
                            *slot = Some(e);
                        }
                    }
                }
                capturing.store(false, Ordering::SeqCst);
            })
            .map_err(|e| e.to_string())?;

        thread::sleep(Duration::from_millis(120));
        Ok(self.status())
    }

    pub fn stop(&self) -> AudioStatus {
        self.stop.store(true, Ordering::SeqCst);
        self.capturing.store(false, Ordering::SeqCst);
        self.status()
    }

    pub fn discard_chunk(&self, min_ms: u32) {
        if min_ms == 0 {
            if let Ok(mut pcm) = self.pcm.lock() {
                pcm.clear();
            }
            self.live_read.store(0, Ordering::Relaxed);
            return;
        }
        let Some(format) = self.format.lock().ok().and_then(|slot| *slot) else {
            return;
        };
        if format.block_align == 0 || format.sample_rate == 0 {
            return;
        }
        let bytes_per_ms =
            (format.sample_rate as u64 * format.block_align as u64) / 1000;
        let min_bytes = (bytes_per_ms * min_ms as u64) as usize;
        if min_bytes == 0 {
            return;
        }
        let take_bytes = min_bytes - (min_bytes % format.block_align as usize);
        if take_bytes == 0 {
            return;
        }
        if let Ok(mut pcm) = self.pcm.lock() {
            if pcm.len() >= take_bytes {
                pcm.drain(0..take_bytes);
                note_front_drain(&self.live_read, take_bytes);
            }
        }
    }

    pub fn take_chunk(&self, min_ms: u32) -> Option<AudioChunk> {
        let format = self.format.lock().ok().and_then(|slot| *slot)?;
        if format.block_align == 0 || format.sample_rate == 0 {
            return None;
        }

        let frame_bytes = bytes_for_ms(&format, FRAME_MS);
        if frame_bytes == 0 {
            return None;
        }

        let chunk_bytes = {
            let mut pcm = self.pcm.lock().ok()?;
            let Some(found) = find_utterance(&pcm, &format, frame_bytes) else {
                let drained = trim_leading_silence(&mut pcm, &format);
                note_front_drain(&self.live_read, drained);
                return None;
            };

            let pre_roll = bytes_for_ms(&format, PRE_ROLL_MS);
            let take_start = align_bytes(found.speech_at.saturating_sub(pre_roll), format.block_align);
            let mut last_speech_end = found.last_speech_end;
            if take_start > 0 {
                pcm.drain(0..take_start);
                note_front_drain(&self.live_read, take_start);
                last_speech_end = last_speech_end.saturating_sub(take_start);
            }

            let speech_ms = pcm_duration_ms(last_speech_end, &format);
            let complete = found.trailing_silence_ms >= silence_end_ms(speech_ms);
            let hit_max = speech_ms >= MAX_UTTERANCE_MS;

            // Interviewer is still talking — hold the buffer until they pause.
            if !complete && !hit_max {
                return None;
            }

            let min_speech = min_ms.max(280);
            if complete && speech_ms < min_speech {
                let discard = align_bytes(last_speech_end.min(pcm.len()), format.block_align);
                // Same rule as a real take: don't drop audio the live socket has not heard.
                if discard > 0 && !self.live_blocks_drain(discard, &format) {
                    pcm.drain(0..discard);
                    note_front_drain(&self.live_read, discard);
                }
                return None;
            }

            let post_roll = bytes_for_ms(&format, POST_ROLL_MS);
            let mut take_end = last_speech_end.saturating_add(post_roll).min(pcm.len());
            if hit_max && !complete {
                take_end = bytes_for_ms(&format, MAX_UTTERANCE_MS).min(pcm.len());
            }
            take_end = align_bytes(take_end, format.block_align);
            if take_end == 0 || pcm.len() < take_end {
                return None;
            }
            // Live captions are still behind this clip. Deleting it here is how a
            // long question lost its last clause ("…and what" / "problems…").
            if self.live_blocks_drain(take_end, &format) {
                return None;
            }
            let taken = pcm.drain(0..take_end).collect::<Vec<u8>>();
            note_front_drain(&self.live_read, take_end);
            taken
        };

        encode_chunk(chunk_bytes, &format)
    }

    /// Take the current utterance immediately — even before the silence-end pause.
    /// Used when the user presses Ctrl+Enter (they already know the question finished).
    pub fn force_take_chunk(&self, min_ms: u32) -> Option<AudioChunk> {
        let format = self.format.lock().ok().and_then(|slot| *slot)?;
        if format.block_align == 0 || format.sample_rate == 0 {
            return None;
        }

        let frame_bytes = bytes_for_ms(&format, FRAME_MS);
        if frame_bytes == 0 {
            return None;
        }

        let chunk_bytes = {
            let mut pcm = self.pcm.lock().ok()?;
            let Some(found) = find_utterance(&pcm, &format, frame_bytes) else {
                let drained = trim_leading_silence(&mut pcm, &format);
                note_front_drain(&self.live_read, drained);
                return None;
            };

            let pre_roll = bytes_for_ms(&format, PRE_ROLL_MS);
            let take_start = align_bytes(found.speech_at.saturating_sub(pre_roll), format.block_align);
            let mut last_speech_end = found.last_speech_end;
            if take_start > 0 {
                pcm.drain(0..take_start);
                note_front_drain(&self.live_read, take_start);
                last_speech_end = last_speech_end.saturating_sub(take_start);
            }

            let speech_ms = pcm_duration_ms(last_speech_end, &format);
            let min_speech = min_ms.max(200);
            if speech_ms < min_speech {
                return None;
            }

            let post_roll = bytes_for_ms(&format, POST_ROLL_MS.min(found.trailing_silence_ms));
            let mut take_end = last_speech_end.saturating_add(post_roll).min(pcm.len());
            take_end = align_bytes(take_end, format.block_align);
            if take_end == 0 || pcm.len() < take_end {
                return None;
            }
            let taken = pcm.drain(0..take_end).collect::<Vec<u8>>();
            note_front_drain(&self.live_read, take_end);
            taken
        };

        encode_chunk(chunk_bytes, &format)
    }

    /// Copy the in-progress utterance once the interviewer has paused, without
    /// consuming it — so Whisper can run during the remaining silence wait.
    ///
    /// `min_duration_ms`: the caller only wants audio when the clip is longer than
    /// this (it already has a speculative STT of that length). When the clip is not
    /// longer, an empty-audio stub with the real duration is returned — "speech is
    /// there, nothing new" — so the copy, WAV encode, base64 and IPC are skipped.
    /// The caller polls every ~25ms, so without this each tick shipped ~100–300KB
    /// of base64 audio across IPC just to have it thrown away.
    pub fn peek_chunk(&self, min_ms: u32, min_duration_ms: Option<u32>) -> Option<AudioChunk> {
        self.peek_internal(min_ms, false, min_duration_ms)
    }

    /// Mid-speech preview — no silence wait. Lets STT start while the interviewer
    /// is still talking so question text appears on screen sooner.
    pub fn peek_progress_chunk(
        &self,
        min_ms: u32,
        min_duration_ms: Option<u32>,
    ) -> Option<AudioChunk> {
        self.peek_internal(min_ms, true, min_duration_ms)
    }

    fn peek_internal(
        &self,
        min_ms: u32,
        allow_without_silence: bool,
        min_duration_ms: Option<u32>,
    ) -> Option<AudioChunk> {
        let format = self.format.lock().ok().and_then(|slot| *slot)?;
        if format.block_align == 0 || format.sample_rate == 0 {
            return None;
        }

        let frame_bytes = bytes_for_ms(&format, FRAME_MS);
        if frame_bytes == 0 {
            return None;
        }

        let (mut chunk_bytes, speech_ms) = {
            let pcm = self.pcm.lock().ok()?;
            let found = find_utterance(&pcm, &format, frame_bytes)?;
            let pre_roll = bytes_for_ms(&format, PRE_ROLL_MS);
            let take_start = align_bytes(found.speech_at.saturating_sub(pre_roll), format.block_align);
            let speech_ms = pcm_duration_ms(found.last_speech_end.saturating_sub(take_start), &format);
            // Progress previews start on the first few words. Silence peeks keep
            // the higher floor so a breath is not treated as the end of the ask.
            let min_speech = if allow_without_silence {
                min_ms.max(160)
            } else {
                min_ms.max(280)
            };
            if speech_ms < min_speech {
                return None;
            }
            if !allow_without_silence
                && found.trailing_silence_ms < peek_silence_ms(speech_ms)
            {
                return None;
            }

            let post_roll = bytes_for_ms(&format, POST_ROLL_MS.min(found.trailing_silence_ms));
            let take_end = align_bytes(
                found.last_speech_end.saturating_add(post_roll).min(pcm.len()),
                format.block_align,
            );
            if take_end <= take_start {
                return None;
            }

            // Growth is the full utterance, not the trimmed window. Once a progress
            // clip is capped, window length stops increasing and previews would
            // otherwise freeze until the interviewer pauses.
            if let Some(min_duration) = min_duration_ms {
                if speech_ms <= min_duration {
                    return Some(AudioChunk {
                        audio_base64: String::new(),
                        duration_ms: speech_ms,
                        sample_rate: format.sample_rate,
                        tail: false,
                    });
                }
            }
            (pcm[take_start..take_end].to_vec(), speech_ms)
        };

        if allow_without_silence {
            let max_bytes = bytes_for_ms(&format, PROGRESS_PEEK_MAX_MS);
            if chunk_bytes.len() > max_bytes {
                let start = chunk_bytes.len() - max_bytes;
                chunk_bytes = chunk_bytes.split_off(start);
            }
        }

        let mut encoded = encode_chunk(chunk_bytes, &format)?;
        encoded.tail = allow_without_silence && speech_ms > encoded.duration_ms.saturating_add(120);
        encoded.duration_ms = speech_ms;
        Some(encoded)
    }

    /// New capture since the last pull, as 16 kHz mono s16le. Includes silence
    /// so a live speech socket can hear the pause and finish the line.
    pub fn pull_live_pcm(&self) -> Option<LivePcm> {
        let format = self.format.lock().ok().and_then(|slot| *slot)?;
        if format.block_align == 0 || format.sample_rate == 0 {
            return None;
        }
        let align = format.block_align.max(1) as usize;
        let min_bytes = bytes_for_ms(&format, 40);
        let max_bytes = bytes_for_ms(&format, 200);
        let raw = {
            let pcm = self.pcm.lock().ok()?;
            let len = pcm.len() - (pcm.len() % align);
            let mut cursor = self.live_read.load(Ordering::Relaxed);
            if cursor > len {
                cursor = len;
            }
            cursor -= cursor % align;
            if len.saturating_sub(cursor) < min_bytes {
                return None;
            }
            let mut end = (cursor + max_bytes).min(len);
            end -= end % align;
            if end <= cursor {
                return None;
            }
            self.live_read.store(end, Ordering::Relaxed);
            self.last_live_pull_ms.store(now_ms(), Ordering::Relaxed);
            pcm[cursor..end].to_vec()
        };
        let speech = has_speech(&raw, &format);
        let mono = pcm_to_mono_i16_samples(&raw, &format);
        let (mut samples, rate) = resample_mono_16k(&mono, format.sample_rate);
        if rate != 16_000 {
            samples = force_16k(&samples, rate);
        }
        normalize_for_speech(&mut samples);
        if samples.is_empty() {
            return None;
        }
        let duration_ms = (samples.len() as u32 * 1000) / 16_000;
        let bytes: Vec<u8> = samples.iter().flat_map(|sample| sample.to_le_bytes()).collect();
        Some(LivePcm {
            pcm_base64: BASE64.encode(bytes),
            sample_rate: 16_000,
            duration_ms,
            speech,
        })
    }
}

fn find_utterance(pcm: &[u8], format: &AudioFormat, frame_bytes: usize) -> Option<UtteranceBounds> {
    if frame_bytes == 0 || pcm.len() < frame_bytes {
        return None;
    }

    let mut speech_start: Option<usize> = None;
    let mut last_speech_end: usize = 0;
    let mut trailing_silence_ms: u32 = 0;
    let mut peak_rms = SPEECH_RMS_THRESHOLD;
    let mut offset = 0usize;

    while offset + frame_bytes <= pcm.len() {
        let (rms, peak) = pcm_levels(&pcm[offset..offset + frame_bytes], format);
        let abs_speech = rms >= SPEECH_RMS_THRESHOLD || peak >= SPEECH_PEAK_THRESHOLD;
        // Once the question is underway, leftover hiss/TTS tail is silence even if
        // it's above a tiny absolute floor — that's what used to keep VAD open 15s.
        let speech = if speech_start.is_none() {
            abs_speech
        } else {
            abs_speech && rms >= peak_rms * TRAILING_SILENCE_RATIO
        };
        if speech {
            if speech_start.is_none() {
                speech_start = Some(offset);
            }
            last_speech_end = offset + frame_bytes;
            trailing_silence_ms = 0;
            if rms > peak_rms {
                peak_rms = rms;
            }
        } else if speech_start.is_some() {
            trailing_silence_ms = trailing_silence_ms.saturating_add(FRAME_MS);
        }
        offset += frame_bytes;
    }

    Some(UtteranceBounds {
        speech_at: speech_start?,
        last_speech_end,
        trailing_silence_ms,
    })
}

fn trim_leading_silence(pcm: &mut Vec<u8>, format: &AudioFormat) -> usize {
    let pre_roll = bytes_for_ms(format, PRE_ROLL_MS);
    if pcm.len() > pre_roll {
        let drain = align_bytes(pcm.len() - pre_roll, format.block_align);
        if drain > 0 {
            pcm.drain(0..drain);
            return drain;
        }
    }
    0
}

fn now_ms() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or(0)
}

/// True when a live caption reader has pulled recently and has not yet copied
/// `end`. Taking the buffer in that window deletes words Deepgram never hears.
fn live_reader_behind(
    read: usize,
    end: usize,
    last_pull_ms: u64,
    now_ms: u64,
    slop_bytes: usize,
) -> bool {
    if last_pull_ms == 0 || end <= read {
        return false;
    }
    if end - read < slop_bytes.max(1) {
        return false;
    }
    now_ms.saturating_sub(last_pull_ms) < 8_000
}

impl AudioEngine {
    fn live_blocks_drain(&self, end: usize, format: &AudioFormat) -> bool {
        live_reader_behind(
            self.live_read.load(Ordering::Relaxed),
            end,
            self.last_live_pull_ms.load(Ordering::Relaxed),
            now_ms(),
            bytes_for_ms(format, 80),
        )
    }
}

fn note_front_drain(live_read: &AtomicUsize, n: usize) {
    if n == 0 {
        return;
    }
    let prev = live_read.load(Ordering::Relaxed);
    live_read.store(prev.saturating_sub(n), Ordering::Relaxed);
}

fn encode_chunk(chunk_bytes: Vec<u8>, format: &AudioFormat) -> Option<AudioChunk> {
    if chunk_bytes.is_empty() || !has_speech(&chunk_bytes, format) {
        return None;
    }

    let duration_ms = pcm_duration_ms(chunk_bytes.len(), format);
    let wav = encode_wav(&chunk_bytes, format);
    Some(AudioChunk {
        audio_base64: BASE64.encode(wav),
        duration_ms,
        sample_rate: format.sample_rate,
        tail: false,
    })
}

fn align_bytes(bytes: usize, block_align: u16) -> usize {
    let align = block_align.max(1) as usize;
    bytes - (bytes % align)
}

fn bytes_for_ms(format: &AudioFormat, ms: u32) -> usize {
    let bytes = (format.sample_rate as u64 * format.block_align as u64 * ms as u64) / 1000;
    align_bytes(bytes as usize, format.block_align)
}

fn pcm_duration_ms(bytes: usize, format: &AudioFormat) -> u32 {
    let bytes_per_sec = format.sample_rate as u64 * format.block_align as u64;
    if bytes_per_sec == 0 {
        return 0;
    }
    ((bytes as u64 * 1000) / bytes_per_sec) as u32
}

fn has_speech(raw: &[u8], format: &AudioFormat) -> bool {
    let (rms, peak) = pcm_levels(raw, format);
    rms >= SPEECH_RMS_THRESHOLD || peak >= SPEECH_PEAK_THRESHOLD
}

/// WAVEFORMATEXTENSIBLE subtype (GUID Data1): 1 = PCM, 3 = float.
fn audio_format_is_float(tag: u16, bits: u16, subformat: Option<u16>) -> bool {
    const PCM: u16 = 1;
    const FLOAT: u16 = 3;
    const EXTENSIBLE: u16 = 0xFFFE;
    if tag == EXTENSIBLE {
        if let Some(sub) = subformat {
            return sub == FLOAT;
        }
    }
    if tag == FLOAT {
        return true;
    }
    if tag == PCM {
        return false;
    }
    // Mix format with no readable subtype — Windows almost always means float32.
    bits == 32
}

fn read_sample_f32(raw: &[u8], format: &AudioFormat, offset: usize) -> Option<f32> {
    if format.is_float && format.bits_per_sample == 32 {
        if offset + 4 > raw.len() {
            return None;
        }
        let sample = f32::from_le_bytes([
            raw[offset],
            raw[offset + 1],
            raw[offset + 2],
            raw[offset + 3],
        ]);
        return Some(sample.clamp(-1.0, 1.0));
    }
    if format.bits_per_sample == 16 {
        if offset + 2 > raw.len() {
            return None;
        }
        let sample = i16::from_le_bytes([raw[offset], raw[offset + 1]]);
        return Some(sample as f32 / i16::MAX as f32);
    }
    if format.bits_per_sample == 24 {
        if offset + 3 > raw.len() {
            return None;
        }
        let mut value = raw[offset] as i32
            | ((raw[offset + 1] as i32) << 8)
            | ((raw[offset + 2] as i32) << 16);
        if value & 0x80_0000 != 0 {
            value |= !0xFF_FFFF;
        }
        return Some((value as f32 / 8_388_607.0).clamp(-1.0, 1.0));
    }
    if format.bits_per_sample == 32 {
        if offset + 4 > raw.len() {
            return None;
        }
        let sample = i32::from_le_bytes([
            raw[offset],
            raw[offset + 1],
            raw[offset + 2],
            raw[offset + 3],
        ]);
        return Some((sample as f32 / i32::MAX as f32).clamp(-1.0, 1.0));
    }
    None
}

/// Front left/right only. A 5.1 or 7.1 endpoint would otherwise divide speech
/// across silent surround channels, and Deepgram would miss the words.
/// A dead stereo side (meeting audio on one channel) is not averaged in.
fn mix_front_channels(channels: &[f32]) -> f32 {
    if channels.is_empty() {
        return 0.0;
    }
    let pair: &[f32] = if channels.len() > 2 {
        &channels[..2]
    } else {
        channels
    };
    if pair.len() == 1 {
        return pair[0].clamp(-1.0, 1.0);
    }
    let left = pair[0];
    let right = pair[1];
    let left_abs = left.abs();
    let right_abs = right.abs();
    let mixed = if left_abs > right_abs * 6.0 && left_abs > 0.0008 {
        left
    } else if right_abs > left_abs * 6.0 && right_abs > 0.0008 {
        right
    } else {
        (left + right) * 0.5
    };
    mixed.clamp(-1.0, 1.0)
}

fn frame_mono(raw: &[u8], format: &AudioFormat, frame_off: usize) -> Option<f32> {
    let frame = format.block_align.max(1) as usize;
    if frame_off + frame > raw.len() {
        return None;
    }
    let sample_bytes = (format.bits_per_sample / 8).max(1) as usize;
    if sample_bytes == 0 {
        return None;
    }
    let channels = format.channels.max(1) as usize;
    let use_n = channels.min(2).min(frame / sample_bytes);
    if use_n == 0 {
        return None;
    }
    let mut samples = [0.0f32; 2];
    for ch in 0..use_n {
        samples[ch] = read_sample_f32(raw, format, frame_off + ch * sample_bytes)?;
    }
    Some(mix_front_channels(&samples[..use_n]))
}

fn pcm_levels(raw: &[u8], format: &AudioFormat) -> (f32, f32) {
    if raw.is_empty() {
        return (0.0, 0.0);
    }

    let frame = format.block_align.max(1) as usize;
    let mut sum_sq = 0.0_f64;
    let mut count = 0_u64;
    let mut peak = 0.0_f32;
    let mut offset = 0usize;

    while offset + frame <= raw.len() {
        let Some(sample) = frame_mono(raw, format, offset) else {
            if count == 0 {
                // Unknown packing — don't treat the buffer as silence.
                return (1.0, 1.0);
            }
            break;
        };
        let abs = sample.abs();
        if abs > peak {
            peak = abs;
        }
        sum_sq += f64::from(sample) * f64::from(sample);
        count += 1;
        offset += frame;
    }

    if count == 0 {
        return (0.0, 0.0);
    }

    let rms = (sum_sq / count as f64).sqrt() as f32;
    (rms, peak)
}

fn pcm_to_mono_i16_samples(raw: &[u8], format: &AudioFormat) -> Vec<i16> {
    let frame = format.block_align.max(1) as usize;
    if frame == 0 || raw.len() < frame {
        return Vec::new();
    }
    let mut out = Vec::with_capacity(raw.len() / frame);
    let mut offset = 0usize;
    while offset + frame <= raw.len() {
        let Some(sample) = frame_mono(raw, format, offset) else {
            break;
        };
        out.push((sample * i16::MAX as f32) as i16);
        offset += frame;
    }
    out
}

fn resample_mono_16k(samples: &[i16], sample_rate: u32) -> (Vec<i16>, u32) {
    const TARGET: u32 = 16_000;
    if samples.is_empty() || sample_rate == 0 {
        return (Vec::new(), TARGET);
    }
    if sample_rate == TARGET {
        return (samples.to_vec(), TARGET);
    }
    // Keep the real rate in the WAV header when we are already at or under 16 kHz.
    if sample_rate < TARGET {
        return (samples.to_vec(), sample_rate);
    }
    // 48 kHz → 16 kHz (and other integer ratios): average the block. Taking every
    // Nth sample aliases consonants and the model mishears the question.
    if sample_rate % TARGET == 0 {
        let factor = (sample_rate / TARGET) as usize;
        let mut out = Vec::with_capacity(samples.len() / factor);
        let mut index = 0usize;
        while index + factor <= samples.len() {
            let mut acc = 0i32;
            for sample in &samples[index..index + factor] {
                acc += *sample as i32;
            }
            out.push((acc / factor as i32).clamp(i16::MIN as i32, i16::MAX as i32) as i16);
            index += factor;
        }
        return (out, TARGET);
    }
    // 44.1 kHz and other rates must land on a real 16 kHz grid. Rounding the
    // ratio and still writing 16000 in the header plays the clip at the wrong
    // speed, which is enough for the transcript to come out wrong.
    let out_len = ((samples.len() as u64 * TARGET as u64) / sample_rate as u64).max(1) as usize;
    let mut out = Vec::with_capacity(out_len);
    let last = samples.len() - 1;
    for i in 0..out_len {
        let src = (i as f64) * (sample_rate as f64) / (TARGET as f64);
        let idx = (src.floor() as usize).min(last);
        let frac = (src - idx as f64) as f32;
        let a = samples[idx] as f32;
        let b = samples[(idx + 1).min(last)] as f32;
        let mixed = a + (b - a) * frac;
        out.push(mixed.round().clamp(i16::MIN as f32, i16::MAX as f32) as i16);
    }
    (out, TARGET)
}

fn force_16k(samples: &[i16], sample_rate: u32) -> Vec<i16> {
    const TARGET: u32 = 16_000;
    if samples.is_empty() || sample_rate == 0 || sample_rate == TARGET {
        return samples.to_vec();
    }
    let out_len = ((samples.len() as u64 * TARGET as u64) / sample_rate as u64).max(1) as usize;
    let mut out = Vec::with_capacity(out_len);
    let last = samples.len() - 1;
    for i in 0..out_len {
        let src = (i as f64) * (sample_rate as f64) / (TARGET as f64);
        let idx = (src.floor() as usize).min(last);
        let frac = (src - idx as f64) as f32;
        let a = samples[idx] as f32;
        let b = samples[(idx + 1).min(last)] as f32;
        let mixed = a + (b - a) * frac;
        out.push(mixed.round().clamp(i16::MIN as f32, i16::MAX as f32) as i16);
    }
    out
}

/// Quiet loopback (low meeting volume, one live channel) is where words drop out.
/// Lift speech into a range the model can hear. Leave hiss and already-loud clips.
fn normalize_for_speech(samples: &mut [i16]) {
    if samples.len() < 80 {
        return;
    }
    let mut sum = 0i64;
    let mut peak = 0i32;
    for sample in samples.iter() {
        let value = *sample as i32;
        sum += value as i64;
        peak = peak.max(value.abs());
    }
    let mean = (sum / samples.len() as i64) as i32;
    if mean.abs() > 40 {
        peak = 0;
        for sample in samples.iter_mut() {
            let value = (*sample as i32 - mean).clamp(i16::MIN as i32, i16::MAX as i32);
            *sample = value as i16;
            peak = peak.max(value.abs());
        }
    }
    if peak < 500 || peak > 22_000 {
        return;
    }
    let gain = (22_000.0 / peak as f32).min(12.0);
    if gain < 1.15 {
        return;
    }
    for sample in samples.iter_mut() {
        let value = (*sample as f32) * gain;
        *sample = value.round().clamp(i16::MIN as f32, i16::MAX as f32) as i16;
    }
}

fn encode_wav(raw: &[u8], format: &AudioFormat) -> Vec<u8> {
    let mono = pcm_to_mono_i16_samples(raw, format);
    let (mut mono, sample_rate) = resample_mono_16k(&mono, format.sample_rate);
    normalize_for_speech(&mut mono);
    let pcm16: Vec<u8> = mono.iter().flat_map(|sample| sample.to_le_bytes()).collect();

    let channels = 1u16;
    let byte_rate = sample_rate * 2;
    let block_align = 2u16;
    let data_size = pcm16.len() as u32;
    let riff_size = 36 + data_size;

    let mut wav = Vec::with_capacity(44 + pcm16.len());
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&riff_size.to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&channels.to_le_bytes());
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&byte_rate.to_le_bytes());
    wav.extend_from_slice(&block_align.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_size.to_le_bytes());
    wav.extend_from_slice(&pcm16);
    wav
}

fn cap_buffer(pcm: &mut Vec<u8>, format: AudioFormat, live_read: &AtomicUsize) {
    let align = format.block_align.max(1) as usize;
    let max_bytes = format.sample_rate as usize * align * MAX_BUFFER_SECS as usize;
    if pcm.len() > max_bytes {
        let excess = pcm.len() - max_bytes;
        let drain = excess - (excess % align);
        if drain > 0 {
            pcm.drain(0..drain);
            note_front_drain(live_read, drain);
        }
    }
}

fn append_pcm(
    pcm: &Mutex<Vec<u8>>,
    frames: &AtomicU64,
    format: AudioFormat,
    slice: &[u8],
    frame_count: u32,
    live_read: &AtomicUsize,
) {
    if slice.is_empty() {
        return;
    }
    if let Ok(mut buf) = pcm.lock() {
        buf.extend_from_slice(slice);
        cap_buffer(&mut buf, format, live_read);
    }
    frames.fetch_add(frame_count as u64, Ordering::SeqCst);
}

#[cfg(windows)]
fn set_backend(backend: &Mutex<String>, value: &str) {
    if let Ok(mut slot) = backend.lock() {
        *slot = value.into();
    }
}

#[cfg(windows)]
fn run_capture_orchestrator(
    stop: &AtomicBool,
    frames: &AtomicU64,
    pcm: &Mutex<Vec<u8>>,
    format_slot: &Mutex<Option<AudioFormat>>,
    backend: &Mutex<String>,
    live_read: &AtomicUsize,
) -> Result<(), String> {
    let _ = wasapi::initialize_mta();

    while !stop.load(Ordering::SeqCst) {
        // Speakers/headphones first — this is the audio the candidate actually hears
        // (Google Translate, YouTube, Zoom). Process loopback on a random chrome.exe
        // often captures silence and never falls through.
        set_backend(backend, "Device loopback (speakers)");
        match run_device_loopback(stop, frames, pcm, format_slot, live_read) {
            Ok(()) if stop.load(Ordering::SeqCst) => return Ok(()),
            Ok(()) => {}
            Err(err) => {
                eprintln!("[audio] device loopback failed: {err}");
            }
        }

        if stop.load(Ordering::SeqCst) {
            return Ok(());
        }

        if let Some((pid, process_name)) = find_meeting_process() {
            set_backend(
                backend,
                &format!("Process loopback ({process_name})"),
            );
            match run_process_loopback(pid, stop, frames, pcm, format_slot, live_read) {
                Ok(()) if stop.load(Ordering::SeqCst) => return Ok(()),
                Ok(()) => continue,
                Err(err) => {
                    eprintln!("[audio] process loopback failed for {process_name}: {err}");
                }
            }
        }

        if stop.load(Ordering::SeqCst) {
            return Ok(());
        }

        if let Some((pid, process_name)) = find_browser_process() {
            set_backend(backend, &format!("Browser audio ({process_name})"));
            match run_process_loopback(pid, stop, frames, pcm, format_slot, live_read) {
                Ok(()) if stop.load(Ordering::SeqCst) => return Ok(()),
                Ok(()) => continue,
                Err(err) => {
                    eprintln!("[audio] browser loopback failed for {process_name}: {err}");
                }
            }
        }

        if stop.load(Ordering::SeqCst) {
            return Ok(());
        }

        thread::sleep(Duration::from_millis(800));
    }
    Ok(())
}

#[cfg(windows)]
const MEETING_PROCESSES: &[(&str, u8)] = &[
    ("Zoom.exe", 10),
    ("ms-teams.exe", 10),
    ("Teams.exe", 10),
    ("Webex.exe", 9),
    ("slack.exe", 6),
];

const BROWSER_PROCESSES: &[&str] = &["chrome.exe", "msedge.exe", "firefox.exe", "brave.exe"];

#[cfg(windows)]
fn find_browser_process() -> Option<(u32, String)> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };

        let mut matches: Vec<(u32, String)> = Vec::new();
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                let end = entry
                    .szExeFile
                    .iter()
                    .position(|&ch| ch == 0)
                    .unwrap_or(entry.szExeFile.len());
                let name = String::from_utf16_lossy(&entry.szExeFile[..end]);
                let lower = name.to_lowercase();
                if BROWSER_PROCESSES.iter().any(|proc| lower == *proc) {
                    matches.push((entry.th32ProcessID, name));
                }
                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }

        let _ = CloseHandle(snapshot);
        matches.into_iter().max_by_key(|(pid, _)| *pid)
    }
}

#[cfg(windows)]
fn find_meeting_process() -> Option<(u32, String)> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };

        let mut best: Option<(u32, String, u8)> = None;
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                let end = entry
                    .szExeFile
                    .iter()
                    .position(|&ch| ch == 0)
                    .unwrap_or(entry.szExeFile.len());
                let name = String::from_utf16_lossy(&entry.szExeFile[..end]);
                let lower = name.to_lowercase();
                for (process_name, priority) in MEETING_PROCESSES {
                    if lower == process_name.to_lowercase()
                        && best
                            .as_ref()
                            .map(|(_, _, best_priority)| *priority > *best_priority)
                            .unwrap_or(true)
                    {
                        best = Some((entry.th32ProcessID, name.clone(), *priority));
                    }
                }
                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }

        let _ = CloseHandle(snapshot);
        best.map(|(pid, name, _)| (pid, name))
    }
}

#[cfg(windows)]
fn run_process_loopback(
    process_id: u32,
    stop: &AtomicBool,
    frames: &AtomicU64,
    pcm: &Mutex<Vec<u8>>,
    format_slot: &Mutex<Option<AudioFormat>>,
    live_read: &AtomicUsize,
) -> Result<(), String> {
    use wasapi::{AudioClient, Direction, SampleType, StreamMode, WaveFormat};

    let format = AudioFormat {
        sample_rate: 48_000,
        channels: 2,
        block_align: 8,
        bits_per_sample: 32,
        is_float: true,
    };
    if let Ok(mut slot) = format_slot.lock() {
        *slot = Some(format);
    }

    let wave_format = WaveFormat::new(32, 32, &SampleType::Float, 48_000, 2, None);
    let bytes_per_frame = wave_format.get_blockalign() as usize;

    let mut client = AudioClient::new_application_loopback_client(process_id, true)
        .map_err(|e| format!("Process loopback client: {e}"))?;
    client
        .initialize_client(
            &wave_format,
            &Direction::Capture,
            &StreamMode::PollingShared {
                autoconvert: true,
                buffer_duration_hns: 200_000,
            },
        )
        .map_err(|e| format!("Process loopback init: {e}"))?;
    client
        .start_stream()
        .map_err(|e| format!("Process loopback start: {e}"))?;

    let capture = client
        .get_audiocaptureclient()
        .map_err(|e| format!("Process capture client: {e}"))?;

    while !stop.load(Ordering::SeqCst) {
        match capture.get_next_packet_size() {
            Ok(Some(packet)) if packet > 0 => {
                let byte_count = packet as usize * bytes_per_frame;
                let mut buffer = vec![0_u8; byte_count];
                if let Ok((read_frames, _info)) = capture.read_from_device(&mut buffer) {
                    let valid = read_frames as usize * bytes_per_frame;
                    append_pcm(
                        pcm,
                        frames,
                        format,
                        &buffer[..valid.min(buffer.len())],
                        read_frames,
                        live_read,
                    );
                }
            }
            Ok(_) => thread::sleep(Duration::from_millis(20)),
            Err(_) => thread::sleep(Duration::from_millis(40)),
        }
    }

    let _ = client.stop_stream();
    Ok(())
}

#[cfg(windows)]
fn parse_wave_format(mix: *mut windows::Win32::Media::Audio::WAVEFORMATEX) -> AudioFormat {
    unsafe {
        let tag = (*mix).wFormatTag;
        let bits = (*mix).wBitsPerSample;
        // WAVEFORMATEXTENSIBLE: subtype GUID Data1 is 24 bytes in
        // (18-byte WAVEFORMATEX + valid-bits + channel mask).
        let subformat = if tag == 0xFFFE && (*mix).cbSize >= 22 {
            let data1 = std::ptr::read_unaligned((mix as *const u8).add(24) as *const u32);
            Some(data1 as u16)
        } else {
            None
        };
        AudioFormat {
            sample_rate: (*mix).nSamplesPerSec,
            channels: (*mix).nChannels.max(1),
            block_align: (*mix).nBlockAlign.max(1),
            bits_per_sample: bits.max(16),
            is_float: audio_format_is_float(tag, bits, subformat),
        }
    }
}

#[cfg(windows)]
fn run_device_loopback(
    stop: &AtomicBool,
    frames: &AtomicU64,
    pcm: &Mutex<Vec<u8>>,
    format_slot: &Mutex<Option<AudioFormat>>,
    live_read: &AtomicUsize,
) -> Result<(), String> {
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator,
        MMDeviceEnumerator, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED)
            .ok()
            .map_err(|e| format!("COM init failed: {e}"))?;

        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("WASAPI enumerator: {e}"))?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| format!("Default render device: {e}"))?;
        let client: IAudioClient = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| format!("IAudioClient activate: {e}"))?;

        let mix = client
            .GetMixFormat()
            .map_err(|e| format!("GetMixFormat: {e}"))?;
        if mix.is_null() {
            return Err("WASAPI mix format was null".into());
        }

        let format = parse_wave_format(mix);
        if let Ok(mut slot) = format_slot.lock() {
            *slot = Some(format);
        }

        let init = client.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK,
            10_000_000,
            0,
            mix,
            None,
        );
        if let Err(e) = init {
            CoTaskMemFree(Some(mix as *const _ as *const std::ffi::c_void));
            return Err(format!("WASAPI loopback init: {e}"));
        }

        let capture: IAudioCaptureClient = client
            .GetService()
            .map_err(|e| format!("IAudioCaptureClient: {e}"))?;
        client.Start().map_err(|e| format!("WASAPI start: {e}"))?;

        while !stop.load(Ordering::SeqCst) {
            match capture.GetNextPacketSize() {
                Ok(packet) if packet > 0 => {
                    let mut data: *mut u8 = std::ptr::null_mut();
                    let mut num_frames = 0u32;
                    let mut flags = 0u32;
                    if capture
                        .GetBuffer(&mut data, &mut num_frames, &mut flags, None, None)
                        .is_ok()
                        && num_frames > 0
                    {
                        let byte_count = num_frames as usize * format.block_align as usize;
                        // AUDCLNT_BUFFERFLAGS_SILENT: the packet is silence and the
                        // data pointer is undefined. Copying it plants noise that
                        // the transcript then "reads" as words.
                        if flags & 0x2 != 0 {
                            let silent = vec![0u8; byte_count];
                            append_pcm(pcm, frames, format, &silent, num_frames, live_read);
                        } else if !data.is_null() && byte_count > 0 {
                            let slice = std::slice::from_raw_parts(data, byte_count);
                            append_pcm(pcm, frames, format, slice, num_frames, live_read);
                        }
                        let _ = capture.ReleaseBuffer(num_frames);
                    }
                }
                Ok(_) => thread::sleep(Duration::from_millis(20)),
                Err(_) => thread::sleep(Duration::from_millis(40)),
            }
        }

        let _ = client.Stop();
        CoTaskMemFree(Some(mix as *const _ as *const std::ffi::c_void));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pcm16(channels: u16, samples: &[i16]) -> (Vec<u8>, AudioFormat) {
        let mut raw = Vec::with_capacity(samples.len() * 2);
        for sample in samples {
            raw.extend_from_slice(&sample.to_le_bytes());
        }
        let format = AudioFormat {
            sample_rate: 48_000,
            channels,
            block_align: channels * 2,
            bits_per_sample: 16,
            is_float: false,
        };
        (raw, format)
    }

    #[test]
    fn stereo_dead_side_is_not_averaged_away() {
        let mut interleaved = Vec::new();
        for _ in 0..40 {
            interleaved.push(20_000);
            interleaved.push(0);
        }
        let (raw, format) = pcm16(2, &interleaved);
        let mono = pcm_to_mono_i16_samples(&raw, &format);
        assert!(!mono.is_empty());
        assert!(
            mono.iter().all(|sample| sample.abs() > 14_000),
            "speech on one channel must stay loud, got {:?}",
            &mono[..mono.len().min(4)]
        );
    }

    #[test]
    fn surround_uses_front_pair_only() {
        let mut interleaved = Vec::new();
        for _ in 0..20 {
            interleaved.extend_from_slice(&[18_000, 18_000, 0, 0, 0, 0]);
        }
        let (raw, mut format) = pcm16(6, &interleaved);
        format.block_align = 12;
        let mono = pcm_to_mono_i16_samples(&raw, &format);
        assert!(!mono.is_empty());
        assert!(
            mono.iter().all(|sample| sample.abs() > 14_000),
            "front speech must not be diluted by silent surround channels"
        );
    }

    #[test]
    fn resample_48k_keeps_level_and_real_16k_rate() {
        let samples = vec![8_000i16; 4_800];
        let (out, rate) = resample_mono_16k(&samples, 48_000);
        assert_eq!(rate, 16_000);
        assert_eq!(out.len(), 1_600);
        assert!(out.iter().all(|sample| (*sample - 8_000).abs() < 5));
    }

    #[test]
    fn resample_44100_is_actually_16k() {
        let samples = vec![4_000i16; 44_100];
        let (out, rate) = resample_mono_16k(&samples, 44_100);
        assert_eq!(rate, 16_000);
        assert_eq!(out.len(), 16_000);
        assert!(out.iter().all(|sample| (*sample - 4_000).abs() < 5));
    }

    #[test]
    fn quiet_speech_is_lifted() {
        let mut samples = Vec::with_capacity(200);
        for i in 0..200 {
            samples.push(if i % 2 == 0 { 2_000 } else { -2_000 });
        }
        normalize_for_speech(&mut samples);
        let peak = samples.iter().map(|sample| sample.abs()).max().unwrap_or(0);
        assert!(peak >= 20_000, "quiet speech peak was {peak}");
    }

    #[test]
    fn extensible_32bit_pcm_is_not_float() {
        assert!(!audio_format_is_float(0xFFFE, 32, Some(1)));
        assert!(audio_format_is_float(0xFFFE, 32, Some(3)));
        assert!(audio_format_is_float(3, 32, None));
        assert!(!audio_format_is_float(1, 16, None));
    }

    #[test]
    fn packed_24bit_pcm_decodes() {
        let raw = [0x00u8, 0x00, 0x40];
        let format = AudioFormat {
            sample_rate: 48_000,
            channels: 1,
            block_align: 3,
            bits_per_sample: 24,
            is_float: false,
        };
        let mono = pcm_to_mono_i16_samples(&raw, &format);
        assert_eq!(mono.len(), 1);
        assert!(mono[0] > 14_000, "24-bit half-scale became {}", mono[0]);
    }

    #[test]
    fn live_reader_holds_unsent_tail() {
        assert!(
            live_reader_behind(1_000, 20_000, 5_000, 5_400, 80),
            "a recent live reader that has not reached the end must block the take"
        );
        assert!(
            !live_reader_behind(20_000, 20_000, 5_000, 5_400, 80),
            "caught-up reader can be drained"
        );
        assert!(
            !live_reader_behind(19_950, 20_000, 5_000, 5_400, 80),
            "sub-slop gap is not a dropped clause"
        );
        assert!(
            !live_reader_behind(1_000, 20_000, 0, 5_400, 80),
            "no live reader yet — batch STT owns the buffer"
        );
        assert!(
            !live_reader_behind(1_000, 20_000, 1_000, 10_000, 80),
            "a reader that stopped must not block batch STT forever"
        );
    }
}
