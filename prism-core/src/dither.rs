//! Shared quantization and dithering kernels (closest, Bayer 4x4, Floyd-Steinberg, Atkinson).

const BAYER_4X4: [[f32; 4]; 4] = [
    [1.0, 9.0, 3.0, 11.0],
    [13.0, 5.0, 15.0, 7.0],
    [4.0, 12.0, 2.0, 10.0],
    [16.0, 8.0, 14.0, 6.0],
];

#[inline]
fn finite_or_zero(v: f32) -> f32 {
    if v.is_finite() {
        v
    } else {
        0.0
    }
}

#[inline]
fn pick_closest_rgb(r: f32, g: f32, b: f32, palette: &[f32]) -> u8 {
    let pal_len = palette.len() / 3;
    let mut best = 0usize;
    let mut best_dist = f32::INFINITY;
    for i in 0..pal_len {
        let o = i * 3;
        let pr = finite_or_zero(palette[o]);
        let pg = finite_or_zero(palette[o + 1]);
        let pb = finite_or_zero(palette[o + 2]);
        let r_mean = (r + pr) * 0.5;
        let dr = r - pr;
        let dg = g - pg;
        let db = b - pb;
        let d = (2.0 + r_mean / 256.0) * dr * dr
            + 4.0 * dg * dg
            + (2.0 + (255.0 - r_mean) / 256.0) * db * db;
        if d.is_finite() && d < best_dist {
            best_dist = d;
            best = i;
        }
    }
    best as u8
}

/// method: 0 = closest, 1 = ordered (Bayer 4x4), 2 = error_diffusion (FS), 3 = atkinson
pub fn quantize_rgb_palette(
    rgb: &[f32],
    width: usize,
    height: usize,
    palette: &[f32],
    method: i32,
    grain_strength: f32,
    out: &mut [u8],
) -> bool {
    let Some(n) = width.checked_mul(height) else {
        return false;
    };
    let Some(n3) = n.checked_mul(3) else {
        return false;
    };
    if n == 0 || rgb.len() < n3 || out.len() < n || palette.len() < 3 || palette.len() / 3 > 256 {
        return false;
    }
    let grain = if grain_strength.is_finite() {
        grain_strength.clamp(0.05, 1.0)
    } else {
        0.5
    };

    match method {
        0 => {
            for (i, slot) in out.iter_mut().enumerate().take(n) {
                let o = i * 3;
                *slot = pick_closest_rgb(
                    finite_or_zero(rgb[o]),
                    finite_or_zero(rgb[o + 1]),
                    finite_or_zero(rgb[o + 2]),
                    palette,
                );
            }
        }
        1 => {
            let ratio = 1.4 + grain * 4.2;
            for y in 0..height {
                for x in 0..width {
                    let i = y * width + x;
                    let o = i * 3;
                    let bias = (BAYER_4X4[x & 3][y & 3] - 8.5) * ratio;
                    out[i] = pick_closest_rgb(
                        (finite_or_zero(rgb[o]) + bias).clamp(0.0, 255.0),
                        (finite_or_zero(rgb[o + 1]) + bias).clamp(0.0, 255.0),
                        (finite_or_zero(rgb[o + 2]) + bias).clamp(0.0, 255.0),
                        palette,
                    );
                }
            }
        }
        2 | 3 => {
            let mut work: Vec<f32> = rgb[..n3].iter().map(|&v| finite_or_zero(v)).collect();
            let is_atk = method == 3;
            let ratio = if is_atk {
                0.08 + grain * 0.075
            } else {
                0.024 + grain * 0.036
            };

            let add_err =
                |wbuf: &mut [f32], nx: isize, ny: isize, er: f32, eg: f32, eb: f32, weight: f32| {
                    if nx < 0 || ny < 0 || nx >= width as isize || ny >= height as isize {
                        return;
                    }
                    let o = ((ny as usize) * width + (nx as usize)) * 3;
                    wbuf[o] += er * weight;
                    wbuf[o + 1] += eg * weight;
                    wbuf[o + 2] += eb * weight;
                };

            for y in 0..height {
                for x in 0..width {
                    let i = y * width + x;
                    let o = i * 3;
                    let r = finite_or_zero(work[o]).clamp(0.0, 255.0);
                    let g = finite_or_zero(work[o + 1]).clamp(0.0, 255.0);
                    let b = finite_or_zero(work[o + 2]).clamp(0.0, 255.0);
                    let best = pick_closest_rgb(r, g, b, palette);
                    out[i] = best;

                    let po = (best as usize) * 3;
                    let er = r - finite_or_zero(palette[po]);
                    let eg = g - finite_or_zero(palette[po + 1]);
                    let eb = b - finite_or_zero(palette[po + 2]);
                    let xi = x as isize;
                    let yi = y as isize;

                    if is_atk {
                        add_err(&mut work, xi + 1, yi, er, eg, eb, ratio);
                        add_err(&mut work, xi + 2, yi, er, eg, eb, ratio);
                        add_err(&mut work, xi - 1, yi + 1, er, eg, eb, ratio);
                        add_err(&mut work, xi, yi + 1, er, eg, eb, ratio);
                        add_err(&mut work, xi + 1, yi + 1, er, eg, eb, ratio);
                        add_err(&mut work, xi, yi + 2, er, eg, eb, ratio);
                    } else {
                        add_err(&mut work, xi + 1, yi, er, eg, eb, ratio * 7.0);
                        add_err(&mut work, xi - 1, yi + 1, er, eg, eb, ratio * 3.0);
                        add_err(&mut work, xi, yi + 1, er, eg, eb, ratio * 5.0);
                        add_err(&mut work, xi + 1, yi + 1, er, eg, eb, ratio * 1.0);
                    }
                }
            }
        }
        _ => return false,
    }

    true
}

