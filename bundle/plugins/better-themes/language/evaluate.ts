import {
    blend,
    ColorNames,
    fromHsla,
    fromRgb,
    getAlpha,
    getContrast,
    invert,
    lighten,
    mix,
    parseHex,
    saturate,
    setAlpha,
    turnHue,
} from './color'
import { suggest } from './match'
import type { Hex } from './color'
import type { Expression, Operator, Span } from './syntax'

/** A picture from the internet, from the theme itself, or an icon of Discord. */
export type Picture = { url: string } | { icon: string }

export type Value =
    | { type: 'number'; value: number; unit: '' | '%' }
    | { type: 'color'; hex: Hex }
    | { type: 'text'; text: string; isWord?: boolean }
    | { type: 'picture'; picture: Picture }

/** What a value can refer to. */
export interface Scope {
    getVariable(name: string): Value | undefined
    variables(): Iterable<string>
    /** A color the way the theme makes it. */
    getColor(name: string): Hex | undefined
    /** A color the way Discord has it. */
    getDiscordColor(name: string): Hex | undefined
    /** What `own()` is, if there is one here. */
    own?: Value
}

/**
 * What is wrong with a value.
 *
 * Not an `Error`, as those find out where in the code they come from. That takes a phone
 * more time than the rest, and nobody needs it here.
 */
export class ValueError {
    constructor(
        readonly message: string,
        readonly start: number,
        readonly end: number,
    ) {}
}

export const fail = (message: string, { start, end }: Span): never => {
    throw new ValueError(message, start, end)
}

const number = (value: number, unit: '' | '%' = ''): Value => ({
    type: 'number',
    value,
    unit,
})
const color = (hex: Hex): Value => ({ type: 'color', hex })

const TypeNames = {
    number: 'a number',
    color: 'a color',
    text: 'a word',
    picture: 'a picture',
}

const MaxUrlLength = 150_000
const DataPattern = /^data:image\/(png|jpe?g|webp|gif);base64,[\w+/=]+$/i

