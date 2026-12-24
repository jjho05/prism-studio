//! Greedy continuous-thread solver for StringArt (avg & fjzll clamped-sum modes).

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
    if n_count < 3 || stride_w == 0 || residual.is_empty() || max_lines == 0 {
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
    for len in 1..=max_diag {
        inv_norm[len] = if is_sum_mode {
            1.0_f32 / (len as f32).powf(0.28_f32)
        } else {
            1.0_f32 / (len as f32)
        };
    }

    let mut used = vec![0u8; n_count.saturating_mul(n_count)];
    let recent_limit = if is_sum_mode { 20usize } else { 22usize };
    let mut recent = [0usize; 24];
    let mut recent_len = 0usize;
    let mut recent_head = 0usize;

    // Compact u16 chord pixel cache eliminates repeated Bresenham inside the hot loop.
    // Sized for 220x220 grids up to n=280 (~5.32M u16s ~= 10.15 MB worst-case) without doubling reallocs.
    let use_cache = residual.len() <= u16::MAX as usize && n_count <= 280 && limit_lines >= 120;
    let mut chord_meta: Vec<(u32, u16)> = Vec::new();
    let mut chord_pixels: Vec<u16> = Vec::new();
    if use_cache {
        let pair_total = n_count * n_count;
        chord_meta.resize(pair_total, (0, 0));
        let est_cap = (n_count * n_count / 2).saturating_mul(175).min(5_500_000);
        chord_pixels.reserve(est_cap);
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
                if len >= 12 && len <= u16::MAX as usize {
                    chord_meta[a * n_count + b] = (off, len as u16);
                }
            }
        }
    }

    let min_clamp = if is_sum_mode { 0.0_f32 } else { -18.0_f32 };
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
            let diff = if cand > cur { cand - cur } else { cur - cand };
            let ring_dist = diff.min(n_count - diff) as i32;
            if ring_dist < min_dist {
                continue;
            }

            let mut is_recent = false;
            for r in 0..recent_len {
                if recent[r] == cand {
                    is_recent = true;
                    break;
                }
            }
            if is_recent {
                continue;
            }

            let pair_idx = if cur < cand { row_off + cand } else { cand * n_count + cur };
            if used[pair_idx] != 0 {
                continue;
            }

            let (sum, len) = if use_cache {
                let (off, clen) = chord_meta[pair_idx];
                if clen < 12 {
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
            if len < 12 || len >= inv_norm.len() {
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
}
