//! PaintStroke 3D compute kernels: residual error buffer, structure-tensor gradient field,
//! and 24x24 spatial-grid nearest-neighbor stroke ordering.

pub fn compute_error_buf(
    target: &[u8],
    sim: &[u8],
    pixel_count: usize,
    out_err: &mut [f32],
) -> bool {
    if pixel_count == 0
        || target.len() < pixel_count * 4
        || sim.len() < pixel_count * 4
        || out_err.len() < pixel_count
    {
        return false;
    }
    for (i, slot) in out_err.iter_mut().enumerate().take(pixel_count) {
        let o = i * 4;
        let dr = (target[o] as f32) - (sim[o] as f32);
        let dg = (target[o + 1] as f32) - (sim[o + 1] as f32);
        let db = (target[o + 2] as f32) - (sim[o + 2] as f32);
        *slot = (0.32 * dr * dr + 0.48 * dg * dg + 0.20 * db * db).sqrt() * 1.732;
    }
    true
}

fn blur_3x3(src: &[f32], w: usize, h: usize) -> Vec<f32> {
    let mut dst = vec![0.0_f32; w * h];
    for y in 0..h {
        let ym = if y > 0 { y - 1 } else { 0 };
        let yp = if y + 1 < h { y + 1 } else { h - 1 };
        let r0 = ym * w;
        let r1 = y * w;
        let r2 = yp * w;
        for x in 0..w {
            let xm = if x > 0 { x - 1 } else { 0 };
            let xp = if x + 1 < w { x + 1 } else { w - 1 };
            dst[r1 + x] = (src[r0 + xm]
                + 2.0 * src[r0 + x]
                + src[r0 + xp]
                + 2.0 * src[r1 + xm]
                + 4.0 * src[r1 + x]
                + 2.0 * src[r1 + xp]
                + src[r2 + xm]
                + 2.0 * src[r2 + x]
                + src[r2 + xp])
                * (1.0 / 16.0);
        }
    }
    dst
}

pub fn compute_gradient_field(
    raw_lum: &[f32],
    w: usize,
    h: usize,
    out_mag: &mut [f32],
    out_tan: &mut [f32],
) -> bool {
    let Some(n) = w.checked_mul(h) else {
        return false;
    };
    if w < 3 || h < 3 || raw_lum.len() < n || out_mag.len() < n || out_tan.len() < n {
        return false;
    }

    let tmp = blur_3x3(&raw_lum[..n], w, h);
    let lum = blur_3x3(&tmp, w, h);
    drop(tmp);

    let mut raw_mag = vec![0.0_f32; n];
    let mut tensor_diff = vec![0.0_f32; n];
    let mut tensor_cross = vec![0.0_f32; n];

    for y in 1..(h - 1) {
        let r = y * w;
        for x in 1..(w - 1) {
            let idx = r + x;
            let gx = -lum[idx - w - 1] + lum[idx - w + 1] - 2.0 * lum[idx - 1] + 2.0 * lum[idx + 1]
                - lum[idx + w - 1]
                + lum[idx + w + 1];
            let gy = -lum[idx - w - 1] - 2.0 * lum[idx - w] - lum[idx - w + 1]
                + lum[idx + w - 1]
                + 2.0 * lum[idx + w]
                + lum[idx + w + 1];
            raw_mag[idx] = gx.hypot(gy);
            tensor_diff[idx] = gy * gy - gx * gx;
            tensor_cross[idx] = -2.0 * gx * gy;
        }
    }
    drop(lum);

    let smooth_diff = blur_3x3(&tensor_diff, w, h);
    drop(tensor_diff);
    let smooth_cross = blur_3x3(&tensor_cross, w, h);
    drop(tensor_cross);
    let grad_mag = blur_3x3(&raw_mag, w, h);
    drop(raw_mag);
    out_mag[..n].copy_from_slice(&grad_mag);
    drop(grad_mag);

    for y in 0..h {
        let yf = y as f32;
        let r = y * w;
        for x in 0..w {
            let idx = r + x;
            let td = smooth_diff[idx];
            let tc = smooth_cross[idx];
            let coherence = td.hypot(tc);
            out_tan[idx] = if coherence > 0.0022_f32 {
                0.5_f32 * tc.atan2(td)
            } else {
                0.42_f32 + ((x as f32) * 0.015_f32 + yf * 0.012_f32).sin() * 0.55_f32
            };
        }
    }
    true
}

