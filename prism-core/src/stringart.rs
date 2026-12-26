//! Greedy continuous-thread solvers for StringArt (mono avg / fjzll sum + joint source-over RGB).

/// Builds a compact u16 Bresenham chord pixel cache for O(1) candidate lookup without recomputation.
fn build_chord_cache(
    nails_xy: &[i32],
    n_count: usize,
    stride_w: usize,
    min_dist: i32,
) -> (Vec<(u32, u16)>, Vec<u16>) {
    let pair_total = n_count * n_count;
    let mut chord_meta = vec![(0u32, 0u16); pair_total];
    let est_cap = (n_count * n_count / 2).saturating_mul(175).min(5_500_000);
    let mut chord_pixels = Vec::with_capacity(est_cap);
    for a in 0..n_count {
        let x0 = nails_xy[a * 2];
        let y0 = nails_xy[a * 2 + 1];
        for b in (a + 1)..n_count {
            let diff = b - a;
            if (diff.min(n_count - diff) as i32) < min_dist {
                continue;
            }
            let x1 = nails_xy[b * 2];
            let y1 = nails_xy[b * 2 + 1];
            let off = chord_pixels.len() as u32;
            let dx = (x1 - x0).abs();
            let dy = (y1 - y0).abs();
            let sx: isize = if x0 < x1 { 1 } else { -1 };
            let sy: isize = if y0 < y1 {
                stride_w as isize
            } else {
                -(stride_w as isize)
            };
            let mut err = dx - dy;
            let mut idx = ((y0 as usize) * stride_w + (x0 as usize)) as isize;
            let end_idx = ((y1 as usize) * stride_w + (x1 as usize)) as isize;
            let max_steps = dx.max(dy) as usize + 1;
            let mut len = 0usize;
            for _ in 0..max_steps {
                chord_pixels.push(idx as u16);
                len += 1;
                if idx == end_idx {
                    break;
                }
                let e2 = err << 1;
                let step_x = e2 > -dy;
                let step_y = e2 < dx;
                if step_x {
                    err -= dy;
                    idx += sx;
                }
                if step_y {
                    err += dx;
                    idx += sy;
                }
            }
            if len >= 10 && len <= u16::MAX as usize {
                chord_meta[a * n_count + b] = (off, len as u16);
            }
        }
    }
    (chord_meta, chord_pixels)
}

#[inline(always)]
fn sum_line_fast(
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
    stride_w: usize,
    residual: &[f32],
) -> (f32, usize) {
    let dx = (x1 - x0).abs();
    let dy = (y1 - y0).abs();
    let sx: isize = if x0 < x1 { 1 } else { -1 };
    let sy: isize = if y0 < y1 {
        stride_w as isize
    } else {
        -(stride_w as isize)
    };
    let mut err = dx - dy;
    let mut idx = ((y0 as usize) * stride_w + (x0 as usize)) as isize;
    let end_idx = ((y1 as usize) * stride_w + (x1 as usize)) as isize;
    let mut sum = 0.0_f32;
    let mut count = 0usize;
    let max_steps = dx.max(dy) as usize + 1;

    // Endpoints are verified in-bounds [0..w) x [0..h), and Bresenham stays inside their AABB.
    for _ in 0..max_steps {
        let u = idx as usize;
        if let Some(&v) = residual.get(u) {
            sum += v;
            count += 1;
        }
        if idx == end_idx {
            break;
        }
        let e2 = err << 1;
        let step_x = e2 > -dy;
        let step_y = e2 < dx;
        if step_x {
            err -= dy;
            idx += sx;
        }
        if step_y {
            err += dx;
            idx += sy;
        }
    }
    (sum, count)
}

#[allow(clippy::too_many_arguments)]
#[inline(always)]
fn subtract_line_fast(
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
    stride_w: usize,
    residual: &mut [f32],
    subtract_amt: f32,
    min_clamp: f32,
) {
    let dx = (x1 - x0).abs();
    let dy = (y1 - y0).abs();
    let sx: isize = if x0 < x1 { 1 } else { -1 };
    let sy: isize = if y0 < y1 {
        stride_w as isize
    } else {
        -(stride_w as isize)
    };
    let mut err = dx - dy;
    let mut idx = ((y0 as usize) * stride_w + (x0 as usize)) as isize;
    let end_idx = ((y1 as usize) * stride_w + (x1 as usize)) as isize;
    let max_steps = dx.max(dy) as usize + 1;

    for _ in 0..max_steps {
        if let Some(cell) = residual.get_mut(idx as usize) {
            let next_v = (*cell - subtract_amt).clamp(min_clamp, 255.0_f32);
            *cell = next_v;
        }
        if idx == end_idx {
            break;
        }
        let e2 = err << 1;
        let step_x = e2 > -dy;
        let step_y = e2 < dx;
        if step_x {
            err -= dy;
            idx += sx;
        }
        if step_y {
            err += dx;
            idx += sy;
        }
    }
}

