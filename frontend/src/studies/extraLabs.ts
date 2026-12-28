import type { StudyId } from '../config/brand';
import type { LabDefinition } from '../shared/lab/types';
import { ASCII_LAB } from './ascii/asciiLab';
import { DICE_MOSAIC_LAB } from './dicemosaic/diceMosaicLab';
import { DOMINO_MOSAIC_LAB } from './dominomosaic/dominoMosaicLab';
import { FLUID_LAB } from './fluid/fluidLab';
import { JELLY_CUT_LAB } from './jellycut/jellyCutLab';
import { PENCIL_SKETCH_LAB } from './pencilsketch/pencilSketchLab';
import { RUBIK_MOSAIC_LAB } from './rubikmosaic/rubikMosaicLab';
import { STRING_ART_LAB } from './stringart/stringArtLab';

export const EXTRA_LAB_DEFS: Partial<Record<StudyId, LabDefinition>> = {
  stringart: STRING_ART_LAB,
  dicemosaic: DICE_MOSAIC_LAB,
  rubikmosaic: RUBIK_MOSAIC_LAB,
  dominomosaic: DOMINO_MOSAIC_LAB,
  ascii: ASCII_LAB,
  fluid: FLUID_LAB,
  pencilsketch: PENCIL_SKETCH_LAB,
  jellycut: JELLY_CUT_LAB,
};
