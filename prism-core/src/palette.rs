//! Deterministic farthest-point k-means++ palette extractor for RubikMosaic 3D.

#[inline]
fn sanitize_chan(v: f32) -> f32 {
    if v.is_finite() {
        v.clamp(0.0, 255.0)
    } else {
        0.0
    }
}

pub fn extract_adaptive_palette_kmeans(
    rgb: &[f32],
    pixel_count: usize,
    k: usize,
    out_rgb: &mut [f32],
) -> bool {
    let Some(rgb_len) = pixel_count.checked_mul(3) else {
        return false;
    };
    let Some(out_len) = k.checked_mul(3) else {
        return false;
    };
    if k == 0 || pixel_count < k || rgb.len() < rgb_len || out_rgb.len() < out_len {
        return false;
    }

    let stride = (pixel_count / 900).max(1);
    let mut samples: Vec<[f32; 3]> = Vec::with_capacity((pixel_count / stride) + 1);
    let mut i = 0usize;
    while i < pixel_count {
        let o = i * 3;
        samples.push([
            sanitize_chan(rgb[o]),
            sanitize_chan(rgb[o + 1]),
            sanitize_chan(rgb[o + 2]),
        ]);
        i += stride;
    }
    if samples.len() < k {
        return false;
    }

    // Anchor darkest shadow first.
    let mut dark_idx = 0usize;
    let mut min_lum = f32::INFINITY;
    for (idx, &[r, g, b]) in samples.iter().enumerate() {
        let l = 0.299 * r + 0.587 * g + 0.114 * b;
        if l < min_lum {
            min_lum = l;
            dark_idx = idx;
        }
    }

    let mut centroids: Vec<[f32; 3]> = Vec::with_capacity(k);
    centroids.push(samples[dark_idx]);

    // Deterministic farthest-point seeding in perceptual RGB space.
    while centroids.len() < k {
        let mut best_idx = 0usize;
        let mut best_score = -1.0_f32;
        for (idx, &[r, g, b]) in samples.iter().enumerate() {
            let mut nearest = f32::INFINITY;
            for &[cr, cg, cb] in &centroids {
                let dr = r - cr;
                let dg = g - cg;
                let db = b - cb;
                let d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
                if d < nearest {
                    nearest = d;
                }
            }
            if nearest > best_score {
                best_score = nearest;
                best_idx = idx;
            }
        }
        centroids.push(samples[best_idx]);
    }

    let mut sum_r = vec![0.0_f64; k];
    let mut sum_g = vec![0.0_f64; k];
    let mut sum_b = vec![0.0_f64; k];
    let mut cnt = vec![0i32; k];

    for _ in 0..12 {
        sum_r.fill(0.0);
        sum_g.fill(0.0);
        sum_b.fill(0.0);
        cnt.fill(0);

        for &[r, g, b] in &samples {
            let mut best = 0usize;
            let mut best_d = f32::INFINITY;
            for (c, &[cr, cg, cb]) in centroids.iter().enumerate() {
                let dr = r - cr;
                let dg = g - cg;
                let db = b - cb;
                let d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
                if d < best_d {
                    best_d = d;
                    best = c;
                }
            }
            sum_r[best] += r as f64;
            sum_g[best] += g as f64;
            sum_b[best] += b as f64;
            cnt[best] += 1;
        }
        for c in 0..k {
            if cnt[c] > 0 {
                let inv = 1.0 / (cnt[c] as f64);
                centroids[c] = [
                    (sum_r[c] * inv) as f32,
                    (sum_g[c] * inv) as f32,
                    (sum_b[c] * inv) as f32,
                ];
            }
        }
    }

    for (c, &[r, g, b]) in centroids.iter().enumerate() {
        out_rgb[c * 3] = sanitize_chan(r).round().clamp(8.0, 248.0);
        out_rgb[c * 3 + 1] = sanitize_chan(g).round().clamp(8.0, 248.0);
        out_rgb[c * 3 + 2] = sanitize_chan(b).round().clamp(8.0, 248.0);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kmeans_recovers_distinct_primary_colors() {
        let mut rgb = Vec::new();
        for _ in 0..10 {
            rgb.extend_from_slice(&[10.0, 10.0, 10.0]);
            rgb.extend_from_slice(&[240.0, 20.0, 20.0]);
            rgb.extend_from_slice(&[20.0, 20.0, 240.0]);
        }
        let mut out = [0.0_f32; 9];
        assert!(extract_adaptive_palette_kmeans(&rgb, 30, 3, &mut out));
        assert!(out[0] <= 12.0 && out[1] <= 12.0 && out[2] <= 12.0);
    }
}
