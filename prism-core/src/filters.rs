//! Shared image filtering and flood-fill kernels (bilateral smoothing, BFS bg removal,
//! 3x3 unsharp mask, separable box blur, and 5x5 mask blur).

/// Exact fast bilateral smoothing matching `applyBilateralSmoothingFast` in maskAndColor.ts.
pub fn bilateral_smooth_rgba(
    src_rgba: &[u8],
    fg_mask: &[u8],
    w: usize,
    h: usize,
    smooth_strength: f32,
    out_rgba: &mut [u8],
) -> bool {
    let n = w.saturating_mul(h);
    let rgba_len = n.saturating_mul(4);
    if n == 0 || src_rgba.len() < rgba_len || fg_mask.len() < n || out_rgba.len() < rgba_len {
        return false;
    }
    if !smooth_strength.is_finite() || smooth_strength <= 0.0 {
        out_rgba[..rgba_len].copy_from_slice(&src_rgba[..rgba_len]);
        return true;
    }

    let norm = smooth_strength / 100.0;
    let passes = if smooth_strength > 55.0 {
        2usize
    } else {
        1usize
    };
    let sigma_color = 16.0 + norm * 38.0;
    let inv_two_sigma_sq = 1.0 / (2.0 * sigma_color * sigma_color);

    let mut range_lut = [0.0_f32; 256 * 3 + 1];
    for (d, slot) in range_lut.iter_mut().enumerate() {
        let dist_per_ch = (d as f32) / 1.732;
        *slot = (-(dist_per_ch * dist_per_ch) * inv_two_sigma_sq).exp();
    }

    let mut cur = src_rgba[..rgba_len].to_vec();
    let mut nxt = vec![0u8; rgba_len];
    let lut_max = range_lut.len() - 1;

    for _ in 0..passes {
        for y in 0..h {
            let y0 = y.saturating_sub(1);
            let y1 = (y + 1).min(h - 1);
            let row = y * w;
            for x in 0..w {
                let idx = row + x;
                let i4 = idx * 4;
                if fg_mask[idx] == 0 {
                    nxt[i4] = cur[i4];
                    nxt[i4 + 1] = cur[i4 + 1];
                    nxt[i4 + 2] = cur[i4 + 2];
                    nxt[i4 + 3] = cur[i4 + 3];
                    continue;
                }
                let cr = cur[i4] as i32;
                let cg = cur[i4 + 1] as i32;
                let cb = cur[i4 + 2] as i32;

                let mut w_sum = 1.0_f32;
                let mut r_acc = cr as f32;
                let mut g_acc = cg as f32;
                let mut b_acc = cb as f32;

                let x0 = x.saturating_sub(1);
                let x1 = (x + 1).min(w - 1);

                for ny in y0..=y1 {
                    let nrow = ny * w;
                    for nx in x0..=x1 {
                        if nx == x && ny == y {
                            continue;
                        }
                        let n_idx = nrow + nx;
                        if fg_mask[n_idx] == 0 {
                            continue;
                        }
                        let n4 = n_idx * 4;
                        let nr = cur[n4] as i32;
                        let ng = cur[n4 + 1] as i32;
                        let nb = cur[n4 + 2] as i32;
                        let diff_sum =
                            ((nr - cr).abs() + (ng - cg).abs() + (nb - cb).abs()) as usize;
                        let wt = range_lut[diff_sum.min(lut_max)];
                        w_sum += wt;
                        r_acc += (nr as f32) * wt;
                        g_acc += (ng as f32) * wt;
                        b_acc += (nb as f32) * wt;
                    }
                }
                nxt[i4] = (r_acc / w_sum).round().clamp(0.0, 255.0) as u8;
                nxt[i4 + 1] = (g_acc / w_sum).round().clamp(0.0, 255.0) as u8;
                nxt[i4 + 2] = (b_acc / w_sum).round().clamp(0.0, 255.0) as u8;
                nxt[i4 + 3] = cur[i4 + 3];
            }
        }
        core::mem::swap(&mut cur, &mut nxt);
    }

    out_rgba[..rgba_len].copy_from_slice(&cur);
    true
}

