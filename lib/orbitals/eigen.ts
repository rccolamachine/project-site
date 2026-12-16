// Dense symmetric eigen-solver (cyclic Jacobi). Matrices are row-major Float64Array.
// Sized for the toy model: n up to roughly 100.

export interface Eigen {
  values: Float64Array; // ascending
  vectors: Float64Array; // column i (vectors[k * n + i]) is the eigenvector for values[i]
}

export function symEigen(input: Float64Array, n: number): Eigen {
  const A = Float64Array.from(input);
  const V = new Float64Array(n * n);
  for (let i = 0; i < n; i++) V[i * n + i] = 1;

  let scale = 0;
  for (let i = 0; i < n * n; i++) scale += A[i] * A[i];
  const threshold = scale * 1e-26 + 1e-300;

  for (let sweep = 0; sweep < 80; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) off += A[p * n + q] * A[p * n + q];
    }
    if (off < threshold) break;

    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = A[p * n + q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (A[q * n + q] - A[p * n + p]) / (2 * apq);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k * n + p];
          const akq = A[k * n + q];
          A[k * n + p] = c * akp - s * akq;
          A[k * n + q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p * n + k];
          const aqk = A[q * n + k];
          A[p * n + k] = c * apk - s * aqk;
          A[q * n + k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k * n + p];
          const vkq = V[k * n + q];
          V[k * n + p] = c * vkp - s * vkq;
          V[k * n + q] = s * vkp + c * vkq;
        }
      }
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => A[i * n + i] - A[j * n + j]);
  const values = new Float64Array(n);
  const vectors = new Float64Array(n * n);
  for (let col = 0; col < n; col++) {
    const src = order[col];
    values[col] = A[src * n + src];
    for (let k = 0; k < n; k++) vectors[k * n + col] = V[k * n + src];
  }
  return { values, vectors };
}

// S^(-1/2) for a symmetric positive-definite matrix (Löwdin orthogonalizer).
export function inverseSqrt(S: Float64Array, n: number): Float64Array {
  const { values, vectors } = symEigen(S, n);
  const X = new Float64Array(n * n);
  for (let k = 0; k < n; k++) {
    const w = 1 / Math.sqrt(Math.max(values[k], 1e-10));
    for (let i = 0; i < n; i++) {
      const vik = vectors[i * n + k] * w;
      if (vik === 0) continue;
      for (let j = 0; j < n; j++) X[i * n + j] += vik * vectors[j * n + k];
    }
  }
  return X;
}

export function matMul(A: Float64Array, B: Float64Array, n: number): Float64Array {
  const C = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      const aik = A[i * n + k];
      if (aik === 0) continue;
      for (let j = 0; j < n; j++) C[i * n + j] += aik * B[k * n + j];
    }
  }
  return C;
}
