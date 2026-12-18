import {
    createCode,
    createWords,
    DoubleQuoted,
    HashComment,
    Link,
    LongComment,
    SingleQuoted,
} from './grammar'
import type { Grammar, Rule } from './highlighter'

/** Files with data, notes, and commands, which differ most from each other. */

export const createJson = (): Grammar => ({
    main: {
        rules: [
            {
                pattern: '"(?:\\\\.|[^"\\\\])*"(?=\\s*:)',
                kind: 'property',
            },
            { pattern: '[A-Za-z_$][\\w$]*(?=\\s*:)', kind: 'property' },
            DoubleQuoted,
            SingleQuoted,
            { pattern: '\\/\\/.*', kind: 'comment' },
            LongComment.rule,
            {
                pattern:
                    '\\b(?:true|false|null|Infinity|NaN)\\b|' +
                    '-?\\b\\d[\\w.+-]*',
                kind: 'number',
            },
        ],
    },
    ...LongComment.modes,
})

/** Files with a name and a value in each line. */
export const createSettingsFile = (comment: string): Grammar => ({
    main: {
        rules: [
            { pattern: comment, kind: 'comment' },
            { pattern: '^\\s*\\[.*\\]', kind: 'function' },
            {
                pattern: '^\\s*(?:"[^"]*"|[^\\s=:;\\["\'][^=:]*?)(?=\\s*[=:])',
                kind: 'property',
            },
            { pattern: '"""|\'\'\'', kind: 'string', next: 'text' },
            DoubleQuoted,
            SingleQuoted,
            {
                pattern:
                    '(?<![\\w-])(?:true|false|null|yes|no|on|off)(?![\\w-])',
                kind: 'number',
            },
            { pattern: '(?<![\\w.-])-?\\d[\\w.:+-]*', kind: 'number' },
            { pattern: '\\$\\{[^}]*\\}|\\$\\w+|%\\w+%', kind: 'type' },
            { pattern: '=', kind: 'keyword' },
        ],
    },
    text: {
        kind: 'string',
        rules: [{ pattern: '\\\\.' }, { pattern: '"""|\'\'\'', next: '^' }],
    },
})

/** Where a value can start and end in YAML. */
const YamlStart = '(?<=[:,\\[-]\\s+|\\[)'
const YamlEnd = '(?=\\s*(?:$|[,\\]}#]))'

export const createYaml = (): Grammar => ({
    main: {
        rules: [
            { pattern: HashComment, kind: 'comment' },
            { pattern: '^(?:---|\\.\\.\\.)\\s*$', kind: 'keyword' },
            {
                pattern:
                    '(?<=^\\s*(?:-\\s+)*|[{,]\\s*)' +
                    '(?:"[^"]*"|\'[^\']*\'|[^\\s#:,{}\\[\\]"\'&*!|>%@`-]' +
                    '[^:#,{}\\[\\]]*)(?=\\s*:(?:\\s|$))',
                kind: 'property',
            },
            DoubleQuoted,
            { pattern: "'(?:''|[^'])*'?", kind: 'string' },
            { pattern: '(?<!\\S)[&*!][\\w!\\/.-]+', kind: 'type' },
            {
                pattern:
                    `${YamlStart}(?:true|false|null|yes|no|on|off|~|` +
                    `[-+]?\\d[\\d_]*(?:\\.\\d+)?)${YamlEnd}`,
                kind: 'number',
            },
            {
                pattern: '(?<=\\s)[|>][+-]?\\d?\\s*$|(?<=^\\s*)-(?=\\s|$)',
                kind: 'keyword',
            },
        ],
    },
})

