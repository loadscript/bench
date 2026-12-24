// dashboard/truth/catalog.test.ts — exact plugin subset normalization.
import { describe, expect, it } from 'vitest';
import type { TruthSuiteMetadata } from '../../truth/types';
import { buildTruthCatalog, type TruthTaskInput } from './catalog';

const task = (id: string, category: string): TruthTaskInput => ({
    id,
    title: `Title ${id}`,
    prompt: `Prompt ${id}`,
    category,
    sectionLabel: `${category} · Section`,
    difficulty: 'Medium',
});

describe('buildTruthCatalog', () => {
    it('retains loaded task order while ordering only represented metadata categories', () => {
        const tasks = [
            task('science-1', 'science'),
            task('math-1', 'math'),
            task('future-1', 'future-category'),
            task('math-2', 'math'),
        ];
        const suite = {
            categories: [
                { id: 'unused', title: 'Unused', section: 'Unused', order: 0 },
                { id: 'math', title: 'Math', section: 'Math section', order: 2 },
                { id: 'science', title: 'Science', section: 'Science section', order: 1 },
            ],
        } as unknown as TruthSuiteMetadata;

        const catalog = buildTruthCatalog(tasks, suite);
        expect(catalog.tasks.map((entry) => entry.id)).toEqual(['science-1', 'math-1', 'future-1', 'math-2']);
        expect(catalog.categories.map((entry) => [entry.id, entry.title, entry.tasks.length])).toEqual([
            ['science', 'Science', 1],
            ['math', 'Math', 2],
            ['future-category', 'Future Category', 1],
        ]);
        expect(catalog.taskIndex.get('math-2')).toBe(3);
        expect(catalog.categoryByTaskId.get('future-1')).toBe('future-category');
        expect(catalog.categories.some((entry) => entry.id === 'unused')).toBe(false);
    });

    it('does not invent a Math category for an uncategorized injected task', () => {
        const catalog = buildTruthCatalog([
            {
                id: 'unknown-1',
                title: 'Unknown',
                prompt: 'Prompt',
                category: '',
                sectionLabel: '',
                difficulty: 'Easy',
            },
        ]);
        expect(catalog.categories.map((entry) => [entry.id, entry.title])).toEqual([
            ['uncategorized', 'Uncategorized'],
        ]);
        expect(catalog.categories.some((entry) => entry.id === 'math')).toBe(false);
    });
});
