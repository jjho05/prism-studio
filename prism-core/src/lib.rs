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
use std::mem::size_of;
use std::slice;

/// Checks that `addr..addr + byte_len` does not overflow `usize` and, on `wasm32`,
/// lies within linear memory 0 (`core::arch::wasm32::memory_size(0) * 65536`).
#[inline]
fn fits_in_memory(addr: usize, byte_len: usize) -> bool {
    let Some(end) = addr.checked_add(byte_len) else {
        return false;
    };
    #[cfg(target_arch = "wasm32")]
    {
        let mem_bytes = core::arch::wasm32::memory_size(0).saturating_mul(65_536);
        if end > mem_bytes {
            return false;
        }
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = end;
    }
    true
}

/// Validates non-null, alignment, `isize::MAX` byte-size, and (on wasm32) linear-memory
/// upper-bound invariants before slicing.
///
/// # Safety
/// Memory-bounds contract: this check rules out null/misaligned pointers, byte-length
/// overflow, slices larger than `isize::MAX`, and out-of-bounds linear-memory ranges on
/// `wasm32`. It cannot prove allocation provenance, initialization, or aliasing: the
/// caller must guarantee that `ptr..ptr + len * size_of::<T>()` lies inside a live,
/// initialized allocation returned by `wasm_alloc` with no conflicting mutable alias
/// for lifetime `'a`.
unsafe fn safe_slice_ref<'a, T>(ptr: *const T, len: usize) -> Option<&'a [T]> {
    if ptr.is_null() || !ptr.is_aligned() {
        return None;
    }
    let byte_len = len.checked_mul(size_of::<T>())?;
    if byte_len > isize::MAX as usize || !fits_in_memory(ptr as usize, byte_len) {
        return None;
    }
    // SAFETY: pointer is non-null, aligned, fits in isize and wasm32 linear memory, and caller guarantees validity.
    Some(unsafe { slice::from_raw_parts(ptr, len) })
}

