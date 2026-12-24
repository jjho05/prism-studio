//! Iterative in-place Cooley-Tukey radix-2 complex FFT (f64) for Fourier Studio.

use core::f64::consts::PI;

pub fn fft_radix2_inplace(re: &mut [f64], im: &mut [f64], inverse: bool) -> bool {
    let n = re.len();
    if n < 2 || im.len() != n || !n.is_power_of_two() {
        return false;
    }

    // Bit-reversal permutation.
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while (j & bit) != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }

    let sign = if inverse { 1.0_f64 } else { -1.0_f64 };
    let mut len = 2usize;
    while len <= n {
        let ang = (sign * 2.0 * PI) / (len as f64);
        let wlen_re = ang.cos();
        let wlen_im = ang.sin();
        let half = len >> 1;

        let mut i = 0usize;
        while i < n {
            let mut w_re = 1.0_f64;
            let mut w_im = 0.0_f64;
            for k in 0..half {
                let even_idx = i + k;
                let odd_idx = even_idx + half;
                let u_re = re[even_idx];
                let u_im = im[even_idx];
                let o_re = re[odd_idx];
                let o_im = im[odd_idx];
                let v_re = o_re * w_re - o_im * w_im;
                let v_im = o_re * w_im + o_im * w_re;
                re[even_idx] = u_re + v_re;
                im[even_idx] = u_im + v_im;
                re[odd_idx] = u_re - v_re;
                im[odd_idx] = u_im - v_im;
                let next_w_re = w_re * wlen_re - w_im * wlen_im;
                w_im = w_re * wlen_im + w_im * wlen_re;
                w_re = next_w_re;
            }
            i += len;
        }
        len <<= 1;
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn forward_then_inverse_recovers_signal() {
        let mut re = [1.0, 2.5, -0.5, 4.0, 0.25, -3.0, 1.75, 0.0];
        let mut im = [0.5, -1.0, 2.0, 0.0, -0.5, 1.25, 0.75, -2.0];
        let orig_re = re;
        let orig_im = im;
        assert!(fft_radix2_inplace(&mut re, &mut im, false));
        assert!(fft_radix2_inplace(&mut re, &mut im, true));
        let n = re.len() as f64;
        for i in 0..re.len() {
            assert!((re[i] / n - orig_re[i]).abs() < 1e-11);
            assert!((im[i] / n - orig_im[i]).abs() < 1e-11);
        }
    }
}
