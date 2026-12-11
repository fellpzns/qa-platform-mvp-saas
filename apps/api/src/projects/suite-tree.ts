export const SUITE_CYCLE_MESSAGE = 'Não é possível mover uma suíte para dentro de uma sub-suíte';

export interface SuitePlacement {
  id: string;
  parentId: string | null;
  position: number;
}

export class SuiteCycleError extends Error {
  constructor() {
    super(SUITE_CYCLE_MESSAGE);
    this.name = 'SuiteCycleError';
  }
}

export function isSuiteMoveCyclic(
  suites: readonly Pick<SuitePlacement, 'id' | 'parentId'>[],
  suiteId: string,
  nextParentId: string | null,
): boolean {
  if (nextParentId === null) return false;
  const parentById = new Map(suites.map((suite) => [suite.id, suite.parentId]));
  const seen = new Set<string>();
  let current: string | null = nextParentId;
  while (current !== null) {
    if (current === suiteId) return true;
    if (seen.has(current)) return true;
    seen.add(current);
    const parent = parentById.get(current);
    current = parent === undefined ? null : parent;
  }
  return false;
}

function siblingsOf(
  suites: readonly SuitePlacement[],
  parentId: string | null,
  exceptId: string,
): SuitePlacement[] {
  return suites
    .filter((suite) => suite.id !== exceptId && suite.parentId === parentId)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
    .map((suite) => ({ ...suite }));
}

/**
 * Places `suiteId` under `nextParentId` at `nextPosition` (index among the
 * destination siblings, after the suite has been removed from its old parent).
 * Sibling positions are compacted. The input array is not mutated.
 */
export function applySuitePlacement(
  suites: readonly SuitePlacement[],
  suiteId: string,
  nextParentId: string | null,
  nextPosition?: number,
): SuitePlacement[] {
  if (isSuiteMoveCyclic(suites, suiteId, nextParentId)) {
    throw new SuiteCycleError();
  }
  const moving = suites.find((suite) => suite.id === suiteId);
  if (!moving) {
    throw new Error('Suíte não encontrada');
  }

  const rewritten = new Map<string, SuitePlacement>();
  const parents = new Set<string | null>([moving.parentId, nextParentId]);
  for (const parentId of parents) {
    const group = siblingsOf(suites, parentId, suiteId);
    if (parentId === nextParentId) {
      const index =
        nextPosition === undefined
          ? group.length
          : Math.max(0, Math.min(Math.trunc(nextPosition), group.length));
      group.splice(index, 0, { id: moving.id, parentId, position: index });
    }
    group.forEach((suite, index) => {
      rewritten.set(suite.id, { ...suite, parentId, position: index });
    });
  }

  return suites.map((suite) => rewritten.get(suite.id) ?? { ...suite });
}