/// Validates non-null, alignment, `isize::MAX` byte-size, and (on wasm32) linear-memory
/// upper-bound invariants before mutable slicing.
///
/// # Safety
/// Memory-bounds contract: this check rules out null/misaligned pointers, byte-length
/// overflow, slices larger than `isize::MAX`, and out-of-bounds linear-memory ranges on
/// `wasm32`. It cannot prove allocation provenance, initialization, or aliasing: the
/// caller must guarantee that `ptr..ptr + len * size_of::<T>()` lies inside a live,
/// initialized, uniquely borrowed allocation returned by `wasm_alloc` for lifetime `'a`.
unsafe fn safe_slice_mut<'a, T>(ptr: *mut T, len: usize) -> Option<&'a mut [T]> {
    if ptr.is_null() || !ptr.is_aligned() {
        return None;
    }
    let byte_len = len.checked_mul(size_of::<T>())?;
    if byte_len > isize::MAX as usize || !fits_in_memory(ptr as usize, byte_len) {
        return None;
    }
    // SAFETY: pointer is non-null, aligned, fits in isize and wasm32 linear memory, and caller guarantees unique validity.
    Some(unsafe { slice::from_raw_parts_mut(ptr, len) })
}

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
    let Some(nails_len) = nails_count.checked_mul(2) else {
        return 0;
    };
    let Some(out_len) = out_pairs_cap.checked_mul(2) else {
        return 0;
    };
    // SAFETY: JS loader allocates disjoint buffers in linear memory via wasm_alloc.
    let (Some(residual), Some(nails_xy), Some(out_pairs)) = (unsafe {
        (
            safe_slice_mut(residual_ptr, residual_len),
            safe_slice_ref(nails_xy_ptr, nails_len),
            safe_slice_mut(out_pairs_ptr, out_len),
        )
    }) else {
        return 0;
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
    let (Some(target_rgb), Some(bg_rgb), Some(nails_xy), Some(palette_rgb), Some(out_triples)) = (unsafe {
        (
            safe_slice_ref(target_rgb_ptr, target_rgb_len),
            safe_slice_ref(bg_rgb_ptr, 3),
            safe_slice_ref(nails_xy_ptr, nails_len),
            safe_slice_ref(palette_rgb_ptr, pal_len),
            safe_slice_mut(out_triples_ptr, out_len),
        )
    }) else {
        return 0;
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
    let (Some(rgb), Some(pal), Some(out)) = (unsafe {
        (
            safe_slice_ref(rgb_ptr, rgb_len),
            safe_slice_ref(pal_ptr, pal_f_len),
            safe_slice_mut(out_ptr, n),
        )
    }) else {
        return 0;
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
    let Some(n) = width.checked_mul(height) else {
        return 0;
    };
    // SAFETY: buffers allocated via wasm_alloc with matching lengths.
    let (Some(vals), Some(levels), Some(out)) = (unsafe {
        (
            safe_slice_ref(vals_ptr, n),
            safe_slice_ref(levels_ptr, levels_len),
            safe_slice_mut(out_ptr, n),
        )
    }) else {
        return 0;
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
    if n < 2 {
        return 0;
    }
    // SAFETY: JS loader passes disjoint f64 slices of length n.
    let (Some(re), Some(im)) = (unsafe { (safe_slice_mut(re_ptr, n), safe_slice_mut(im_ptr, n)) })
    else {
        return 0;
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
    if mono_len == 0 {
        return 110.0;
    }
    // SAFETY: JS loader allocates f32 slice of length mono_len.
    let Some(mono) = (unsafe { safe_slice_ref(mono_ptr, mono_len) }) else {
        return 110.0;
    };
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
    if frame_len == 0 {
        return 0;
    }
    // SAFETY: JS loader allocates frame_len f32 input and 3-f32 output buffer.
    let (Some(frame), Some(out)) = (unsafe {
        (
            safe_slice_ref(frame_ptr, frame_len),
            safe_slice_mut(out_ptr, 3),
        )
    }) else {
        return 0;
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
    if pixel_count == 0 {
        return 0;
    }
    let Some(rgba_len) = pixel_count.checked_mul(4) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching buffers.
    let (Some(target), Some(sim), Some(out_err)) = (unsafe {
        (
            safe_slice_ref(target_ptr, rgba_len),
            safe_slice_ref(sim_ptr, rgba_len),
            safe_slice_mut(out_err_ptr, pixel_count),
        )
    }) else {
        return 0;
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
    let Some(n) = w.checked_mul(h) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching buffers.
    let (Some(raw_lum), Some(out_mag), Some(out_tan)) = (unsafe {
        (
            safe_slice_ref(raw_lum_ptr, n),
            safe_slice_mut(out_mag_ptr, n),
            safe_slice_mut(out_tan_ptr, n),
        )
    }) else {
        return 0;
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
    if count == 0 {
        return 0;
    }
    // SAFETY: JS loader allocates matching buffers of length count.
    let (Some(nx), Some(ny), Some(x1), Some(y1), Some(out_order)) = (unsafe {
        (
            safe_slice_ref(nx_ptr, count),
            safe_slice_ref(ny_ptr, count),
            safe_slice_ref(x1_ptr, count),
            safe_slice_ref(y1_ptr, count),
            safe_slice_mut(out_order_ptr, count),
        )
    }) else {
        return 0;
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
    let Some(n) = w.checked_mul(h) else {
        return 0;
    };
    let Some(rgba_len) = n.checked_mul(4) else {
        return 0;
    };
    // SAFETY: JS loader allocates disjoint buffers of matching sizes.
    let (Some(src), Some(mask), Some(out)) = (unsafe {
        (
            safe_slice_ref(src_rgba_ptr, rgba_len),
            safe_slice_ref(fg_mask_ptr, n),
            safe_slice_mut(out_rgba_ptr, rgba_len),
        )
    }) else {
        return 0;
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
        let Some(slice) = (unsafe { safe_slice_ref(clusters_ptr, clen) }) else {
            return 0;
        };
        slice
    };
    // SAFETY: JS loader allocates disjoint buffers.
    let (Some(rgba), Some(fg_out)) = (unsafe {
        (
            safe_slice_ref(rgba_ptr, rgba_len),
            safe_slice_mut(fg_out_ptr, n),
        )
    }) else {
        return 0;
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
    let Some(n) = cols.checked_mul(rows) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching f32 slices.
    let (Some(lum), Some(out)) =
        (unsafe { (safe_slice_ref(lum_ptr, n), safe_slice_mut(out_ptr, n)) })
    else {
        return 0;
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
    let Some(n) = cols.checked_mul(rows) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching f32 slices.
    let (Some(src), Some(out)) =
        (unsafe { (safe_slice_ref(src_ptr, n), safe_slice_mut(out_ptr, n)) })
    else {
        return 0;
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
    if k == 0 {
        return 0;
    }
    let Some(rgb_len) = pixel_count.checked_mul(3) else {
        return 0;
    };
    let Some(out_len) = k.checked_mul(3) else {
        return 0;
    };
    // SAFETY: JS loader allocates matching f32 buffers.
    let (Some(rgb), Some(out_rgb)) = (unsafe {
        (
            safe_slice_ref(rgb_ptr, rgb_len),
            safe_slice_mut(out_rgb_ptr, out_len),
        )
    }) else {
        return 0;
    };
    if palette::extract_adaptive_palette_kmeans(rgb, pixel_count, k, out_rgb) {
        1
    } else {
        0
    }
}