#[allow(clippy::too_many_arguments)]
pub fn solve_greedy_into(
    residual: &mut [f32],
    stride_w: usize,
    nails_xy: &[i32],
    max_lines: usize,
    min_dist: i32,
    subtract_amt: f32,
    start_nail: usize,
    is_sum_mode: bool,
    out_pairs: &mut [i32],
) -> usize {
    let n_count = nails_xy.len() / 2;
    if n_count < 3
        || stride_w == 0
        || residual.is_empty()
        || max_lines == 0
        || !subtract_amt.is_finite()
        || subtract_amt <= 0.0
    {
        return 0;
    }
    let max_out_pairs = out_pairs.len() / 2;
    let limit_lines = max_lines.min(max_out_pairs);
    if limit_lines == 0 {
        return 0;
    }

    let grid_h = residual.len() / stride_w;
    if grid_h == 0 {
        return 0;
    }
    // Validate all nail coordinates lie inside the residual grid once up front.
    for i in 0..n_count {
        let nx = nails_xy[i * 2];
        let ny = nails_xy[i * 2 + 1];
        if nx < 0 || ny < 0 || (nx as usize) >= stride_w || (ny as usize) >= grid_h {
            return 0;
        }
    }

    let max_diag = stride_w.saturating_add(grid_h).saturating_add(8);
    // Precompute 1 / len^0.28 (or 1 / len) to avoid powf inside the hot candidate loop.
    let mut inv_norm = vec![1.0_f32; max_diag + 1];
    for (len, slot) in inv_norm.iter_mut().enumerate().skip(1).take(max_diag) {
        *slot = if is_sum_mode {
            1.0_f32 / (len as f32).powf(0.28_f32)
        } else {
            1.0_f32 / (len as f32)
        };
    }

    let mut used = vec![0u8; n_count.saturating_mul(n_count)];
    let recent_limit = if is_sum_mode { 20usize } else { 18usize };
    let mut recent = [0usize; 24];
    let mut recent_len = 0usize;
    let mut recent_head = 0usize;

    // Compact u16 chord pixel cache eliminates repeated Bresenham inside the hot loop.
    let use_cache = residual.len() <= u16::MAX as usize && n_count <= 280 && limit_lines >= 120;
    let (chord_meta, chord_pixels) = if use_cache {
        build_chord_cache(nails_xy, n_count, stride_w, min_dist)
    } else {
        (Vec::new(), Vec::new())
    };

    // True unclamped L2 residual (-255) in avg mode lets bright areas stop hogging chords and balances tone accurately.
    let min_clamp = if is_sum_mode { 0.0_f32 } else { -255.0_f32 };
    let mut cur = start_nail % n_count;
    let mut emitted = 0usize;

    for _ in 0..limit_lines {
        let x0 = nails_xy[cur * 2];
        let y0 = nails_xy[cur * 2 + 1];
        let mut best_nail: Option<usize> = None;
        let mut best_score = -1.0e9_f32;
        let row_off = cur * n_count;

        for cand in 0..n_count {
            if cand == cur {
                continue;
            }
            let diff = cand.abs_diff(cur);
            let ring_dist = diff.min(n_count - diff) as i32;
            if ring_dist < min_dist {
                continue;
            }

            let is_recent = recent[..recent_len].contains(&cand);
            if is_recent {
                continue;
            }

            let pair_idx = if cur < cand {
                row_off + cand
            } else {
                cand * n_count + cur
            };
            if used[pair_idx] != 0 {
                continue;
            }

            let (sum, len) = if use_cache {
                let (off, clen) = chord_meta[pair_idx];
                if clen < 10 {
                    continue;
                }
                let start = off as usize;
                let end = start + (clen as usize);
                let mut acc = 0.0_f32;
                for &pi in &chord_pixels[start..end] {
                    if let Some(&v) = residual.get(pi as usize) {
                        acc += v;
                    }
                }
                (acc, clen as usize)
            } else {
                let x1 = nails_xy[cand * 2];
                let y1 = nails_xy[cand * 2 + 1];
                sum_line_fast(x0, y0, x1, y1, stride_w, residual)
            };
            if len < 10 || len >= inv_norm.len() {
                continue;
            }
            let score = sum * inv_norm[len];
            if score > best_score {
                best_score = score;
                best_nail = Some(cand);
            }
        }

        let Some(next_nail) = best_nail else {
            break;
        };
        // Exact L2 optimality stop: adding a chord of weight `sub` lowers ||target - canvas||^2 iff mean(res) > sub/2.
        if !is_sum_mode && emitted >= 500 && best_score <= subtract_amt * 0.5_f32 {
            break;
        }

        let pair_idx = if cur < next_nail {
            row_off + next_nail
        } else {
            next_nail * n_count + cur
        };

        if use_cache {
            let (off, clen) = chord_meta[pair_idx];
            let start = off as usize;
            let end = start + (clen as usize);
            for &pi in &chord_pixels[start..end] {
                if let Some(cell) = residual.get_mut(pi as usize) {
                    *cell = (*cell - subtract_amt).clamp(min_clamp, 255.0_f32);
                }
            }
        } else {
            let x1 = nails_xy[next_nail * 2];
            let y1 = nails_xy[next_nail * 2 + 1];
            subtract_line_fast(x0, y0, x1, y1, stride_w, residual, subtract_amt, min_clamp);
        }
        used[pair_idx] = 1;

        out_pairs[emitted * 2] = cur as i32;
        out_pairs[emitted * 2 + 1] = next_nail as i32;
        emitted += 1;

        if recent_len < recent_limit {
            recent[recent_len] = cur;
            recent_len += 1;
        } else {
            recent[recent_head] = cur;
            recent_head = (recent_head + 1) % recent_limit;
        }
        cur = next_nail;
    }

    emitted
}