/// Border BFS background removal (and optional interior holes pass) matching imageFraming.ts.
pub fn bg_flood_fill_rgba(
    rgba: &[u8],
    w: usize,
    h: usize,
    clusters_rgb: &[f32],
    tol_sq: f32,
    remove_holes: bool,
    fg_out: &mut [u8],
) -> bool {
    let n = w.saturating_mul(h);
    let rgba_len = n.saturating_mul(4);
    if n == 0 || rgba.len() < rgba_len || fg_out.len() < n {
        return false;
    }
    let cluster_count = clusters_rgb.len() / 3;

    let is_bg = |idx: usize| -> bool {
        let o = idx * 4;
        if rgba[o + 3] < 90 {
            return true;
        }
        if cluster_count == 0 {
            return false;
        }
        let r = rgba[o] as f32;
        let g = rgba[o + 1] as f32;
        let b = rgba[o + 2] as f32;
        for c in 0..cluster_count {
            let co = c * 3;
            let dr = r - clusters_rgb[co];
            let dg = g - clusters_rgb[co + 1];
            let db = b - clusters_rgb[co + 2];
            if dr * dr + dg * dg + db * db <= tol_sq {
                return true;
            }
        }
        false
    };

    fg_out[..n].fill(1);
    let mut visited = vec![0u8; n];
    let mut queue = Vec::with_capacity(n / 4 + 16);

    for x in 0..w {
        let top = x;
        if visited[top] == 0 && is_bg(top) {
            visited[top] = 1;
            fg_out[top] = 0;
            queue.push(top);
        }
        let bot = (h - 1) * w + x;
        if visited[bot] == 0 && is_bg(bot) {
            visited[bot] = 1;
            fg_out[bot] = 0;
            queue.push(bot);
        }
    }
    for y in 1..h.saturating_sub(1) {
        let left = y * w;
        if visited[left] == 0 && is_bg(left) {
            visited[left] = 1;
            fg_out[left] = 0;
            queue.push(left);
        }
        let right = y * w + (w - 1);
        if visited[right] == 0 && is_bg(right) {
            visited[right] = 1;
            fg_out[right] = 0;
            queue.push(right);
        }
    }

    let mut head = 0usize;
    while head < queue.len() {
        let cur = queue[head];
        head += 1;
        let cx = cur % w;
        let cy = cur / w;

        if cx > 0 {
            let nb = cur - 1;
            if visited[nb] == 0 && is_bg(nb) {
                visited[nb] = 1;
                fg_out[nb] = 0;
                queue.push(nb);
            }
        }
        if cx + 1 < w {
            let nb = cur + 1;
            if visited[nb] == 0 && is_bg(nb) {
                visited[nb] = 1;
                fg_out[nb] = 0;
                queue.push(nb);
            }
        }
        if cy > 0 {
            let nb = cur - w;
            if visited[nb] == 0 && is_bg(nb) {
                visited[nb] = 1;
                fg_out[nb] = 0;
                queue.push(nb);
            }
        }
        if cy + 1 < h {
            let nb = cur + w;
            if visited[nb] == 0 && is_bg(nb) {
                visited[nb] = 1;
                fg_out[nb] = 0;
                queue.push(nb);
            }
        }
    }

    if remove_holes {
        for (i, slot) in fg_out.iter_mut().enumerate().take(n) {
            if *slot != 0 && is_bg(i) {
                *slot = 0;
            }
        }
    }
    true
}

#[inline]
fn sanitize_finite(v: f32) -> f32 {
    if v.is_finite() {
        v
    } else {
        0.0
    }
}

/// 3x3 unsharp mask used by DiceMosaic before local tone recovery.
pub fn unsharp_mask_3x3(
    lum: &[f32],
    cols: usize,
    rows: usize,
    amount: f32,
    out: &mut [f32],
) -> bool {
    let n = cols.saturating_mul(rows);
    if n == 0 || lum.len() < n || out.len() < n {
        return false;
    }
    let safe_amount = sanitize_finite(amount);
    for y in 0..rows {
        let y0 = y.saturating_sub(1);
        let y1 = (y + 1).min(rows - 1);
        let r0 = y0 * cols;
        let r1 = y * cols;
        let r2 = y1 * cols;
        for x in 0..cols {
            let x0 = x.saturating_sub(1);
            let x1 = (x + 1).min(cols - 1);
            let center = sanitize_finite(lum[r1 + x]);
            let blur = (sanitize_finite(lum[r0 + x0])
                + sanitize_finite(lum[r0 + x]) * 2.0
                + sanitize_finite(lum[r0 + x1])
                + sanitize_finite(lum[r1 + x0]) * 2.0
                + center * 4.0
                + sanitize_finite(lum[r1 + x1]) * 2.0
                + sanitize_finite(lum[r2 + x0])
                + sanitize_finite(lum[r2 + x]) * 2.0
                + sanitize_finite(lum[r2 + x1]))
                * (1.0 / 16.0);
            out[r1 + x] = (center + (center - blur) * safe_amount).clamp(0.0, 1.0);
        }
    }
    true
}