export const createMarkdown = (): Grammar => ({
    main: {
        rules: [
            { pattern: '^\\s*(?:```|~~~).*', kind: 'type', next: 'code' },
            { pattern: '<!--', kind: 'comment', next: 'comment' },
            { pattern: '^\\s{0,3}#{1,6}\\s.*', kind: 'function' },
            { pattern: '^\\s*>.*', kind: 'comment' },
            { pattern: '^\\s*(?:-\\s*){3,}$', kind: 'keyword' },
            { pattern: '^\\s*(?:[-*+]|\\d+[.)])(?=\\s)', kind: 'keyword' },
            { pattern: '`+[^`]+`+', kind: 'string' },
            { pattern: '\\*\\*[^*]+\\*\\*|__[^_]+__', kind: 'type' },
            { pattern: '!?\\[[^\\]]*\\]\\([^)]*\\)', kind: 'property' },
            Link,
            { pattern: '<\\/?[A-Za-z][^>]*>', kind: 'keyword' },
        ],
    },
    code: {
        kind: 'string',
        rules: [{ pattern: '^\\s*(?:```|~~~)\\s*$', kind: 'type', next: '^' }],
    },
    comment: { kind: 'comment', rules: [{ pattern: '-->', next: '^' }] },
})

export const createDiff = (): Grammar => ({
    main: {
        rules: [
            {
                pattern:
                    '^(?:diff |index |--- |\\+\\+\\+ |new file|deleted file|' +
                    'similarity |rename |old mode|new mode|Binary ).*',
                kind: 'type',
            },
            { pattern: '^@@.*', kind: 'function' },
            { pattern: '^\\+.*', kind: 'string' },
            { pattern: '^-.*', kind: 'keyword' },
        ],
    },
})

/** What programs write while they run. */
export const createLog = (): Grammar => ({
    main: {
        ignoresCase: true,
        rules: [
            {
                pattern:
                    '\\b\\d{4}[-/.]\\d\\d[-/.]\\d\\d(?:[T ]\\d\\d:\\d\\d' +
                    '(?::\\d\\d)?(?:[.,]\\d+)?(?:Z|[+-]\\d\\d:?\\d\\d)?)?|' +
                    '\\b\\d\\d?:\\d\\d:\\d\\d(?:[.,]\\d+)?',
                kind: 'comment',
            },
            Link,
            {
                pattern:
                    '\\b(?:error|fatal|severe|critical|panic|fail(?:ed|ure)?|' +
                    'denied)\\b|\\b[\\w$.]*(?:exception|error)\\b',
                kind: 'keyword',
            },
            { pattern: '\\bwarn(?:ing)?\\b', kind: 'type' },
            { pattern: '\\b(?:info|notice|success)\\b', kind: 'function' },
            { pattern: '\\b(?:debug|trace|verbose)\\b', kind: 'comment' },
            { pattern: '^\\s+at .*', kind: 'comment' },
            { pattern: '"(?:\\\\.|[^"\\\\])*"', kind: 'string' },
            {
                pattern:
                    '\\b(?:0x[\\da-f]+|\\d+(?:\\.\\d+)*(?:[a-z]{1,2})?|' +
                    'true|false|null)\\b%?',
                kind: 'number',
            },
        ],
    },
})

const ShellVariable: Rule = {
    pattern: '\\$(?:\\w+|\\{[^}]*\\}|[@#?$!*-])',
    kind: 'property',
}
const Option: Rule = { pattern: '(?<=\\s)--?[A-Za-z][\\w-]*', kind: 'type' }
const LoneNumber: Rule = {
    pattern: '(?<![\\w.-])\\d+(?![\\w.-])',
    kind: 'number',
}

export const createShell = (): Grammar => ({
    main: {
        rules: [
            { pattern: HashComment, kind: 'comment' },
            { pattern: '\\\\.' },
            { pattern: '"', kind: 'string', next: 'text' },
            { pattern: "'", kind: 'string', next: 'plain-text' },
            ShellVariable,
            { pattern: '(?<=^|[\\s;(])\\w+(?=\\+?=)', kind: 'property' },
            Option,
            createWords({
                keywords:
                    'alias break case continue declare do done elif else esac ' +
                    'exit export fi for function if in local readonly return ' +
                    'select set shift source then time trap unset until while',
                constants: 'true false',
                usesCapitals: false,
                word: '(?<![\\w/.-])[A-Za-z_][\\w-]*(?![\\w/.])',
            }),
            LoneNumber,
            { pattern: '[|&;<>]+|[!=]=?', kind: 'keyword' },
        ],
    },
    // Variables also work inside of these texts
    text: {
        kind: 'string',
        rules: [
            { pattern: '\\\\.' },
            ShellVariable,
            { pattern: '"', next: '^' },
        ],
    },
    'plain-text': { kind: 'string', rules: [{ pattern: "'", next: '^' }] },
})