#[inline]
fn pick_nearest_scalar(v: f32, levels: &[f32]) -> usize {
    let mut best = 0usize;
    let mut best_dist = f32::INFINITY;
    for (j, &lv) in levels.iter().enumerate() {
        let d = (v - lv).abs();
        if d.is_finite() && d < best_dist {
            best_dist = d;
            best = j;
        }
    }
    best
}

/// Serpentine scalar ramp dithering onto physical reflectances (DiceMosaic).
/// method: 0 = closest, 1 = ordered, 2 = error_diffusion (FS), 3 = atkinson
pub fn quantize_scalar_ramp(
    values: &[f32],
    width: usize,
    height: usize,
    levels: &[f32],
    method: i32,
    out: &mut [u8],
) -> bool {
    let Some(n) = width.checked_mul(height) else {
        return false;
    };
    if n == 0
        || values.len() < n
        || out.len() < n
        || levels.is_empty()
        || levels.len() > 256
        || levels.iter().any(|v| !v.is_finite())
    {
        return false;
    }

    match method {
        0 => {
            for i in 0..n {
                out[i] = pick_nearest_scalar(finite_or_zero(values[i]), levels) as u8;
            }
        }
        1 => {
            let avg_gap = if levels.len() > 1 {
                let mut sum = 0.0_f32;
                for j in 1..levels.len() {
                    sum += (levels[j] - levels[j - 1]).abs();
                }
                sum / ((levels.len() - 1) as f32)
            } else {
                0.1
            };
            let spread_amp = avg_gap * 1.15;
            for y in 0..height {
                for x in 0..width {
                    let i = y * width + x;
                    let bayer = (BAYER_4X4[x & 3][y & 3] / 17.0 - 0.5) * spread_amp;
                    out[i] = pick_nearest_scalar(finite_or_zero(values[i]) + bayer, levels) as u8;
                }
            }
        }
        2 | 3 => {
            let mut work: Vec<f32> = values[..n].iter().map(|&v| finite_or_zero(v)).collect();
            let lo = levels[0].min(levels[levels.len() - 1]);
            let hi = levels[0].max(levels[levels.len() - 1]);
            let is_atk = method == 3;

            let spread = |wbuf: &mut [f32], nx: isize, ny: isize, w: f32, err: f32| {
                if nx < 0 || ny < 0 || nx >= width as isize || ny >= height as isize {
                    return;
                }
                let idx = (ny as usize) * width + (nx as usize);
                wbuf[idx] = (wbuf[idx] + err * w).clamp(lo - 0.18, hi + 0.18);
            };

            for y in 0..height {
                let rev = (y & 1) == 1;
                let dir: isize = if rev { -1 } else { 1 };
                for step in 0..width {
                    let x = if rev { width - 1 - step } else { step };
                    let i = y * width + x;
                    let old_v = finite_or_zero(work[i]).clamp(lo, hi);
                    let best = pick_nearest_scalar(old_v, levels);
                    out[i] = best as u8;
                    let err = old_v - levels[best];
                    let xi = x as isize;
                    let yi = y as isize;

                    if is_atk {
                        spread(&mut work, xi + dir, yi, 0.125, err);
                        spread(&mut work, xi + dir * 2, yi, 0.125, err);
                        spread(&mut work, xi - dir, yi + 1, 0.125, err);
                        spread(&mut work, xi, yi + 1, 0.125, err);
                        spread(&mut work, xi + dir, yi + 1, 0.125, err);
                        spread(&mut work, xi, yi + 2, 0.125, err);
                    } else {
                        spread(&mut work, xi + dir, yi, 7.0 / 16.0, err);
                        spread(&mut work, xi - dir, yi + 1, 3.0 / 16.0, err);
                        spread(&mut work, xi, yi + 1, 5.0 / 16.0, err);
                        spread(&mut work, xi + dir, yi + 1, 1.0 / 16.0, err);
                    }
                }
            }
        }
        _ => return false,
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rgb_closest_picks_exact_colors() {
        let rgb = [255.0, 0.0, 0.0, 0.0, 0.0, 255.0];
        let pal = [0.0, 0.0, 255.0, 255.0, 0.0, 0.0];
        let mut out = [0u8; 2];
        assert!(quantize_rgb_palette(&rgb, 2, 1, &pal, 0, 0.5, &mut out));
        assert_eq!(out, [1, 0]);
    }

    #[test]
    fn ramp_fs_produces_mixed_levels_for_midgray() {
        let vals = vec![0.5_f32; 16];
        let levels = [0.0_f32, 1.0_f32];
        let mut out = vec![0u8; 16];
        assert!(quantize_scalar_ramp(&vals, 4, 4, &levels, 2, &mut out));
        assert!(out.contains(&0) && out.contains(&1));
    }
}