/// Fast separable sliding-window box blur used by DiceMosaic & StringArt.
pub fn box_blur_separable(
    src: &[f32],
    cols: usize,
    rows: usize,
    radius: usize,
    out: &mut [f32],
) -> bool {
    let n = cols.saturating_mul(rows);
    if n == 0 || src.len() < n || out.len() < n {
        return false;
    }
    let radius = radius.min(cols.max(rows));
    let mut tmp = vec![0.0_f32; n];
    for y in 0..rows {
        let row = y * cols;
        let mut sum = 0.0_f32;
        let mut cnt = 0usize;
        let init_hi = radius.min(cols - 1);
        for k in 0..=init_hi {
            sum += sanitize_finite(src[row + k]);
            cnt += 1;
        }
        for x in 0..cols {
            tmp[row + x] = sanitize_finite(sum / (cnt as f32));
            let add_x = x + radius + 1;
            if add_x < cols {
                sum += sanitize_finite(src[row + add_x]);
                cnt += 1;
            }
            if x >= radius {
                sum -= sanitize_finite(src[row + (x - radius)]);
                cnt -= 1;
            }
        }
    }
    for x in 0..cols {
        let mut sum = 0.0_f32;
        let mut cnt = 0usize;
        let init_hi = radius.min(rows - 1);
        for k in 0..=init_hi {
            sum += sanitize_finite(tmp[k * cols + x]);
            cnt += 1;
        }
        for y in 0..rows {
            out[y * cols + x] = sanitize_finite(sum / (cnt as f32));
            let add_y = y + radius + 1;
            if add_y < rows {
                sum += sanitize_finite(tmp[add_y * cols + x]);
                cnt += 1;
            }
            if y >= radius {
                sum -= sanitize_finite(tmp[(y - radius) * cols + x]);
                cnt -= 1;
            }
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bilateral_preserves_masked_background_and_smooths_fg() {
        let w = 4usize;
        let h = 4usize;
        let mut rgba = vec![0u8; w * h * 4];
        for i in 0..(w * h) {
            let v = if i % 2 == 0 { 100u8 } else { 112u8 };
            rgba[i * 4] = v;
            rgba[i * 4 + 1] = v;
            rgba[i * 4 + 2] = v;
            rgba[i * 4 + 3] = 255;
        }
        let mut mask = vec![1u8; w * h];
        mask[0] = 0;
        rgba[0] = 250;
        let mut out = vec![0u8; w * h * 4];
        assert!(bilateral_smooth_rgba(&rgba, &mask, w, h, 40.0, &mut out));
        assert_eq!(out[0], 250);
        assert!(out[5 * 4] > 100 && out[5 * 4] < 112);
    }

    #[test]
    fn bg_flood_fill_removes_border_keeps_center() {
        let w = 5usize;
        let h = 5usize;
        let mut rgba = vec![255u8; w * h * 4];
        // Dark center pixel at (2, 2)
        let ci = (2 * w + 2) * 4;
        rgba[ci] = 10;
        rgba[ci + 1] = 10;
        rgba[ci + 2] = 10;
        let clusters = [255.0_f32, 255.0, 255.0];
        let mut fg = vec![0u8; w * h];
        assert!(bg_flood_fill_rgba(
            &rgba, w, h, &clusters, 400.0, false, &mut fg
        ));
        assert_eq!(fg[0], 0);
        assert_eq!(fg[2 * w + 2], 1);
    }

    #[test]
    fn box_blur_preserves_constant_field() {
        let src = vec![0.42_f32; 36];
        let mut out = vec![0.0_f32; 36];
        assert!(box_blur_separable(&src, 6, 6, 2, &mut out));
        assert!(out.iter().all(|&v| (v - 0.42).abs() < 1e-5));
    }

    #[test]
    fn box_blur_and_unsharp_sanitize_non_finite_values() {
        let mut src = vec![0.5_f32; 25];
        src[0] = f32::NAN;
        src[6] = f32::INFINITY;
        src[12] = f32::NEG_INFINITY;
        let mut blur_out = vec![0.0_f32; 25];
        assert!(box_blur_separable(&src, 5, 5, 1, &mut blur_out));
        assert!(blur_out.iter().all(|v| v.is_finite()));
        assert!((blur_out[24] - 0.5).abs() < 1e-5);

        let mut sharp_out = vec![0.0_f32; 25];
        assert!(unsharp_mask_3x3(&src, 5, 5, 1.0, &mut sharp_out));
        assert!(sharp_out.iter().all(|v| v.is_finite()));
        assert!((sharp_out[24] - 0.5).abs() < 1e-5);
    }
}
