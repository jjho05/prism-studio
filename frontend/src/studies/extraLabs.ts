import type { StudyId } from '../config/brand';
import type { LabDefinition } from '../shared/lab/types';
import { STRING_ART_LAB } from './stringart/stringArtLab';

export const EXTRA_LAB_DEFS: Partial<Record<StudyId, LabDefinition>> = {
  stringart: STRING_ART_LAB,
};
