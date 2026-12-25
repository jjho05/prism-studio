import * as THREE from 'three';

function disposeMaterial(mat: THREE.Material, sharedTextures?: Set<THREE.Texture>): void {
  const matRecord = mat as unknown as Record<string, unknown>;
  for (const val of Object.values(matRecord)) {
    if (val instanceof THREE.Texture && !sharedTextures?.has(val)) {
      val.dispose();
    }
  }
  const uniforms = (mat as unknown as { uniforms?: Record<string, { value?: unknown }> }).uniforms;
  if (uniforms && typeof uniforms === 'object') {
    for (const u of Object.values(uniforms)) {
      const uv = u?.value;
      if (uv instanceof THREE.Texture && !sharedTextures?.has(uv)) {
        uv.dispose();
      } else if (Array.isArray(uv)) {
        for (const item of uv) {
          if (item instanceof THREE.Texture && !sharedTextures?.has(item)) {
            item.dispose();
          }
        }
      }
    }
  }
  mat.dispose();
}

/** Disposes every geometry and material inside a Three.js object subtree (skipping shared textures). */
export function disposeObject3DTree(
  root: THREE.Object3D,
  sharedTextures?: Set<THREE.Texture>,
): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const meshLike = obj as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (meshLike.geometry && !disposedGeos.has(meshLike.geometry)) {
      disposedGeos.add(meshLike.geometry);
      meshLike.geometry.dispose();
    }
    const mat = meshLike.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          disposeMaterial(m, sharedTextures);
        }
      }
    } else if (mat && !disposedMats.has(mat)) {
      disposedMats.add(mat);
      disposeMaterial(mat, sharedTextures);
    }
  });
}

/** Fully disposes a Three.js scene tree, lights/shadows, shared textures, and forces WebGL context release. */
export function disposeSceneAndRenderer(params: {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  sharedTextures?: THREE.Texture[];
}): void {
  const sharedSet = new Set(params.sharedTextures ?? []);
  try {
    disposeObject3DTree(params.scene, sharedSet);
    if (params.scene.environment instanceof THREE.Texture && !sharedSet.has(params.scene.environment)) {
      params.scene.environment.dispose();
      params.scene.environment = null;
    }
    if (params.scene.background instanceof THREE.Texture && !sharedSet.has(params.scene.background)) {
      params.scene.background.dispose();
      params.scene.background = null;
    }
    for (const tex of sharedSet) {
      tex.dispose();
    }
    params.scene.traverse((obj) => {
      const light = obj as unknown as { shadow?: { map?: THREE.WebGLRenderTarget | null } };
      if (light.shadow?.map) {
        light.shadow.map.dispose();
        light.shadow.map = null;
      }
    });
    params.renderer.renderLists?.dispose();
    params.renderer.dispose();
    params.renderer.forceContextLoss();
  } catch {
    // ignore teardown errors on window close
  }
}
