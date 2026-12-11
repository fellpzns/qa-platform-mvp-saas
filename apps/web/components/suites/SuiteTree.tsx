'use client';

import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { SuiteItem } from '@/lib/types';

const CYCLE_HINT = 'Não é possível mover para dentro de uma sub-suíte';

type Node = SuiteItem & { children: Node[] };

function buildTree(suites: SuiteItem[]): Node[] {
  const nodes = new Map<string, Node>(
    suites.map((suite) => [suite.id, { ...suite, children: [] }]),
  );
  const roots: Node[] = [];
  for (const suite of suites) {
    const node = nodes.get(suite.id);
    if (!node) continue;
    if (suite.parentId && nodes.has(suite.parentId)) nodes.get(suite.parentId)?.children.push(node);
    else roots.push(node);
  }
  const sort = (list: Node[]) => {
    list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'pt'));
    list.forEach((node) => sort(node.children));
  };
  sort(roots);
  return roots;
}

function isIllegalNest(suites: SuiteItem[], suiteId: string, parentId: string | null): boolean {
  if (!parentId) return false;
  const parentById = new Map(suites.map((suite) => [suite.id, suite.parentId]));
  const seen = new Set<string>();
  let current: string | null = parentId;
  while (current) {
    if (current === suiteId) return true;
    if (seen.has(current)) return true;
    seen.add(current);
    const parent = parentById.get(current);
    current = parent === undefined ? null : parent;
  }
  return false;
}

function flatten(
  nodes: Node[],
  expanded: Set<string>,
  depth = 1,
): Array<{ node: Node; depth: number }> {
  const rows: Array<{ node: Node; depth: number }> = [];
  for (const node of nodes) {
    rows.push({ node, depth });
    if (node.children.length > 0 && expanded.has(node.id)) {
      rows.push(...flatten(node.children, expanded, depth + 1));
    }
  }
  return rows;
}

function filterTree(nodes: Node[], query: string): Node[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return nodes;
  const visit = (node: Node): Node | null => {
    const children = node.children.map(visit).filter((child): child is Node => Boolean(child));
    if (node.name.toLowerCase().includes(needle) || children.length > 0) {
      return {
        ...node,
        children: node.name.toLowerCase().includes(needle) ? node.children : children,
      };
    }
    return null;
  };
  return nodes.map(visit).filter((node): node is Node => Boolean(node));
}

type DropState = { targetId: string; mode: 'before' | 'after' | 'inside'; illegal: boolean };