export const createPowerShell = (): Grammar =>
    createCode({
        comment: '#.*',
        hasLongComments: false,
        ignoresCase: true,
        rules: [
            { pattern: '<#', kind: 'comment', next: 'comment' },
            { pattern: '\\$(?:\\{[^}]*\\}|[\\w:]+|[$?^])', kind: 'property' },
            { pattern: '\\[[A-Za-z][\\w.]*(?:\\[\\])?\\]', kind: 'type' },
            {
                pattern:
                    '(?<![\\w-])-(?:[ci]?(?:eq|ne|gt|ge|lt|le|like|notlike|' +
                    'match|notmatch|contains|notcontains|in|notin|replace|' +
                    'split)|and|or|not|xor|is|isnot|as|join|f)\\b',
                kind: 'keyword',
            },
            Option,
            { pattern: '\\b[A-Za-z]+-[A-Za-z]\\w*', kind: 'function' },
        ],
        strings: [
            { pattern: '"(?:`.|""|[^"`])*"?', kind: 'string' },
            { pattern: "'(?:''|[^'])*'?", kind: 'string' },
        ],
        keywords:
            'begin break catch class continue do else elseif end enum exit ' +
            'filter finally for foreach function if in param process return ' +
            'switch throw trap try until using while',
        constants: '',
        usesCapitals: false,
        modes: {
            comment: { kind: 'comment', rules: [{ pattern: '#>', next: '^' }] },
        },
    })

export const createBatch = (): Grammar => ({
    main: {
        ignoresCase: true,
        rules: [
            { pattern: '^\\s*(?:@?rem\\b|::).*', kind: 'comment' },
            { pattern: '^\\s*:\\w+', kind: 'function' },
            DoubleQuoted,
            { pattern: '%%?~?\\w+%?|![^!\\s]+!', kind: 'property' },
            createWords({
                keywords:
                    'call cd cls copy del do echo else endlocal equ exist ' +
                    'exit for geq goto gtr if in leq lss mkdir move neq not ' +
                    'off on pause popd pushd ren rmdir set setlocal shift ' +
                    'start title type',
                constants: 'errorlevel nul',
                ignoresCase: true,
                usesCapitals: false,
            }),
            { pattern: '(?<=\\s)\\/\\w+', kind: 'type' },
            LoneNumber,
            { pattern: '[&|<>=@]+', kind: 'keyword' },
        ],
    },
})

export const createMakefile = (): Grammar => ({
    main: {
        rules: [
            { pattern: '#.*', kind: 'comment' },
            { pattern: '\\$[({][^)}]*[)}]|\\$[@<^*?+%$]', kind: 'property' },
            { pattern: '^[^\\s:#=$][^:#=]*(?=:(?!=))', kind: 'function' },
            {
                pattern:
                    '^\\s*-?(?:include|ifeq|ifneq|ifdef|ifndef|else|endif|' +
                    'define|endef|export|override)\\b',
                kind: 'keyword',
            },
            { pattern: '^\\s*[\\w.-]+(?=\\s*[:?+!]?=)', kind: 'type' },
            DoubleQuoted,
            SingleQuoted,
            { pattern: '[:?+!]?=|[|&;<>]+', kind: 'keyword' },
        ],
    },
})

export const createDockerfile = (): Grammar => ({
    main: {
        ignoresCase: true,
        rules: [
            { pattern: '^\\s*#.*', kind: 'comment' },
            {
                pattern:
                    '^\\s*(?:from|run|cmd|label|maintainer|expose|env|add|' +
                    'copy|entrypoint|volume|user|workdir|arg|onbuild|' +
                    'stopsignal|healthcheck|shell)\\b|(?<=\\s)as(?=\\s)',
                kind: 'keyword',
            },
            DoubleQuoted,
            SingleQuoted,
            ShellVariable,
            Option,
            { pattern: '(?<=\\s)\\w+(?==)', kind: 'property' },
            LoneNumber,
            { pattern: '[|&;=\\\\]+', kind: 'keyword' },
        ],
    },
})
