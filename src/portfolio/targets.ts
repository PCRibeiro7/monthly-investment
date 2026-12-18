import { categories, GROUP } from './holdings';

// Store percentages by stable category ID, independently of display order.
export type TargetAllocation = Record<(typeof categories)[number]['id'], number>;

export const defaultTargets: TargetAllocation = {
    [GROUP.BRAZIL]: 20,
    [GROUP.CRYPTO]: 5,
    [GROUP.SMALL_CAP_EX_US]: 15,
    [GROUP.SMALL_CAP_US]: 15,
    [GROUP.GLOBAL]: 45
};

export function isTargetPercentage(value: unknown): value is number {
    return typeof value === 'number' && value >= 0 && value <= 100 && Number(value.toFixed(2)) === value;
}

export function targetTotal(targets: TargetAllocation) {
    // Sum hundredths of a percentage point so decimal targets can total exactly 100%.
    let hundredths = 0;
    for (const { id } of categories) {
        if (!isTargetPercentage(targets[id])) return null;
        hundredths += Math.round(targets[id] * 100);
    }
    return hundredths / 100;
}

export function isTargetAllocation(value: unknown): value is TargetAllocation {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return targetTotal(value as TargetAllocation) === 100;
}
