import { cloneElement, isValidElement } from 'react'
import type { ReactElement, ReactNode } from 'react'

type Element = ReactElement<Record<string, any>>

/** Discord's bar is at most this deep. */
const MaxDepth = 8

/** Finds an element by its props, without looking into other components. */
export function findElement(
    node: ReactNode,
    test: (props: Record<string, any>) => boolean,
    depth = 0,
): Element | undefined {
    if (depth > MaxDepth) return
    if (Array.isArray(node)) {
        for (const child of node) {
            const found = findElement(child, test, depth)
            if (found) return found
        }
        return
    }
    if (!isValidElement<Record<string, any>>(node)) return
    return test(node.props)
        ? node
        : findElement(node.props.children, test, depth + 1)
}

/**
 * Changes one element and keeps everything around it as it is.
 *
 * @param change Returns the new element, or nothing if this isn't the one.
 * @returns Nothing if no element was changed.
 */
export function changeElement(
    node: ReactNode,
    change: (element: Element) => ReactNode | undefined,
    depth = 0,
): ReactNode | undefined {
    if (depth > MaxDepth) return
    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
            const changed = changeElement(node[i], change, depth)
            if (changed === undefined) continue

            const copy = [...node]
            copy[i] = changed
            return copy
        }
        return
    }
    if (!isValidElement<Record<string, any>>(node)) return

    const result = change(node)
    if (result !== undefined) return result

    const children = changeElement(node.props.children, change, depth + 1)
    if (children === undefined) return
    return withChildren(node, children)
}

/** Like `cloneElement`, with a list that React treats like the one in JSX. */
export const withChildren = (
    element: Element,
    children: ReactNode,
    props?: object,
) =>
    Array.isArray(children)
        ? cloneElement(element, props, ...children)
        : cloneElement(element, props, children)

export const isTextBox = (props: Record<string, any>) =>
    typeof props.onRequestSend === 'function' && 'placeholder' in props

/** Order of the parts that are next to each other in Discord 352. */
interface Row {
    left: Element
    textBox: Element
    right: Element
    send: Element
}

/** The parts of the row with the text box, or nothing if this isn't that row. */
export function readRow(row: Element): Row | undefined {
    const cells = row.props.children
    if (!Array.isArray(cells) || cells.length < 4) return

    const [left, textBox, right, send] = cells
    const isComplete = [left, textBox, right, send].every(cell =>
        isValidElement(cell),
    )
    if (!isComplete || !findElement(textBox, isTextBox)) return
    return { left, textBox, right, send }
}

/** Replaces the parts of the row. What comes after them stays. */
export const withRow = (row: Element, { left, textBox, right, send }: Row) =>
    withChildren(row, [
        left,
        textBox,
        right,
        send,
        ...row.props.children.slice(4),
    ])

export const changeTextBox = (cell: Element, props: object | undefined) =>
    props
        ? ((changeElement(cell, element =>
              isTextBox(element.props) ? cloneElement(element, props) : undefined,
          ) ?? cell) as Element)
        : cell
