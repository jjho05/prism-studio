import type { StudyId } from '../config/brand';
import type { LabDefinition } from '../shared/lab/types';
import { ASCII_LAB } from './ascii/asciiLab';
import { BRICK_MOSAIC_LAB } from './brickmosaic/brickMosaicLab';
import { DICE_MOSAIC_LAB } from './dicemosaic/diceMosaicLab';
import { DOMINO_MOSAIC_LAB } from './dominomosaic/dominoMosaicLab';
import { FLUID_LAB } from './fluid/fluidLab';
import { JELLY_CUT_LAB } from './jellycut/jellyCutLab';
import { LASER_ETCH_LAB } from './laseretch/laserEtchLab';
import { MARBLE_DROP_LAB } from './marbledrop/marbleDropLab';
import { PENCIL_SKETCH_LAB } from './pencilsketch/pencilSketchLab';
import { PIN_ART_LAB } from './pinart/pinArtLab';
import { RUBIK_MOSAIC_LAB } from './rubikmosaic/rubikMosaicLab';
import { SCRATCH_BOARD_LAB } from './scratchboard/scratchBoardLab';
import { STRING_ART_LAB } from './stringart/stringArtLab';
import { VORONOI_GLASS_LAB } from './voronoiglass/voronoiGlassLab';

export const EXTRA_LAB_DEFS: Partial<Record<StudyId, LabDefinition>> = {
  stringart: STRING_ART_LAB,
  dicemosaic: DICE_MOSAIC_LAB,
  rubikmosaic: RUBIK_MOSAIC_LAB,
  dominomosaic: DOMINO_MOSAIC_LAB,
  ascii: ASCII_LAB,
  fluid: FLUID_LAB,
  pencilsketch: PENCIL_SKETCH_LAB,
  jellycut: JELLY_CUT_LAB,
  laseretch: LASER_ETCH_LAB,
  marbledrop: MARBLE_DROP_LAB,
  brickmosaic: BRICK_MOSAIC_LAB,
  pinart: PIN_ART_LAB,
  voronoiglass: VORONOI_GLASS_LAB,
  scratchboard: SCRATCH_BOARD_LAB,
};