export function SuiteTree({
  suites,
  selectedId,
  canEdit,
  onSelect,
  onCreate,
  onRename,
  onMove,
  onDelete,
  onReorder,
}: {
  suites: SuiteItem[];
  selectedId: string | null;
  canEdit: boolean;
  onSelect: (id: string) => void;
  onCreate: (parentId: string | null) => void;
  onRename: (suite: SuiteItem) => void;
  onMove: (suite: SuiteItem) => void;
  onDelete: (suite: SuiteItem) => void;
  onReorder: (suiteId: string, parentId: string | null, position: number) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [focusId, setFocusId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const dragRef = useRef<string | null>(null);
  const dropRef = useRef<DropState | null>(null);
  const [drop, setDrop] = useState<DropState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [width, setWidth] = useState(280);
  const searchRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    if (!focusId) return;
    rowRefs.current.get(focusId)?.focus();
  }, [focusId]);

  useEffect(() => {
    setExpanded((current) => {
      const next = new Set(current);
      for (const suite of suites) next.add(suite.id);
      return next;
    });
  }, [suites]);

  const tree = useMemo(() => filterTree(buildTree(suites), query), [suites, query]);
  const rows = useMemo(
    () => flatten(tree, query ? new Set(suites.map((suite) => suite.id)) : expanded),
    [tree, expanded, query, suites],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable),
      );
      if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (
        (event.key === 'n' || event.key === 'N') &&
        !typing &&
        !event.metaKey &&
        !event.ctrlKey &&
        canEdit &&
        !menuId
      ) {
        event.preventDefault();
        onCreate(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit, menuId, onCreate]);

  function moveFocus(delta: number) {
    if (rows.length === 0) return;
    const index = Math.max(
      0,
      rows.findIndex((row) => row.node.id === (focusId ?? selectedId)),
    );
    const next = rows[Math.max(0, Math.min(rows.length - 1, index + delta))];
    if (next) {
      setFocusId(next.node.id);
      onSelect(next.node.id);
    }
  }

  function onTreeKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const current = rows.find((row) => row.node.id === (focusId ?? selectedId)) ?? rows[0];
    if (!current) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveFocus(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (current.node.children.length > 0 && !expanded.has(current.node.id)) {
        setExpanded((value) => new Set(value).add(current.node.id));
      } else if (current.node.children[0]) {
        setFocusId(current.node.children[0].id);
        onSelect(current.node.children[0].id);
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (current.node.children.length > 0 && expanded.has(current.node.id)) {
        setExpanded((value) => {
          const next = new Set(value);
          next.delete(current.node.id);
          return next;
        });
      } else if (current.node.parentId) {
        setFocusId(current.node.parentId);
        onSelect(current.node.parentId);
      }
    }
  }

  async function finishDrop(currentDrop: DropState | null = drop) {
    const movingId = dragRef.current;
    dragRef.current = null;
    setDrop(null);
    if (!movingId || !currentDrop || currentDrop.illegal) {
      if (currentDrop?.illegal) setNotice(CYCLE_HINT);
      return;
    }
    const target = suites.find((suite) => suite.id === currentDrop.targetId);
    if (!target) return;
    const parentId = currentDrop.mode === 'inside' ? target.id : target.parentId;
    if (isIllegalNest(suites, movingId, parentId)) {
      setNotice(CYCLE_HINT);
      return;
    }
    const siblings = suites
      .filter((suite) => suite.parentId === parentId && suite.id !== movingId)
      .sort((a, b) => a.position - b.position);
    let position = siblings.length;
    if (currentDrop.mode !== 'inside') {
      const index = siblings.findIndex((suite) => suite.id === target.id);
      position = currentDrop.mode === 'before' ? Math.max(0, index) : index + 1;
    }
    setNotice(null);
    await onReorder(movingId, parentId, position);
  }

  return (
    <aside
      className="relative flex h-full min-h-0 shrink-0 flex-col border-r border-line bg-panel"
      style={{ width }}
    >
      <div className="flex items-center gap-2 border-b border-line p-3">
        <input
          ref={searchRef}
          role="searchbox"
          aria-label="Buscar suítes"
          data-testid="suite-search"
          value={query}
          placeholder="Buscar suítes"
          className="h-8 min-w-0 flex-1 rounded border border-line bg-canvas px-2 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          onChange={(event) => setQuery(event.target.value)}
        />
        {canEdit ? (
          <button
            type="button"
            data-testid="new-suite"
            className="h-8 shrink-0 rounded bg-brand px-2 text-xs text-white"
            onClick={() => onCreate(null)}
          >
            + Nova suíte
          </button>
        ) : null}
      </div>
      {notice ? (
        <p
          role="alert"
          data-testid="suite-cycle"
          className="border-b border-fail px-3 py-2 text-xs text-fail"
        >
          {notice}
        </p>
      ) : null}
      <div
        role="tree"
        aria-label="Suítes"
        data-testid="suite-tree"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto py-1 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        onKeyDown={onTreeKey}
        onClick={() => setMenuId(null)}
      >
        {rows.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted">Nenhuma suíte encontrada</p>
        ) : null}
        {rows.map(({ node, depth }) => {
          const active = node.id === (focusId ?? selectedId);
          const dropping = drop?.targetId === node.id;
          return (
            <div
              key={node.id}
              role="treeitem"
              aria-label={node.name}
              aria-level={depth}
              aria-selected={node.id === selectedId}
              aria-expanded={node.children.length > 0 ? expanded.has(node.id) : undefined}
              data-suite-id={node.id}
              tabIndex={active ? 0 : -1}
              ref={(element) => {
                if (element) rowRefs.current.set(node.id, element);
                else rowRefs.current.delete(node.id);
              }}
              className={`relative flex items-center gap-1 pr-2 text-sm ${node.id === selectedId ? 'bg-subtle' : ''} ${dropping && drop?.illegal ? 'bg-subtle text-fail' : ''} ${dropping && drop && !drop.illegal && drop.mode === 'inside' ? 'bg-subtle' : ''}`}
              style={{
                paddingLeft: 8 + (depth - 1) * 16,
                outline: active ? '2px solid var(--brand-primary)' : undefined,
                outlineOffset: '-2px',
              }}
              onClick={(event) => {
                event.stopPropagation();
                setFocusId(node.id);
                onSelect(node.id);
              }}
              onDragOver={(event) => {
                const movingId = dragRef.current;
                if (!canEdit || !movingId || movingId === node.id) return;
                event.preventDefault();
                const rect = event.currentTarget.getBoundingClientRect();
                const y = event.clientY - rect.top;
                const mode =
                  y < rect.height * 0.28 ? 'before' : y > rect.height * 0.72 ? 'after' : 'inside';
                const parentId = mode === 'inside' ? node.id : node.parentId;
                const next: DropState = {
                  targetId: node.id,
                  mode,
                  illegal: isIllegalNest(suites, movingId, parentId),
                };
                dropRef.current = next;
                setDrop(next);
                setNotice(next.illegal ? CYCLE_HINT : null);
              }}
              onDrop={(event) => {
                event.preventDefault();
                const transferred = event.dataTransfer.getData('text/plain');
                if (!dragRef.current && transferred) dragRef.current = transferred;
                void finishDrop(dropRef.current);
              }}
            >
              {dropping && drop?.mode === 'before' && !drop.illegal ? (
                <span className="absolute inset-x-2 top-0 h-0.5 bg-brand" />
              ) : null}
              <span
                draggable={canEdit}
                aria-label={`Arrastar ${node.name}`}
                data-testid={`suite-drag-${node.id}`}
                className={`px-1 text-muted ${canEdit ? 'cursor-grab' : 'invisible'}`}
                onDragStart={(event) => {
                  dragRef.current = node.id;
                  event.dataTransfer.setData('text/plain', node.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  window.setTimeout(() => {
                    dragRef.current = null;
                    setDrop(null);
                  }, 0);
                }}
              >
                ⋮⋮
              </span>
              {node.children.length > 0 ? (
                <button
                  type="button"
                  aria-label={expanded.has(node.id) ? 'Recolher' : 'Expandir'}
                  className="h-5 w-5 text-xs text-muted"
                  onClick={(event) => {
                    event.stopPropagation();
                    setExpanded((value) => {
                      const next = new Set(value);
                      if (next.has(node.id)) next.delete(node.id);
                      else next.add(node.id);
                      return next;
                    });
                  }}
                >
                  {expanded.has(node.id) ? '▾' : '▸'}
                </button>
              ) : (
                <span className="w-5" />
              )}
              <span className="min-w-0 flex-1 truncate py-1.5">{node.name}</span>
              {canEdit ? (
                <button
                  type="button"
                  aria-label={`Ações de ${node.name}`}
                  aria-haspopup="menu"
                  className="h-6 rounded px-1.5 text-muted hover:bg-canvas hover:text-ink"
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenuId((current) => (current === node.id ? null : node.id));
                  }}
                >
                  ···
                </button>
              ) : null}
              {menuId === node.id ? (
                <div
                  role="menu"
                  className="absolute right-2 top-8 z-10 w-44 border border-line bg-panel py-1 text-sm shadow-sm"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-1.5 text-left hover:bg-subtle"
                    onClick={() => {
                      setMenuId(null);
                      onCreate(node.id);
                    }}
                  >
                    Nova sub-suíte
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-1.5 text-left hover:bg-subtle"
                    onClick={() => {
                      setMenuId(null);
                      onRename(node);
                    }}
                  >
                    Renomear
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-1.5 text-left hover:bg-subtle"
                    onClick={() => {
                      setMenuId(null);
                      onMove(node);
                    }}
                  >
                    Mover
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-1.5 text-left text-fail hover:bg-subtle"
                    onClick={() => {
                      setMenuId(null);
                      onDelete(node);
                    }}
                  >
                    Excluir
                  </button>
                </div>
              ) : null}
              {dropping && drop?.mode === 'after' && !drop.illegal ? (
                <span className="absolute inset-x-2 bottom-0 h-0.5 bg-brand" />
              ) : null}
            </div>
          );
        })}
      </div>
      <p className="border-t border-line px-3 py-2 text-[11px] text-muted">
        / buscar · N nova suíte · setas navegam
      </p>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-valuemin={240}
        aria-valuemax={360}
        aria-valuenow={width}
        className="absolute bottom-0 top-0 w-1 cursor-col-resize"
        style={{ left: width - 2 }}
        onPointerDown={(event) => {
          const startX = event.clientX;
          const startW = width;
          const move = (pointer: PointerEvent) => {
            setWidth(Math.max(240, Math.min(360, startW + pointer.clientX - startX)));
          };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
        }}
      />
    </aside>
  );
}