#[inline]
fn finite_or(v: f32, fallback: f32) -> f32 {
    if v.is_finite() {
        v
    } else {
        fallback
    }
}

pub fn order_nearest_neighbor(
    nx: &[f32],
    ny: &[f32],
    x1: &[f32],
    y1: &[f32],
    start_x: f32,
    start_y: f32,
    out_order: &mut [i32],
) -> usize {
    let n = nx.len();
    if n == 0 || ny.len() != n || x1.len() != n || y1.len() != n || out_order.len() < n {
        return 0;
    }
    if n <= 2 {
        for (i, slot) in out_order.iter_mut().enumerate().take(n) {
            *slot = i as i32;
        }
        return n;
    }

    const GRID: usize = 24;
    let mut buckets: Vec<Vec<usize>> = (0..GRID * GRID).map(|_| Vec::new()).collect();
    for i in 0..n {
        let bx = (finite_or(nx[i], 0.0) * (GRID as f32))
            .floor()
            .clamp(0.0, (GRID - 1) as f32) as usize;
        let by = (finite_or(ny[i], 0.0) * (GRID as f32))
            .floor()
            .clamp(0.0, (GRID - 1) as f32) as usize;
        buckets[by * GRID + bx].push(i);
    }

    let mut used = vec![0u8; n];
    let mut cx = finite_or(start_x, 0.0);
    let mut cy = finite_or(start_y, 0.0);
    let mut emitted = 0usize;

    for _ in 0..n {
        let cbx = (cx * (GRID as f32)).floor().clamp(0.0, (GRID - 1) as f32) as isize;
        let cby = (cy * (GRID as f32)).floor().clamp(0.0, (GRID - 1) as f32) as isize;
        let mut best_idx: Option<usize> = None;
        let mut best_dist = f32::INFINITY;

        for rad in 0..(GRID as isize) {
            if best_idx.is_some() && rad > 1 {
                let min_edge = ((rad - 1) as f32) / (GRID as f32);
                if best_dist <= min_edge * min_edge {
                    break;
                }
            }
            let x_lo = (cbx - rad).max(0);
            let x_hi = (cbx + rad).min((GRID - 1) as isize);
            let y_lo = (cby - rad).max(0);
            let y_hi = (cby + rad).min((GRID - 1) as isize);

            for by in y_lo..=y_hi {
                for bx in x_lo..=x_hi {
                    if rad > 0 && bx > x_lo && bx < x_hi && by > y_lo && by < y_hi {
                        continue;
                    }
                    let bucket = &buckets[(by as usize) * GRID + (bx as usize)];
                    for &idx in bucket {
                        if used[idx] != 0 {
                            continue;
                        }
                        let dx = finite_or(nx[idx], 0.0) - cx;
                        let dy = finite_or(ny[idx], 0.0) - cy;
                        let d = dx * dx + dy * dy;
                        if best_idx.is_none() || (d.is_finite() && d < best_dist) {
                            best_dist = if d.is_finite() { d } else { f32::INFINITY };
                            best_idx = Some(idx);
                        }
                    }
                }
            }
        }

        let Some(chosen) = best_idx else {
            break;
        };
        used[chosen] = 1;
        out_order[emitted] = chosen as i32;
        emitted += 1;
        cx = finite_or(x1[chosen], cx);
        cy = finite_or(y1[chosen], cy);
    }

    emitted
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gradient_field_detects_vertical_edge() {
        let w = 16usize;
        let h = 16usize;
        let mut lum = vec![0.0_f32; w * h];
        for y in 0..h {
            for x in 8..w {
                lum[y * w + x] = 1.0;
            }
        }
        let mut mag = vec![0.0_f32; w * h];
        let mut tan = vec![0.0_f32; w * h];
        assert!(compute_gradient_field(&lum, w, h, &mut mag, &mut tan));
        assert!(mag[8 * w + 8] > 1.0);
        // Vertical edge has tangent close to +-pi/2.
        assert!(tan[8 * w + 8].abs() > 1.2);
    }

    #[test]
    fn nn_order_visits_all_strokes_starting_closest() {
        let nx = [0.9_f32, 0.1, 0.52];
        let ny = [0.9_f32, 0.1, 0.49];
        let x1 = [0.92_f32, 0.12, 0.53];
        let y1 = [0.92_f32, 0.12, 0.50];
        let mut out = [0i32; 3];
        assert_eq!(
            order_nearest_neighbor(&nx, &ny, &x1, &y1, 0.5, 0.5, &mut out),
            3
        );
        assert_eq!(out[0], 2);
    }
}
