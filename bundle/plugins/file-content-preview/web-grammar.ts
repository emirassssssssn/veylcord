import {
    Annotation,
    createWords,
    DoubleQuoted,
    isCalled,
    Numbers,
    Operators,
    SingleQuoted,
} from './grammar'
import type { Grammar, Mode, Rule } from './highlighter'

const ScriptWords = createWords({
    keywords:
        'abstract as async await break case catch class const continue ' +
        'debugger declare default delete do else enum export extends finally ' +
        'for from function get if implements import in infer instanceof ' +
        'interface is keyof let namespace new of override private protected ' +
        'public readonly return satisfies set static super switch this throw ' +
        'try type typeof var void while with yield',
    constants: 'true false null undefined NaN Infinity',
    types: 'any bigint boolean never number object string symbol unknown',
})

/** Words that are only special in some places, and names in all others. */
const SoftWords = new Set(
    (
        'abstract as async declare from get infer is namespace of override ' +
        'private protected public readonly satisfies set type'
    ).split(' '),
)

const ScriptName: Rule = {
    pattern: ScriptWords.pattern,
    kind(text, line, start, end) {
        const kind = ScriptWords.kind(text, line, start, end)
        if (kind !== 'keyword' || !SoftWords.has(text)) return kind
        // `type = 5`, `{ from: 1 }`, and `get()` are names
        if (isCalled(line, end)) return 'function'
        return /^\s*(?:[=:;,.)\]}]|$)/.test(line.slice(end, end + 20))
            ? undefined
            : kind
    },
}

const ScriptRules: Rule[] = [
    DoubleQuoted,
    SingleQuoted,
    // A regular expression can only be where a value starts
    {
        pattern:
            '(?<=(?:^|[=(,:;!&|?{}\\[+~>]|\\breturn)\\s*)' +
            '\\/(?![\\/*\\s])(?:\\\\.|\\[(?:\\\\.|[^\\]\\\\])*\\]|' +
            '[^\\/\\\\\\[])+\\/[a-z]*',
        kind: 'string',
    },
    // Elements, such as `<View>` and `</View>`
    {
        pattern:
            '(?<=(?:^|[(>?:&|,{}]|\\breturn)\\s*)<[A-Za-z][\\w.]*|' +
            '<\\/[A-Za-z][\\w.]*',
        kind: 'keyword',
    },
    Annotation,
    ScriptName,
    Numbers,
    Operators,
]

/**
 * JavaScript and TypeScript, also inside of web pages.
 *
 * @param ends How it ends, if it's inside of something else.
 */
function createScriptModes(main: string, ends: Rule[] = []) {
    const name = (mode: string) => `${main}-${mode}`
    const rules: Rule[] = [
        { pattern: '\\/\\/.*', kind: 'comment' },
        { pattern: '\\/\\*', kind: 'comment', next: name('comment') },
        { pattern: '`', kind: 'string', next: name('template') },
        ...ScriptRules,
    ]

    return {
        [main]: { rules: [...ends, ...rules] },
        [name('comment')]: {
            kind: 'comment',
            rules: [{ pattern: '\\*\\/', next: '^' }],
        },
        [name('template')]: {
            kind: 'string',
            rules: [
                { pattern: '\\\\.' },
                { pattern: '`', next: '^' },
                { pattern: '\\$\\{', kind: 'keyword', next: name('value') },
            ],
        },
        // The end of a value has another color than the end of a block
        [name('value')]: {
            rules: [
                { pattern: '\\}', kind: 'keyword', next: '^' },
                { pattern: '\\{', next: name('block') },
                ...rules,
            ],
        },
        [name('block')]: {
            rules: [
                { pattern: '\\}', next: '^' },
                { pattern: '\\{', next: name('block') },
                ...rules,
            ],
        },
    } satisfies Record<string, Mode>
}

const createStyleModes = (main: string, ends: Rule[] = []) =>
    ({
        [main]: {
            rules: [
                ...ends,
                { pattern: '\\/\\*', kind: 'comment', next: `${main}-comment` },
                { pattern: '(?<![:\\w])\\/\\/.*', kind: 'comment' },
                DoubleQuoted,
                SingleQuoted,
                { pattern: '\\burl\\([^)"\']*\\)', kind: 'string' },
                { pattern: '@[\\w-]+|!important', kind: 'keyword' },
                { pattern: '#[\\da-fA-F]{3,8}\\b', kind: 'number' },
                { pattern: '(?:--|\\$)[\\w-]+', kind: 'type' },
                // `color: red;`, but not `a:hover {`
                {
                    pattern: '[A-Za-z-]+(?=\\s*:(?!:)[^{};]*(?:[;}]|$))',
                    kind: 'property',
                },
                { pattern: '[.#][A-Za-z_-][\\w-]*', kind: 'type' },
                { pattern: '::?[a-z-]+(?![^;{]*;)', kind: 'function' },
                { pattern: '[A-Za-z-]+(?=\\()', kind: 'function' },
                {
                    pattern: '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:%|[a-z]+)?',
                    kind: 'number',
                },
                { pattern: '[A-Za-z_][\\w-]*' },
                { pattern: '[>+~*&=]+', kind: 'keyword' },
            ],
        },
        [`${main}-comment`]: {
            kind: 'comment',
            rules: [{ pattern: '\\*\\/', next: '^' }],
        },
    }) satisfies Record<string, Mode>

export const createScript = () => createScriptModes('main') as Grammar

export const createStyle = () => createStyleModes('main') as Grammar

const Attributes: Rule[] = [
    { pattern: '"[^"]*"|\'[^\']*\'', kind: 'string' },
    { pattern: '"', kind: 'string', next: 'value' },
    { pattern: '[^\\s=>"\'\\/]+', kind: 'type' },
    { pattern: '=', kind: 'keyword' },
]

/** A tag with code of another language after it. */
const createCodeTag = (language: string): Mode => ({
    rules: [
        { pattern: '\\/>', kind: 'keyword', next: '^' },
        { pattern: '>', kind: 'keyword', next: `^${language}` },
        ...Attributes,
    ],
})

const createTagEnd = (name: string): Rule[] => [
    { pattern: `(?=<\\/${name}\\b)`, next: '^' },
]

/** Web pages, and other files with tags. */
export const createMarkup = (): Grammar => ({
    main: {
        ignoresCase: true,
        rules: [
            { pattern: '<!--', kind: 'comment', next: 'comment' },
            { pattern: '<!\\[CDATA\\[', kind: 'keyword', next: 'data' },
            {
                pattern: '<script(?=[\\s>])',
                kind: 'keyword',
                next: 'script-tag',
            },
            {
                pattern: '<style(?=[\\s>])',
                kind: 'keyword',
                next: 'style-tag',
            },
            {
                pattern: '<[\\/!?]?[A-Za-z][\\w:.-]*',
                kind: 'keyword',
                next: 'tag',
            },
            { pattern: '&#?\\w+;', kind: 'number' },
        ],
    },
    comment: { kind: 'comment', rules: [{ pattern: '-->', next: '^' }] },
    data: {
        kind: 'string',
        rules: [{ pattern: '\\]\\]>', kind: 'keyword', next: '^' }],
    },
    tag: {
        rules: [
            { pattern: '[\\/?]?>', kind: 'keyword', next: '^' },
            ...Attributes,
        ],
    },
    value: { kind: 'string', rules: [{ pattern: '"', next: '^' }] },
    'script-tag': createCodeTag('script'),
    'style-tag': createCodeTag('style'),
    ...createScriptModes('script', createTagEnd('script')),
    ...createStyleModes('style', createTagEnd('style')),
})
