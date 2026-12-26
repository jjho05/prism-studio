//! YIN pitch estimation (CMND + parabolic refinement) and autocorrelation BPM detection.

pub fn detect_bpm_from_mono(mono: &[f32], fs: f32) -> f32 {
    let hop = 220usize;
    if !fs.is_finite() || fs <= 0.0 || fs > 1_000_000.0 || mono.len() < hop * 40 {
        return 110.0;
    }
    let frame_count = mono.len() / hop;
    let mut env = vec![0.0_f32; frame_count];
    let mut prev_e = 0.0_f32;

    for (i, slot) in env.iter_mut().enumerate() {
        let base = i * hop;
        let mut e = 0.0_f32;
        for j in 0..hop {
            let s = mono[base + j];
            e += s * s;
        }
        let rms = (e / (hop as f32)).sqrt();
        *slot = (rms - prev_e * 0.85_f32).max(0.0);
        prev_e = rms;
    }

    let mean = env.iter().copied().sum::<f32>() / (env.len() as f32);
    for v in &mut env {
        *v -= mean;
    }

    let frames_per_sec = fs / (hop as f32);
    let mut best_bpm = 120.0_f32;
    let mut best_score = 0.0_f32;

    for bpm in 68..=168 {
        let bpm_f = bpm as f32;
        let lag_f = (60.0_f32 / bpm_f) * frames_per_sec;
        if !lag_f.is_finite() || lag_f <= 0.0 || lag_f >= env.len() as f32 {
            continue;
        }
        let lag = lag_f.round() as usize;
        if lag == 0 || lag.saturating_add(8) >= env.len() {
            continue;
        }
        let limit = env.len() - lag;
        let mut ac = 0.0_f32;
        for i in 0..limit {
            let ei = env[i];
            ac += ei * env[i + lag];
            if i + lag * 2 < env.len() {
                ac += 0.5_f32 * ei * env[i + lag * 2];
            }
        }
        let prior = (-((bpm_f - 108.0_f32) / 48.0_f32).powi(2)).exp();
        let score = (ac / (limit.max(1) as f32)) * (0.75_f32 + 0.25_f32 * prior);
        if score > best_score {
            best_score = score;
            best_bpm = bpm_f;
        }
    }

    best_bpm
}

pub fn estimate_pitch_yin(
    frame: &[f32],
    start_idx: usize,
    win_size: usize,
    fs: f32,
    min_hz: f32,
    max_hz: f32,
    threshold: f32,
) -> Option<[f32; 3]> {
    if win_size < 8
        || !fs.is_finite()
        || fs <= 0.0
        || fs > 1_000_000.0
        || !min_hz.is_finite()
        || min_hz <= 0.0
        || !max_hz.is_finite()
        || max_hz <= min_hz
        || !threshold.is_finite()
        || start_idx.saturating_add(win_size.saturating_mul(2)) >= frame.len()
    {
        return None;
    }

    let mut energy = 0.0_f32;
    for i in 0..win_size {
        let s = frame[start_idx + i];
        energy += s * s;
    }
    let rms = (energy / (win_size as f32)).sqrt();
    if !rms.is_finite() || rms < 0.008_f32 {
        return None;
    }

    let min_tau_f = (fs / max_hz).floor();
    let max_tau_f = (fs / min_hz).ceil();
    if !min_tau_f.is_finite() || !max_tau_f.is_finite() {
        return None;
    }
    let min_tau = min_tau_f.clamp(4.0, (win_size - 2) as f32) as usize;
    let max_tau = max_tau_f.clamp(0.0, (win_size - 2) as f32) as usize;
    if max_tau <= min_tau + 2 {
        return None;
    }

    let mut diff = vec![0.0_f32; max_tau + 1];
    let a = &frame[start_idx..start_idx + win_size];
    for tau in min_tau..=max_tau {
        let b = &frame[start_idx + tau..start_idx + tau + win_size];
        let mut sum = 0.0_f32;
        for (&sa, &sb) in a.iter().zip(b.iter()) {
            let d = sa - sb;
            sum += d * d;
        }
        diff[tau] = sum;
    }

    let mut cmnd = vec![1.0_f32; max_tau + 1];
    let mut running_sum = 0.0_f32;
    for tau in 1..=max_tau {
        running_sum += diff[tau];
        cmnd[tau] = if running_sum > 1.0e-9_f32 {
            (diff[tau] * (tau as f32)) / running_sum
        } else {
            1.0
        };
    }

    let mut best_tau: Option<usize> = None;
    let mut tau = min_tau;
    while tau < max_tau {
        if cmnd[tau] < threshold {
            while tau < max_tau && cmnd[tau + 1] < cmnd[tau] {
                tau += 1;
            }
            best_tau = Some(tau);
            break;
        }
        tau += 1;
    }

    let chosen_tau = match best_tau {
        Some(t) => t,
        None => {
            let mut min_val = 1.0_f32;
            let mut idx: Option<usize> = None;
            for (t, &val) in cmnd.iter().enumerate().take(max_tau + 1).skip(min_tau) {
                if val < min_val {
                    min_val = val;
                    idx = Some(t);
                }
            }
            if min_val > 0.42_f32 {
                return None;
            }
            idx?
        }
    };

    let mut refined_tau = chosen_tau as f32;
    if chosen_tau > min_tau && chosen_tau < max_tau {
        let s0 = cmnd[chosen_tau - 1];
        let s1 = cmnd[chosen_tau];
        let s2 = cmnd[chosen_tau + 1];
        let denom = 2.0_f32 * (2.0_f32 * s1 - s2 - s0);
        if denom.is_finite() && denom.abs() > 1.0e-7_f32 {
            let shift = ((s2 - s0) / denom).clamp(-1.0_f32, 1.0_f32);
            if shift.is_finite() {
                refined_tau += shift;
            }
        }
    }

    let hz = fs / refined_tau.max(1.0);
    if !hz.is_finite() || hz < min_hz || hz > max_hz {
        return None;
    }
    Some([hz, (1.0 - cmnd[chosen_tau]).max(0.0), rms])
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::f32::consts::PI;

    #[test]
    fn yin_detects_a4_440hz() {
        let fs = 22050.0_f32;
        let len = 4096usize;
        let frame: Vec<f32> = (0..len)
            .map(|i| 0.5_f32 * (2.0 * PI * 440.0 * (i as f32) / fs).sin())
            .collect();
        let res = estimate_pitch_yin(&frame, 0, 794, fs, 220.0, 1760.0, 0.2);
        assert!(res.is_some());
        if let Some([hz, clarity, _]) = res {
            assert!((hz - 440.0).abs() < 2.0, "got {hz}");
            assert!(clarity > 0.9, "got {clarity}");
        }
    }
}
