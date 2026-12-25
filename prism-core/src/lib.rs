//! Zero-dependency Rust/WASM compute core for Prism Studio.
//! Exposes a minimal C-ABI operating directly on linear WebAssembly memory.

pub mod audio;
pub mod dither;
pub mod fft;
pub mod filters;
pub mod paintstroke;
pub mod palette;
pub mod stringart;

use std::alloc::{alloc, dealloc, Layout};
use std::slice;

/// # Safety
/// Caller must pass a valid layout size and power-of-two alignment.
#[no_mangle]
pub unsafe extern "C" fn wasm_alloc(size: usize, align: usize) -> *mut u8 {
    if size == 0 || !align.is_power_of_two() {
        return core::ptr::null_mut();
    }
    let Ok(layout) = Layout::from_size_align(size, align) else {
        return core::ptr::null_mut();
    };
    // SAFETY: layout is verified non-zero size and power-of-two alignment.
    unsafe { alloc(layout) }
}

/// # Safety
/// `ptr` must have been allocated by `wasm_alloc` with the same `size` and `align`.
#[no_mangle]
pub unsafe extern "C" fn wasm_dealloc(ptr: *mut u8, size: usize, align: usize) {
    if ptr.is_null() || size == 0 || !align.is_power_of_two() {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(size, align) {
        // SAFETY: caller passes exact pointer/size/align previously returned by wasm_alloc.
        unsafe { dealloc(ptr, layout) };
    }
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching the given lengths.
#[no_mangle]
pub unsafe extern "C" fn stringart_solve_greedy(
    residual_ptr: *mut f32,
    residual_len: usize,
    stride_w: usize,
    nails_xy_ptr: *const i32,
    nails_count: usize,
    max_lines: usize,
    min_dist: i32,
    subtract_amt: f32,
    start_nail: usize,
    solver_mode: i32,
    out_pairs_ptr: *mut i32,
    out_pairs_cap: usize,
) -> usize {
    if residual_ptr.is_null() || nails_xy_ptr.is_null() || out_pairs_ptr.is_null() {
        return 0;
    }
    let Some(nails_len) = nails_count.checked_mul(2) else {
        return 0;
    };
    let Some(out_len) = out_pairs_cap.checked_mul(2) else {
        return 0;
    };
    // SAFETY: JS loader allocates disjoint buffers in linear memory via wasm_alloc.
    let (residual, nails_xy, out_pairs) = unsafe {
        (
            slice::from_raw_parts_mut(residual_ptr, residual_len),
            slice::from_raw_parts(nails_xy_ptr, nails_len),
            slice::from_raw_parts_mut(out_pairs_ptr, out_len),
        )
    };
    stringart::solve_greedy_into(
        residual,
        stride_w,
        nails_xy,
        max_lines,
        min_dist,
        subtract_amt,
        start_nail,
        solver_mode == 1,
        out_pairs,
    )
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching the given lengths.
#[no_mangle]
pub unsafe extern "C" fn stringart_solve_rgb_greedy(
    target_rgb_ptr: *const f32,
    target_rgb_len: usize,
    bg_rgb_ptr: *const f32,
    stride_w: usize,
    nails_xy_ptr: *const i32,
    nails_count: usize,
    palette_rgb_ptr: *const f32,
    palette_count: usize,
    max_lines: usize,
    min_dist: i32,
    alpha_step: f32,
    out_triples_ptr: *mut i32,
    out_triples_cap: usize,
) -> usize {
    if target_rgb_ptr.is_null()
        || bg_rgb_ptr.is_null()
        || nails_xy_ptr.is_null()
        || palette_rgb_ptr.is_null()
        || out_triples_ptr.is_null()
    {
        return 0;
    }
    let Some(nails_len) = nails_count.checked_mul(2) else {
        return 0;
    };
    let Some(pal_len) = palette_count.checked_mul(3) else {
        return 0;
    };
    let Some(out_len) = out_triples_cap.checked_mul(3) else {
        return 0;
    };
    // SAFETY: JS loader allocates disjoint buffers in linear memory via wasm_alloc.
    let (target_rgb, bg_rgb, nails_xy, palette_rgb, out_triples) = unsafe {
        (
            slice::from_raw_parts(target_rgb_ptr, target_rgb_len),
            slice::from_raw_parts(bg_rgb_ptr, 3),
            slice::from_raw_parts(nails_xy_ptr, nails_len),
            slice::from_raw_parts(palette_rgb_ptr, pal_len),
            slice::from_raw_parts_mut(out_triples_ptr, out_len),
        )
    };
    stringart::solve_rgb_greedy_into(
        target_rgb,
        bg_rgb,
        stride_w,
        nails_xy,
        palette_rgb,
        max_lines,
        min_dist,
        alpha_step,
        out_triples,
    )
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching the given lengths.
#[no_mangle]
pub unsafe extern "C" fn dither_quantize_rgb(
    rgb_ptr: *const f32,
    width: usize,
    height: usize,
    pal_ptr: *const f32,
    pal_len: usize,
    method: i32,
    grain_strength: f32,
    out_ptr: *mut u8,
) -> i32 {
    if rgb_ptr.is_null() || pal_ptr.is_null() || out_ptr.is_null() {
        return 0;
    }
    let Some(n) = width.checked_mul(height) else {
        return 0;
    };
    let Some(rgb_len) = n.checked_mul(3) else {
        return 0;
    };
    let Some(pal_f_len) = pal_len.checked_mul(3) else {
        return 0;
    };
    // SAFETY: buffers allocated via wasm_alloc with matching lengths.
    let (rgb, pal, out) = unsafe {
        (
            slice::from_raw_parts(rgb_ptr, rgb_len),
            slice::from_raw_parts(pal_ptr, pal_f_len),
            slice::from_raw_parts_mut(out_ptr, n),
        )
    };
    if dither::quantize_rgb_palette(rgb, width, height, pal, method, grain_strength, out) {
        1
    } else {
        0
    }
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching the given lengths.
#[no_mangle]
pub unsafe extern "C" fn dither_quantize_ramp(
    vals_ptr: *const f32,
    width: usize,
    height: usize,
    levels_ptr: *const f32,
    levels_len: usize,
    method: i32,
    out_ptr: *mut u8,
) -> i32 {
    if vals_ptr.is_null() || levels_ptr.is_null() || out_ptr.is_null() {
        return 0;
    }
    let Some(n) = width.checked_mul(height) else {
        return 0;
    };
    // SAFETY: buffers allocated via wasm_alloc with matching lengths.
    let (vals, levels, out) = unsafe {
        (
            slice::from_raw_parts(vals_ptr, n),
            slice::from_raw_parts(levels_ptr, levels_len),
            slice::from_raw_parts_mut(out_ptr, n),
        )
    };
    if dither::quantize_scalar_ramp(vals, width, height, levels, method, out) {
        1
    } else {
        0
    }
}

/// # Safety
/// `re_ptr` and `im_ptr` must be valid, disjoint buffers of length `n`.
#[no_mangle]
pub unsafe extern "C" fn fft_radix2(
    re_ptr: *mut f64,
    im_ptr: *mut f64,
    n: usize,
    inverse: i32,
) -> i32 {
    if re_ptr.is_null() || im_ptr.is_null() || n < 2 {
        return 0;
    }
    // SAFETY: JS loader passes disjoint f64 slices of length n.
    let (re, im) = unsafe {
        (
            slice::from_raw_parts_mut(re_ptr, n),
            slice::from_raw_parts_mut(im_ptr, n),
        )
    };
    if fft::fft_radix2_inplace(re, im, inverse != 0) {
        1
    } else {
        0
    }
}

/// # Safety
/// `mono_ptr` must point to `mono_len` valid `f32` values.
#[no_mangle]
pub unsafe extern "C" fn detect_bpm(mono_ptr: *const f32, mono_len: usize, fs: f32) -> f32 {
    if mono_ptr.is_null() || mono_len == 0 {
        return 110.0;
    }
    // SAFETY: JS loader allocates f32 slice of length mono_len.
    let mono = unsafe { slice::from_raw_parts(mono_ptr, mono_len) };
    audio::detect_bpm_from_mono(mono, fs)
}

/// # Safety
/// `frame_ptr` must hold `frame_len` `f32`s and `out_ptr` must hold at least 3 writable `f32`s.
#[no_mangle]
pub unsafe extern "C" fn yin_detect_pitch(
    frame_ptr: *const f32,
    frame_len: usize,
    start_idx: usize,
    win_size: usize,
    fs: f32,
    min_hz: f32,
    max_hz: f32,
    threshold: f32,
    out_ptr: *mut f32,
) -> i32 {
    if frame_ptr.is_null() || out_ptr.is_null() || frame_len == 0 {
        return 0;
    }
    // SAFETY: JS loader allocates frame_len f32 input and 3-f32 output buffer.
    let (frame, out) = unsafe {
        (
            slice::from_raw_parts(frame_ptr, frame_len),
            slice::from_raw_parts_mut(out_ptr, 3),
        )
    };
    if let Some(res) =
        audio::estimate_pitch_yin(frame, start_idx, win_size, fs, min_hz, max_hz, threshold)
    {
        out.copy_from_slice(&res);
        1
    } else {
        0
    }
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching `pixel_count`.
#[no_mangle]
pub unsafe extern "C" fn paint_error_buf(
    target_ptr: *const u8,
    sim_ptr: *const u8,
    pixel_count: usize,
    out_err_ptr: *mut f32,
) -> i32 {
    if target_ptr.is_null() || sim_ptr.is_null() || out_err_ptr.is_null() || pixel_count == 0 {
        return 0;
    }
    let Some(rgba_len) = pixel_count.checked_mul(4) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching buffers.
    let (target, sim, out_err) = unsafe {
        (
            slice::from_raw_parts(target_ptr, rgba_len),
            slice::from_raw_parts(sim_ptr, rgba_len),
            slice::from_raw_parts_mut(out_err_ptr, pixel_count),
        )
    };
    if paintstroke::compute_error_buf(target, sim, pixel_count, out_err) {
        1
    } else {
        0
    }
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers of length `w * h`.
#[no_mangle]
pub unsafe extern "C" fn paint_gradient_field(
    raw_lum_ptr: *const f32,
    w: usize,
    h: usize,
    out_mag_ptr: *mut f32,
    out_tan_ptr: *mut f32,
) -> i32 {
    if raw_lum_ptr.is_null() || out_mag_ptr.is_null() || out_tan_ptr.is_null() {
        return 0;
    }
    let Some(n) = w.checked_mul(h) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching buffers.
    let (raw_lum, out_mag, out_tan) = unsafe {
        (
            slice::from_raw_parts(raw_lum_ptr, n),
            slice::from_raw_parts_mut(out_mag_ptr, n),
            slice::from_raw_parts_mut(out_tan_ptr, n),
        )
    };
    if paintstroke::compute_gradient_field(raw_lum, w, h, out_mag, out_tan) {
        1
    } else {
        0
    }
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers of length `count`.
#[no_mangle]
pub unsafe extern "C" fn paint_nn_order(
    nx_ptr: *const f32,
    ny_ptr: *const f32,
    x1_ptr: *const f32,
    y1_ptr: *const f32,
    count: usize,
    start_x: f32,
    start_y: f32,
    out_order_ptr: *mut i32,
) -> usize {
    if nx_ptr.is_null()
        || ny_ptr.is_null()
        || x1_ptr.is_null()
        || y1_ptr.is_null()
        || out_order_ptr.is_null()
        || count == 0
    {
        return 0;
    }
    // SAFETY: JS loader allocates matching buffers of length count.
    let (nx, ny, x1, y1, out_order) = unsafe {
        (
            slice::from_raw_parts(nx_ptr, count),
            slice::from_raw_parts(ny_ptr, count),
            slice::from_raw_parts(x1_ptr, count),
            slice::from_raw_parts(y1_ptr, count),
            slice::from_raw_parts_mut(out_order_ptr, count),
        )
    };
    paintstroke::order_nearest_neighbor(nx, ny, x1, y1, start_x, start_y, out_order)
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching `w * h`.
#[no_mangle]
pub unsafe extern "C" fn bilateral_smooth(
    src_rgba_ptr: *const u8,
    fg_mask_ptr: *const u8,
    w: usize,
    h: usize,
    smooth_strength: f32,
    out_rgba_ptr: *mut u8,
) -> i32 {
    if src_rgba_ptr.is_null() || fg_mask_ptr.is_null() || out_rgba_ptr.is_null() {
        return 0;
    }
    let Some(n) = w.checked_mul(h) else {
        return 0;
    };
    let Some(rgba_len) = n.checked_mul(4) else {
        return 0;
    };
    // SAFETY: JS loader allocates disjoint buffers of matching sizes.
    let (src, mask, out) = unsafe {
        (
            slice::from_raw_parts(src_rgba_ptr, rgba_len),
            slice::from_raw_parts(fg_mask_ptr, n),
            slice::from_raw_parts_mut(out_rgba_ptr, rgba_len),
        )
    };
    if filters::bilateral_smooth_rgba(src, mask, w, h, smooth_strength, out) {
        1
    } else {
        0
    }
}

/// # Safety
/// All non-null pointers must refer to valid, disjoint buffers matching `w * h` and `cluster_count`.
#[no_mangle]
pub unsafe extern "C" fn bg_flood_fill(
    rgba_ptr: *const u8,
    w: usize,
    h: usize,
    clusters_ptr: *const f32,
    cluster_count: usize,
    tol_sq: f32,
    remove_holes: i32,
    fg_out_ptr: *mut u8,
) -> i32 {
    if rgba_ptr.is_null() || fg_out_ptr.is_null() {
        return 0;
    }
    let Some(n) = w.checked_mul(h) else {
        return 0;
    };
    let Some(rgba_len) = n.checked_mul(4) else {
        return 0;
    };
    let clusters = if clusters_ptr.is_null() || cluster_count == 0 {
        &[]
    } else {
        let Some(clen) = cluster_count.checked_mul(3) else {
            return 0;
        };
        // SAFETY: JS loader allocates cluster_count * 3 f32 entries.
        unsafe { slice::from_raw_parts(clusters_ptr, clen) }
    };
    // SAFETY: JS loader allocates disjoint buffers.
    let (rgba, fg_out) = unsafe {
        (
            slice::from_raw_parts(rgba_ptr, rgba_len),
            slice::from_raw_parts_mut(fg_out_ptr, n),
        )
    };
    if filters::bg_flood_fill_rgba(rgba, w, h, clusters, tol_sq, remove_holes != 0, fg_out) {
        1
    } else {
        0
    }
}

/// # Safety
/// `lum_ptr` and `out_ptr` must be valid, disjoint buffers of length `cols * rows`.
#[no_mangle]
pub unsafe extern "C" fn unsharp_3x3(
    lum_ptr: *const f32,
    cols: usize,
    rows: usize,
    amount: f32,
    out_ptr: *mut f32,
) -> i32 {
    if lum_ptr.is_null() || out_ptr.is_null() {
        return 0;
    }
    let Some(n) = cols.checked_mul(rows) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching f32 slices.
    let (lum, out) = unsafe {
        (
            slice::from_raw_parts(lum_ptr, n),
            slice::from_raw_parts_mut(out_ptr, n),
        )
    };
    if filters::unsharp_mask_3x3(lum, cols, rows, amount, out) {
        1
    } else {
        0
    }
}

/// # Safety
/// `src_ptr` and `out_ptr` must be valid, disjoint buffers of length `cols * rows`.
#[no_mangle]
pub unsafe extern "C" fn box_blur_sep(
    src_ptr: *const f32,
    cols: usize,
    rows: usize,
    radius: usize,
    out_ptr: *mut f32,
) -> i32 {
    if src_ptr.is_null() || out_ptr.is_null() {
        return 0;
    }
    let Some(n) = cols.checked_mul(rows) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching f32 slices.
    let (src, out) = unsafe {
        (
            slice::from_raw_parts(src_ptr, n),
            slice::from_raw_parts_mut(out_ptr, n),
        )
    };
    if filters::box_blur_separable(src, cols, rows, radius, out) {
        1
    } else {
        0
    }
}

/// # Safety
/// `rgb_ptr` must hold `pixel_count * 3` `f32`s and `out_rgb_ptr` must hold `k * 3` writable `f32`s.
#[no_mangle]
pub unsafe extern "C" fn rubik_kmeans(
    rgb_ptr: *const f32,
    pixel_count: usize,
    k: usize,
    out_rgb_ptr: *mut f32,
) -> i32 {
    if rgb_ptr.is_null() || out_rgb_ptr.is_null() || k == 0 {
        return 0;
    }
    let Some(rgb_len) = pixel_count.checked_mul(3) else {
        return 0;
    };
    let Some(out_len) = k.checked_mul(3) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching f32 buffers.
    let (rgb, out_rgb) = unsafe {
        (
            slice::from_raw_parts(rgb_ptr, rgb_len),
            slice::from_raw_parts_mut(out_rgb_ptr, out_len),
        )
    };
    if palette::extract_adaptive_palette_kmeans(rgb, pixel_count, k, out_rgb) {
        1
    } else {
        0
    }
}
