import type { WebGLRenderer } from 'three'

type FirstCorner = {FIRST_VERTEX_CONVENTION_WEBGL:number, provokingVertexWEBGL(mode:number):void}

/**
 * A value that is flat over a triangle comes from its last corner in WebGL, from its first in Metal and Direct3D.
 * Unless it is told that the first will do, Chromium rewrites the index list of everything drawn with such a value,
 * draw by draw, and keeps the copies: 3.7 GB of graphics memory in a race with twelve cars on a Mac (7.3 GB in all,
 * 3.6 without). Every flat value in this game is the same at all three corners (one make, one layer, one thing), so
 * the first will do. A shader that needs the last corner would have to say so here.
 */
export function flatFromFirstCorner(renderer:WebGLRenderer) {
  const first = renderer.getContext().getExtension('WEBGL_provoking_vertex') as FirstCorner | null
  first?.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL)
  return !!first
}
