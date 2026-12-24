import { TRUTH_SUITE } from './tasks';
import type { TruthCategory, TruthCategoryMetadata } from './types';

// Metadata is a derived view of the discovered suite, not a second registry.
export const TRUTH_CATEGORY_METADATA: readonly TruthCategoryMetadata[] = TRUTH_SUITE.categories;
export const TRUTH_CATEGORIES = TRUTH_CATEGORY_METADATA;

export function truthCategoryMetadata(category: TruthCategory): TruthCategoryMetadata {
    // Metadata lookup is exact so a real Coding plugin cannot be hidden by a
    // legacy coding → JavaScript alias.
    const metadata = TRUTH_CATEGORY_METADATA.find((entry) => entry.id === category || entry.category === category);
    if (!metadata) throw new Error(`Unknown Truth category: ${category}`);
    return metadata;
}

// Difficulty is plugin-authored display metadata. Fixed legacy band helpers were
// removed because discovery and validation never depend on those band counts.
