import { applySuitePlacement, isSuiteMoveCyclic, SuiteCycleError } from './suite-tree';

const tree = [
  { id: 'root', parentId: null, position: 0 },
  { id: 'child', parentId: 'root', position: 0 },
  { id: 'grand', parentId: 'child', position: 0 },
];

describe('suite placement', () => {
  it('reorders a suite among its siblings', () => {
    const suites = [
      { id: 'a', parentId: null, position: 0 },
      { id: 'b', parentId: null, position: 1 },
      { id: 'c', parentId: null, position: 2 },
    ];
    const snapshot = suites.map((suite) => ({ ...suite }));
    expect(applySuitePlacement(suites, 'c', null, 0)).toEqual([
      { id: 'a', parentId: null, position: 1 },
      { id: 'b', parentId: null, position: 2 },
      { id: 'c', parentId: null, position: 0 },
    ]);
    expect(suites).toEqual(snapshot);
  });

  it('nests a suite at the end of the new parent', () => {
    const suites = [
      { id: 'a', parentId: null, position: 0 },
      { id: 'b', parentId: null, position: 1 },
    ];
    expect(applySuitePlacement(suites, 'b', 'a')).toEqual([
      { id: 'a', parentId: null, position: 0 },
      { id: 'b', parentId: 'a', position: 0 },
    ]);
  });

  it('rejects a move into itself, a direct child, or a deeper descendant', () => {
    expect(isSuiteMoveCyclic(tree, 'root', 'root')).toBe(true);
    expect(isSuiteMoveCyclic(tree, 'root', 'child')).toBe(true);
    expect(isSuiteMoveCyclic(tree, 'root', 'grand')).toBe(true);
    expect(isSuiteMoveCyclic(tree, 'child', 'grand')).toBe(true);
    expect(isSuiteMoveCyclic(tree, 'grand', 'root')).toBe(false);
    expect(isSuiteMoveCyclic(tree, 'child', null)).toBe(false);

    expect(() => applySuitePlacement(tree, 'root', 'root')).toThrow(SuiteCycleError);
    expect(() => applySuitePlacement(tree, 'root', 'child')).toThrow(
      'Não é possível mover uma suíte para dentro de uma sub-suíte',
    );
    expect(() => applySuitePlacement(tree, 'root', 'grand')).toThrow(SuiteCycleError);
    expect(() => applySuitePlacement(tree, 'child', 'grand')).toThrow(SuiteCycleError);
  });
});