/** Only what can't do more than show a picture. */
export function parseUrl(text: string): string | undefined {
    if (text.length > MaxUrlLength) return
    if (DataPattern.test(text)) return text
    return /^https:\/\/[^\s/?#@\\]+\.[^\s/?#@\\]+([/?#]\S*)?$/i.test(text)
        ? text
        : undefined
}

/** The site of an address, or nothing if the picture is part of the theme. */
export const getHost = (url: string) =>
    /^https:\/\/([^/?#:]+)/i.exec(url)?.[1]?.toLowerCase()

/** Reads the values between the brackets of a function. */
class Arguments {
    constructor(
        readonly call: Span & { name: string; args: Expression[] },
        readonly scope: Scope,
    ) {}

    get length() {
        return this.call.args.length
    }

    expect(min: number, max = min) {
        const { length } = this
        if (length >= min && length <= max) return
        const count = min === max ? `${min}` : `${min} to ${max}`
        fail(
            `${this.call.name}() needs ${count} ${max === 1 ? 'value' : 'values'}, and has ${length}`,
            this.call,
        )
    }

    value(i: number): Value {
        return evaluate(this.call.args[i]!, this.scope)
    }

    private read<T extends Value['type']>(i: number, type: T) {
        const value = this.value(i)
        if (value.type !== type)
            fail(
                `${this.call.name}() needs ${TypeNames[type]} here, not ${TypeNames[value.type]}`,
                this.call.args[i]!,
            )
        return value as Extract<Value, { type: T }>
    }

    color = (i: number) => this.read(i, 'color').hex
    number = (i: number) => this.read(i, 'number').value
    text = (i: number) => this.read(i, 'text').text

    /** From 0 to 1. People write it as `20%`, `0.2`, and also as `20`. */
    part(i: number) {
        const { value, unit } = this.read(i, 'number')
        return unit || Math.abs(value) > 1 ? value / 100 : value
    }

    /** The name of a color, which isn't a value by itself. */
    name(i: number) {
        const arg = this.call.args[i]!
        if (arg.type === 'word' || arg.type === 'string') return arg.text
        return this.text(i)
    }
}

const readChannel = (args: Arguments, i: number) => {
    const value = args.value(i)
    return value.type === 'number' && value.unit
        ? value.value * 2.55
        : args.number(i)
}

const rgb = (args: Arguments) => {
    args.expect(3, 4)
    return color(
        fromRgb(
            readChannel(args, 0),
            readChannel(args, 1),
            readChannel(args, 2),
            args.length > 3 ? args.part(3) : 1,
        ),
    )
}

const hsl = (args: Arguments) => {
    args.expect(3, 4)
    return color(
        fromHsla({
            h: args.number(0),
            s: args.number(1),
            l: args.number(2),
            a: args.length > 3 ? args.part(3) * 100 : 100,
        }),
    )
}

const changeColor =
    (change: (hex: Hex, amount: number) => Hex) => (args: Arguments) => {
        args.expect(2)
        return color(change(args.color(0), args.part(1)))
    }

const numbers =
    (change: (...values: number[]) => number) => (args: Arguments) => {
        args.expect(1, 10)
        const values = Array.from({ length: args.length }, (_, i) =>
            args.value(i),
        )
        const first = values[0]!
        const unit = first.type === 'number' ? first.unit : ''
        return number(change(...values.map((_, i) => args.number(i))), unit)
    }

function findColor(
    args: Arguments,
    getColor: (name: string) => Hex | undefined,
): Value {
    args.expect(1)
    const name = args.name(0)
    const hex = getColor(name)
    return hex
        ? color(hex)
        : fail(`Discord has no color ${name}`, args.call.args[0]!)
}

const Functions: Record<string, (args: Arguments) => Value> = {
    rgb,
    rgba: rgb,
    hsl,
    hsla: hsl,

    lighten: changeColor(lighten),
    darken: changeColor((hex, amount) => lighten(hex, -amount)),
    saturate: changeColor(saturate),
    desaturate: changeColor((hex, amount) => saturate(hex, -amount)),
    alpha: changeColor(setAlpha),
    hue(args) {
        args.expect(2)
        return color(turnHue(args.color(0), args.number(1)))
    },
    mix(args) {
        args.expect(2, 3)
        return color(
            mix(
                args.color(0),
                args.color(1),
                args.length > 2 ? args.part(2) : 0.5,
            ),
        )
    },
    /** A see-through color as a solid one, the way it looks on another. */
    solid(args) {
        args.expect(2)
        return color(blend(args.color(0), args.color(1)))
    },
    invert(args) {
        args.expect(1)
        return color(invert(args.color(0)))
    },
    gray(args) {
        args.expect(1)
        return color(saturate(args.color(0), -1))
    },
    /** The one that is easier to read on a color. */
    readable(args) {
        args.expect(1, 3)
        const below = args.color(0)
        const light = args.length > 1 ? args.color(1) : '#ffffff'
        const dark = args.length > 2 ? args.color(2) : '#16161a'
        return color(
            getContrast(light, below) >= getContrast(dark, below)
                ? light
                : dark,
        )
    },

    color: args => findColor(args, name => args.scope.getColor(name)),
    discord: args => findColor(args, name => args.scope.getDiscordColor(name)),
    own(args) {
        args.expect(0)
        return args.scope.own ?? fail('There is no own() here', args.call)
    },

    min: numbers(Math.min),
    max: numbers(Math.max),
    round: numbers(Math.round),

    icon(args) {
        args.expect(1)
        return { type: 'picture', picture: { icon: args.name(0) } }
    },
    url(args) {
        const url =
            parseUrl(args.text(0)) ??
            fail(
                'A picture needs an address that starts with https://',
                args.call.args[0]!,
            )
        return { type: 'picture', picture: { url } }
    },
}

export const FunctionNames: readonly string[] = Object.keys(Functions).map(
    name => `${name}()`,
)

/** @throws {@link ValueError} with the place of the mistake. */
export function evaluate(expression: Expression, scope: Scope): Value {
    switch (expression.type) {
        case 'number':
            return number(expression.value, expression.unit)
        case 'color':
            return color(parseHex(expression.hex)!)
        case 'string':
            return { type: 'text', text: expression.text }
        case 'word': {
            const hex = Object.hasOwn(ColorNames, expression.text)
                ? ColorNames[expression.text]
                : undefined
            return hex
                ? color(hex)
                : { type: 'text', text: expression.text, isWord: true }
        }
        case 'variable':
            return (
                scope.getVariable(expression.name) ??
                fail(
                    `There is no $${expression.name}${suggest(expression.name, scope.variables())}`,
                    expression,
                )
            )
        case 'call': {
            const { name } = expression
            if (!Object.hasOwn(Functions, name))
                return fail(
                    `There is no ${name}()${suggest(`${name}()`, FunctionNames)}`,
                    expression,
                )
            return Functions[name]!(new Arguments(expression, scope))
        }
        case 'operation':
            return calculate(
                expression.operator,
                evaluate(expression.left, scope),
                evaluate(expression.right, scope),
                expression,
            )
    }
}

function calculate(
    operator: Operator,
    left: Value,
    right: Value,
    span: Span,
): Value {
    if (left.type !== 'number' || right.type !== 'number')
        return fail(`Only numbers work with ${operator}`, span)

    const unit = left.unit || right.unit
    switch (operator) {
        case '+':
        case '-':
            if (left.unit !== right.unit)
                fail(`% and normal numbers don't work with ${operator}`, span)
            return number(
                operator === '+'
                    ? left.value + right.value
                    : left.value - right.value,
                unit,
            )
        case '*':
            // "16 * 50%" is 8
            if (left.unit !== right.unit)
                return number((left.value * right.value) / 100)
            return left.unit
                ? number((left.value * right.value) / 100, '%')
                : number(left.value * right.value)
        case '/':
            if (!right.value) fail("Nothing can be divided by 0", span)
            return left.unit === right.unit
                ? number(left.value / right.value)
                : left.unit
                  ? number(left.value / right.value, '%')
                  : number((left.value / right.value) * 100)
    }
}

/** Whether a value depends on what it changes. */
export function usesOwn(expression: Expression): boolean {
    switch (expression.type) {
        case 'call':
            return expression.name === 'own' || expression.args.some(usesOwn)
        case 'operation':
            return usesOwn(expression.left) || usesOwn(expression.right)
        default:
            return false
    }
}

/** A value as text that means the same. */
export function toText(value: Value): string {
    switch (value.type) {
        case 'number':
            return `${value.value}${value.unit}`
        case 'color':
            return value.hex
        case 'text':
            return value.isWord ? value.text : JSON.stringify(value.text)
        case 'picture':
            return 'icon' in value.picture
                ? `icon(${value.picture.icon})`
                : `url("${value.picture.url}")`
    }
}

export const isSeeThrough = (hex: Hex) => getAlpha(hex) < 1
