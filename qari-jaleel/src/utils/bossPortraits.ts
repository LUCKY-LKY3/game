import { FighterProfile } from '../types/game';
import { ARCADE_BOSS_IDS, getArcadeBossProfile } from '../data/arcadeBosses';

/** Boss profiles in ladder order. Portraits are renders of the 3D bosses (scripts/portraits.cjs). */
export function getArcadeBosses(): FighterProfile[] {
  return ARCADE_BOSS_IDS.map((id) => ({ ...getArcadeBossProfile(id)!, portraitUrl: `src/assets/images/portrait_${id}.jpg` }));
}
