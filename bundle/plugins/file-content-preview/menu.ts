import { cloneElement, isValidElement } from 'react'
import type { ReactElement, ReactNode } from 'react'

const MaxDepth = 6

/**
 * Adds an element after the groups of a menu.
 *
 * The groups are the first list of children, below wrappers with one child.
 * Returns the same menu if it has no such list.
 */
export function addToMenu(menu: ReactNode, added: ReactElement): ReactNode {
    return addBelow(menu, added, MaxDepth) ?? menu
}

function addBelow(
    node: ReactNode,
    added: ReactElement,
    depth: number,
): ReactElement | undefined {
    if (!depth || !isValidElement<{ children?: ReactNode }>(node)) return

    const { children } = node.props
    if (Array.isArray(children))
        return cloneElement(node, undefined, ...children, added)

    const child = addBelow(children, added, depth - 1)
    return child && cloneElement(node, undefined, child)
}
