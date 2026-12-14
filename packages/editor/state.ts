import {
  validateDocument,
  type ValidationOptions,
  type WidgetDocument,
  type WidgetNode,
} from '../core';

/** Immutable document history used by the editor. */
export interface EditorState {
  document: WidgetDocument;
  history: WidgetDocument[];
  historyIndex: number;
}

/** Create the initial editor history for a document. */
export function editorState(document: WidgetDocument): EditorState {
  return { document, history: [document], historyIndex: 0 };
}

/**
 * Apply a document replacement or `undo` / `redo`. Replacements are validated
 * and history is capped at 100 documents.
 */
export function edit(
  state: EditorState,
  change: WidgetDocument | 'undo' | 'redo',
  options?: ValidationOptions,
): EditorState {
  if (typeof change === 'string') {
    const index = state.historyIndex + (change === 'undo' ? -1 : 1);
    if (!state.history[index]) return state;
    return { ...state, historyIndex: index, document: state.history[index] };
  }
  validateDocument(change, options);
  const history = [...state.history.slice(0, state.historyIndex + 1), change].slice(-100);
  return { ...state, document: change, history, historyIndex: history.length - 1 };
}

/** Flatten a protocol node tree into depth-tagged nodes. */
export function flattenNode(node: WidgetNode, depth = 0): { node: WidgetNode; depth: number }[] {
  return [
    { node, depth },
    ...('children' in node ? node.children.flatMap((child) => flattenNode(child, depth + 1)) : []),
  ];
}

/** Replace, remove or reorder a node by id without mutating the document. */
export function changeNode(
  document: WidgetDocument,
  id: string,
  operation: WidgetNode | 'remove' | 'up' | 'down',
): WidgetDocument {
  function visit(node: WidgetNode): WidgetNode {
    if (node.id === id && typeof operation === 'object') return operation;
    if (!('children' in node)) return node;
    const children = node.children.map(visit);
    const index = children.findIndex((child) => child.id === id);
    if (index >= 0 && typeof operation === 'string') {
      const other = index + (operation === 'up' ? -1 : 1);
      if (operation === 'remove') children.splice(index, 1);
      else if (children[other]) [children[index], children[other]] = [children[other], children[index]];
    }
    return { ...node, children };
  }
  return {
    ...document,
    root: visit(document.root),
    ...(document.variants
      ? {
          variants: document.variants.map((variant) => ({ ...variant, root: visit(variant.root) })),
        }
      : {}),
  };
}