/// Joint source-over RGB greedy StringArt solver.
/// Minimizes exact squared RGB error across `palette_rgb` (K x 3) against `target_rgb` (N x 3)
/// using Canvas 2D source-over compositing: cur[p] += alpha_step * (C - cur[p]).
/// Emits `(from, to, thread_idx)` triples into `out_triples`.
#[allow(clippy::too_many_arguments)]
pub fn solve_rgb_greedy_into(
    target_rgb: &[f32],
    bg_rgb: &[f32],
    stride_w: usize,
    nails_xy: &[i32],
    palette_rgb: &[f32],
    max_lines: usize,
    min_dist: i32,
    alpha_step: f32,
    out_triples: &mut [i32],
) -> usize {
    let n_count = nails_xy.len() / 2;
    let k_colors = palette_rgb.len() / 3;
    let pixel_count = target_rgb.len() / 3;
    if n_count < 3
        || k_colors == 0
        || k_colors > 12
        || stride_w == 0
        || pixel_count == 0
        || bg_rgb.len() < 3
        || max_lines == 0
    {
        return 0;
    }
    let grid_h = pixel_count / stride_w;
    if grid_h == 0 || grid_h * stride_w != pixel_count {
        return 0;
    }
    let limit_lines = max_lines.min(out_triples.len() / 3);
    if limit_lines == 0 {
        return 0;
    }
    for i in 0..n_count {
        let nx = nails_xy[i * 2];
        let ny = nails_xy[i * 2 + 1];
        if nx < 0 || ny < 0 || (nx as usize) >= stride_w || (ny as usize) >= grid_h {
            return 0;
        }
    }

    if !alpha_step.is_finite() {
        return 0;
    }
    let a_s = alpha_step.clamp(0.03, 0.45);
    let use_cache = pixel_count <= u16::MAX as usize && n_count <= 280;
    let (chord_meta, chord_pixels) = if use_cache {
        build_chord_cache(nails_xy, n_count, stride_w, min_dist)
    } else {
        return 0;
    };

    let mut cur = vec![0.0_f32; pixel_count * 3];
    for p in 0..pixel_count {
        cur[p * 3] = bg_rgb[0];
        cur[p * 3 + 1] = bg_rgb[1];
        cur[p * 3 + 2] = bg_rgb[2];
    }

    let pair_stride = n_count * n_count;
    let mut used = vec![0u8; k_colors.saturating_mul(pair_stride)];
    let mut cur_nail: Vec<usize> = (0..k_colors).map(|ti| (ti * n_count) / k_colors).collect();
    let recent_limit = 14usize;
    let mut recent = vec![0usize; k_colors * recent_limit];
    let mut recent_len = vec![0usize; k_colors];
    let mut recent_head = vec![0usize; k_colors];
    let mut emitted = 0usize;

    for step in 0..limit_lines {
        let mut picked = false;
        for off_ti in 0..k_colors {
            let ti = (step + off_ti) % k_colors;
            let cr = palette_rgb[ti * 3];
            let cg = palette_rgb[ti * 3 + 1];
            let cb = palette_rgb[ti * 3 + 2];
            let u = cur_nail[ti];
            let used_base = ti * pair_stride;
            let rec_base = ti * recent_limit;
            let rlen = recent_len[ti];

            let mut best_j: Option<usize> = None;
            let mut best_sc = 2.0_f32;

            for cand in 0..n_count {
                if cand == u {
                    continue;
                }
                let diff = cand.abs_diff(u);
                if (diff.min(n_count - diff) as i32) < min_dist {
                    continue;
                }
                let mut is_rec = false;
                for r in 0..rlen {
                    if recent[rec_base + r] == cand {
                        is_rec = true;
                        break;
                    }
                }
                if is_rec {
                    continue;
                }
                let pair_idx = if u < cand {
                    u * n_count + cand
                } else {
                    cand * n_count + u
                };
                if used[used_base + pair_idx] != 0 {
                    continue;
                }
                let (coff, clen) = chord_meta[pair_idx];
                if clen < 10 {
                    continue;
                }
                let start = coff as usize;
                let end = start + (clen as usize);
                let mut acc = 0.0_f32;
                for &pi in &chord_pixels[start..end] {
                    let o = (pi as usize) * 3;
                    let dr = cr - cur[o];
                    let dg = cg - cur[o + 1];
                    let db = cb - cur[o + 2];
                    let er = target_rgb[o] - cur[o];
                    let eg = target_rgb[o + 1] - cur[o + 1];
                    let eb = target_rgb[o + 2] - cur[o + 2];
                    acc += 2.0_f32 * (er * dr + eg * dg + eb * db)
                        - a_s * (dr * dr + dg * dg + db * db);
                }
                let sc = acc / (clen as f32);
                if sc > best_sc {
                    best_sc = sc;
                    best_j = Some(cand);
                }
            }

            if let Some(v) = best_j {
                let pair_idx = if u < v {
                    u * n_count + v
                } else {
                    v * n_count + u
                };
                let (coff, clen) = chord_meta[pair_idx];
                let start = coff as usize;
                let end = start + (clen as usize);
                for &pi in &chord_pixels[start..end] {
                    let o = (pi as usize) * 3;
                    cur[o] += a_s * (cr - cur[o]);
                    cur[o + 1] += a_s * (cg - cur[o + 1]);
                    cur[o + 2] += a_s * (cb - cur[o + 2]);
                }
                used[used_base + pair_idx] = 1;
                out_triples[emitted * 3] = u as i32;
                out_triples[emitted * 3 + 1] = v as i32;
                out_triples[emitted * 3 + 2] = ti as i32;
                emitted += 1;

                if recent_len[ti] < recent_limit {
                    recent[rec_base + recent_len[ti]] = u;
                    recent_len[ti] += 1;
                } else {
                    let head = recent_head[ti];
                    recent[rec_base + head] = u;
                    recent_head[ti] = (head + 1) % recent_limit;
                }
                cur_nail[ti] = v;
                picked = true;
                break;
            }
        }
        if !picked {
            break;
        }
    }

    emitted
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greedy_finds_dark_chord_and_reduces_residual() {
        let w = 64usize;
        let h = 64usize;
        let mut residual = vec![20.0_f32; w * h];
        // Draw a strong dark band along y = 32 between x = 4 and x = 60.
        for x in 4..60 {
            residual[32 * w + x] = 240.0;
        }
        let nails = vec![4, 32, 32, 4, 60, 32, 32, 60, 12, 12, 52, 52];
        let mut out = vec![0i32; 16];
        let n = solve_greedy_into(&mut residual, w, &nails, 4, 1, 80.0, 0, false, &mut out);
        assert!(n >= 1);
        assert_eq!(out[0], 0);
        assert_eq!(out[1], 2);
        assert!(residual[32 * w + 30] < 240.0);
    }

    #[test]
    fn rgb_greedy_picks_cobalt_thread_for_blue_band() {
        let w = 48usize;
        let h = 48usize;
        let bg = [245.0_f32, 242.0, 236.0];
        let mut target = vec![0.0_f32; w * h * 3];
        for p in 0..(w * h) {
            target[p * 3] = bg[0];
            target[p * 3 + 1] = bg[1];
            target[p * 3 + 2] = bg[2];
        }
        for x in 4..44 {
            let o = (24 * w + x) * 3;
            target[o] = 50.0;
            target[o + 1] = 100.0;
            target[o + 2] = 180.0;
        }
        let nails = vec![4, 24, 24, 4, 44, 24, 24, 44];
        let palette = [20.0_f32, 20.0, 20.0, 50.0, 100.0, 180.0];
        let mut out = vec![0i32; 18];
        let n = solve_rgb_greedy_into(&target, &bg, w, &nails, &palette, 4, 1, 0.25, &mut out);
        assert!(n >= 2);
        let saw_blue = (0..n).any(|i| out[i * 3 + 2] == 1);
        assert!(saw_blue, "cobalt thread should be woven onto the blue band");
        assert!((out[0] == 0 && out[1] == 2) || (out[0] == 2 && out[1] == 0));
    }
}
