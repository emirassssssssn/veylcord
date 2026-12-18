import {
    Annotation,
    createCode,
    createLong,
    DoubleQuoted,
    HashComment,
    SingleQuoted,
    TripleQuoted,
} from './grammar'
import { createHighlighter } from './highlighter'
import {
    createBatch,
    createDiff,
    createDockerfile,
    createJson,
    createLog,
    createMakefile,
    createMarkdown,
    createPowerShell,
    createSettingsFile,
    createShell,
    createYaml,
} from './text-grammar'
import { createMarkup, createScript, createStyle } from './web-grammar'
import type { Grammar, Rule } from './highlighter'

export interface Language {
    id: string
    name: string
    /** Endings of file names. */
    types: string[]
    /** Names of files that have no ending. */
    files: string[]
    create(): Grammar
}

const define = (
    id: string,
    name: string,
    types: string,
    create: () => Grammar,
    files = '',
): Language => ({
    id,
    name,
    types: types.split(' '),
    files: files.split(' '),
    create,
})

const CWords =
    'alignas alignof asm break case catch class concept const consteval ' +
    'constexpr constinit const_cast continue co_await co_return co_yield ' +
    'decltype default delete do dynamic_cast else enum explicit export ' +
    'extern final for friend goto if inline mutable namespace new noexcept ' +
    'operator override private protected public register reinterpret_cast ' +
    'requires restrict return sizeof static static_assert static_cast struct ' +
    'switch template this thread_local throw try typedef typeid typename ' +
    'union using virtual volatile while'

const CTypes =
    'auto bool byte char double float int long short signed unsigned void ' +
    'size_t ssize_t wchar_t int8_t int16_t int32_t int64_t uint8_t uint16_t ' +
    'uint32_t uint64_t uintptr_t FILE'

/** Such as `#include <stdio.h>`. */
const Directive: Rule = {
    pattern: '^\\s*#\\s*[a-z]+(?:\\s*<[^>]+>)?',
    kind: 'keyword',
}

const OtherTripleQuoted = createLong('other-text', 'string', "'''", "'''")
const BackQuoted = createLong('text', 'string', '`', '`')

/** The kinds of files that get colors. */
export const Languages: Language[] = [
    define('batch', 'Batch', 'bat cmd', createBatch),
    define('c', 'C', 'c h', () =>
        createCode({
            rules: [Directive],
            keywords: CWords,
            constants: 'true false NULL',
            types: CTypes,
        }),
    ),
    define('cpp', 'C++', 'cpp cc cxx hpp hh hxx ino m mm', () =>
        createCode({
            rules: [Directive, Annotation],
            keywords: CWords,
            constants: 'true false nullptr NULL nil YES NO',
            types: CTypes,
        }),
    ),
    define('csharp', 'C#', 'cs csx', () =>
        createCode({
            rules: [
                Directive,
                { pattern: '[$@]+"(?:\\\\.|""|[^"\\\\])*"?', kind: 'string' },
            ],
            keywords:
                'abstract as async await base break case catch checked class ' +
                'const continue default delegate do else enum event explicit ' +
                'extern finally fixed for foreach get goto if implicit in ' +
                'init interface internal is lock namespace new operator out ' +
                'override params partial private protected public readonly ' +
                'record ref required return sealed set sizeof stackalloc ' +
                'static struct switch this throw try typeof unchecked unsafe ' +
                'using value virtual volatile when where while with yield',
            types:
                'bool byte char decimal double dynamic float int long nint ' +
                'object sbyte short string uint ulong ushort var void',
        }),
    ),
    define('css', 'CSS', 'css scss sass less', createStyle),
    define('dart', 'Dart', 'dart', () =>
        createCode({
            rules: [Annotation, TripleQuoted.rule],
            keywords:
                'abstract as assert async await base break case catch class ' +
                'const continue covariant default deferred do else enum ' +
                'export extends extension external factory final finally for ' +
                'get if implements import in interface is late library mixin ' +
                'new of on operator part required rethrow return sealed set ' +
                'show static super switch sync this throw try typedef var ' +
                'when while with yield',
            types: 'bool double dynamic int num void',
            modes: TripleQuoted.modes,
        }),
    ),
    define('diff', 'Diff', 'diff patch', createDiff),
    define(
        'docker',
        'Dockerfile',
        'dockerfile',
        createDockerfile,
        'dockerfile containerfile',
    ),
    define('elixir', 'Elixir', 'ex exs', () =>
        createCode({
            comment: '#.*',
            hasLongComments: false,
            rules: [
                TripleQuoted.rule,
                {
                    pattern: '(?<![\\w:]):[A-Za-z_]\\w*|@\\w+',
                    kind: 'property',
                },
            ],
            keywords:
                'after alias and case catch cond def defimpl defmacro ' +
                'defmodule defp defprotocol defstruct do else end fn for if ' +
                'import in not or quote raise receive require rescue try ' +
                'unless unquote use when with',
            constants: 'true false nil',
            modes: TripleQuoted.modes,
        }),
    ),
    define('go', 'Go', 'go mod', () =>
        createCode({
            rules: [BackQuoted.rule],
            keywords:
                'break case chan const continue default defer else ' +
                'fallthrough for func go goto if import interface map module ' +
                'package range replace require return select struct switch ' +
                'type var',
            constants: 'true false nil iota',
            types:
                'any bool byte complex64 complex128 error float32 float64 ' +
                'int int8 int16 int32 int64 rune string uint uint8 uint16 ' +
                'uint32 uint64 uintptr',
            modes: BackQuoted.modes,
        }),
    ),
    define('graphql', 'GraphQL', 'graphql gql', () =>
        createCode({
            comment: '#.*',
            hasLongComments: false,
            rules: [
                TripleQuoted.rule,
                { pattern: '[$@]\\w+', kind: 'property' },
            ],
            keywords:
                'directive enum extend fragment implements input interface ' +
                'mutation on query scalar schema subscription type union',
            types: 'Boolean Float ID Int String',
            modes: TripleQuoted.modes,
        }),
    ),
    define(
        'groovy',
        'Groovy',
        'groovy gradle',
        () =>
            createCode({
                rules: [Annotation, TripleQuoted.rule],
                keywords:
                    'abstract as assert break case catch class continue def ' +
                    'default do else enum extends final finally for if ' +
                    'implements import in instanceof interface new package ' +
                    'private protected public return static super switch ' +
                    'this throw throws trait try var while',
                types: 'boolean byte char double float int long short void',
                modes: TripleQuoted.modes,
            }),
        'jenkinsfile',
    ),
    define('haskell', 'Haskell', 'hs', () => {
        const comment = createLong('comment', 'comment', '\\{-', '-\\}')
        return createCode({
            comment: '--.*',
            hasLongComments: false,
            rules: [comment.rule],
            strings: [DoubleQuoted],
            keywords:
                'case class data default deriving do else foreign if import ' +
                'in infix infixl infixr instance let module newtype of ' +
                'qualified then type where',
            constants: 'True False Nothing',
            modes: comment.modes,
        })
    }),
    define(
        'html',
        'HTML, XML',
        'html htm xhtml xml svg vue svelte astro plist csproj vbproj vcxproj ' +
            'props targets resx xaml rss gpx kml xsd xsl',
        createMarkup,
    ),
    define(
        'ini',
        'INI',
        'ini cfg conf config properties env editorconfig gitconfig npmrc ' +
            'desktop inf reg service po pot',
        () => createSettingsFile('(?<!\\S)[#;].*'),
    ),
    define('java', 'Java', 'java aidl', () =>
        createCode({
            rules: [Annotation, TripleQuoted.rule],
            keywords:
                'abstract assert break case catch class const continue ' +
                'default do else enum extends final finally for goto if ' +
                'implements import instanceof interface native new package ' +
                'permits private protected public record return sealed ' +
                'static strictfp super switch synchronized this throw throws ' +
                'transient try var volatile while yield',
            types: 'boolean byte char double float int long short void',
            modes: TripleQuoted.modes,
        }),
    ),
    define('javascript', 'JavaScript', 'js jsx mjs cjs es6', createScript),
    define(
        'json',
        'JSON',
        'json json5 jsonc jsonl ndjson geojson har map webmanifest ipynb ' +
            'prettierrc eslintrc babelrc',
        createJson,
    ),
    define('kotlin', 'Kotlin', 'kt kts', () =>
        createCode({
            rules: [Annotation, TripleQuoted.rule],
            keywords:
                'abstract actual annotation as break by catch class ' +
                'companion const constructor continue crossinline data do ' +
                'else enum expect external final finally for fun if import ' +
                'in infix init inline inner interface internal is lateinit ' +
                'noinline object open operator out override package private ' +
                'protected public reified return sealed super suspend ' +
                'tailrec this throw try typealias val value var vararg when ' +
                'where while',
            modes: TripleQuoted.modes,
        }),
    ),
    define('log', 'Log', 'log out', createLog),
    define('lua', 'Lua', 'lua luau', () => {
        const comment = createLong('comment', 'comment', '--\\[\\[', '\\]\\]')
        const text = createLong('text', 'string', '\\[\\[', '\\]\\]')
        return createCode({
            comment: '--.*',
            hasLongComments: false,
            rules: [comment.rule, text.rule],
            keywords:
                'and break continue do else elseif end export for function ' +
                'goto if in local not or repeat return then type until while',
            constants: 'true false nil self',
            modes: { ...comment.modes, ...text.modes },
        })
    }),
    define(
        'makefile',
        'Makefile',
        'mk mak make',
        createMakefile,
        'makefile gnumakefile',
    ),
    define(
        'markdown',
        'Markdown',
        'md markdown mdx',
        createMarkdown,
        'readme changelog contributing',
    ),
    define('perl', 'Perl', 'pl pm', () =>
        createCode({
            comment: HashComment,
            hasLongComments: false,
            rules: [{ pattern: '[$@%]\\{?\\w+\\}?', kind: 'property' }],
            keywords:
                'and bless chomp die do else elsif eq foreach for ge gt if ' +
                'last le lt my ne next no not or our package print push ' +
                'require return shift sub undef unless until use while',
            constants: '',
            usesCapitals: false,
        }),
    ),
    define('php', 'PHP', 'php phtml', () =>
        createCode({
            comment: '\\/\\/.*|#(?!\\[).*',
            rules: [
                { pattern: '<\\?(?:php|=)?|\\?>', kind: 'keyword' },
                { pattern: '\\$\\w+', kind: 'property' },
            ],
            keywords:
                'abstract and as break callable case catch class clone const ' +
                'continue declare default do echo else elseif empty enum ' +
                'endforeach endif endwhile extends final finally fn for ' +
                'foreach function global if implements include include_once ' +
                'instanceof interface isset list match namespace new or ' +
                'private protected public readonly require require_once ' +
                'return static switch throw trait try unset use var while ' +
                'yield',
            constants: 'true false null TRUE FALSE NULL',
            types: 'array bool float int iterable mixed never object string void',
        }),
    ),
    define('powershell', 'PowerShell', 'ps1 psm1 psd1', createPowerShell),
    define('proto', 'Protocol Buffers', 'proto', () =>
        createCode({
            keywords:
                'enum extend extensions import map message oneof option ' +
                'optional package public repeated required reserved returns ' +
                'rpc service stream syntax to',
            types:
                'bool bytes double fixed32 fixed64 float int32 int64 ' +
                'sfixed32 sfixed64 sint32 sint64 string uint32 uint64',
        }),
    ),
    define('python', 'Python', 'py pyw pyi', () =>
        createCode({
            comment: '#.*',
            hasLongComments: false,
            rules: [
                { pattern: '^\\s*@[\\w.]+', kind: 'type' },
                // The letters before a text, such as `f"..."`
                { pattern: '\\b[A-Za-z]{1,2}(?=["\'])', kind: 'string' },
                TripleQuoted.rule,
                OtherTripleQuoted.rule,
            ],
            keywords:
                'and as assert async await break case class continue def del ' +
                'elif else except finally for from global if import in is ' +
                'lambda match nonlocal not or pass raise return try while ' +
                'with yield',
            constants: 'True False None self cls',
            types:
                'bool bytes complex dict float frozenset int list object set ' +
                'str tuple',
            modes: { ...TripleQuoted.modes, ...OtherTripleQuoted.modes },
        }),
    ),
    define('r', 'R', 'r', () =>
        createCode({
            comment: '#.*',
            hasLongComments: false,
            word: '[A-Za-z.][\\w.]*',
            keywords:
                'break else for function if in library next repeat require ' +
                'return while',
            constants: 'TRUE FALSE NULL NA NaN Inf',
            usesCapitals: false,
        }),
    ),
    define(
        'ruby',
        'Ruby',
        'rb rake gemspec podspec',
        () =>
            createCode({
                comment: HashComment,
                hasLongComments: false,
                rules: [
                    { pattern: '(?<![\\w:]):[A-Za-z_]\\w*', kind: 'number' },
                    { pattern: '@{1,2}\\w+|\\$\\w+', kind: 'property' },
                ],
                word: '[A-Za-z_]\\w*[?!]?',
                keywords:
                    'alias and attr_accessor attr_reader begin break case ' +
                    'class def defined? do else elsif end ensure extend for ' +
                    'if in include module next not or private protected ' +
                    'public raise redo require require_relative rescue retry ' +
                    'return super then undef unless until when while yield',
                constants: 'true false nil self',
            }),
        'brewfile gemfile podfile rakefile vagrantfile',
    ),
    define('rust', 'Rust', 'rs', () =>
        createCode({
            rules: [
                { pattern: '#!?\\[[^\\]]*\\]', kind: 'type' },
                { pattern: "'[a-z_]\\w*(?!')", kind: 'type' },
                { pattern: '\\b\\w+!(?!=)', kind: 'function' },
            ],
            keywords:
                'as async await break const continue crate dyn else enum ' +
                'extern fn for if impl in let loop match mod move mut pub ' +
                'ref return self Self static struct super trait type union ' +
                'unsafe use where while',
            types:
                'bool char f32 f64 i8 i16 i32 i64 i128 isize str u8 u16 u32 ' +
                'u64 u128 usize',
        }),
    ),
    define('scala', 'Scala', 'scala sc', () =>
        createCode({
            rules: [Annotation, TripleQuoted.rule],
            keywords:
                'abstract case catch class def do else enum extends ' +
                'extension final finally for given if implicit import lazy ' +
                'match new object override package private protected return ' +
                'sealed super then this throw trait try type using val var ' +
                'while with yield',
            modes: TripleQuoted.modes,
        }),
    ),
    define(
        'shell',
        'Shell',
        'sh bash zsh ksh fish bashrc zshrc profile command',
        createShell,
    ),
    define('sql', 'SQL', 'sql psql ddl', () =>
        createCode({
            comment: '--.*',
            ignoresCase: true,
            strings: [
                { pattern: "'(?:''|[^'])*'?", kind: 'string' },
                { pattern: '"[^"]*"?|`[^`]*`?', kind: 'property' },
            ],
            keywords:
                'add all alter and any as asc auto_increment autoincrement ' +
                'begin between by cascade case check column commit ' +
                'constraint create cross database declare default delete ' +
                'desc distinct drop else end exists explain foreign from ' +
                'full function grant group having if ignore in index inner ' +
                'insert into is join key left like limit natural not offset ' +
                'on or order outer partition pragma primary procedure ' +
                'references rename replace returning revoke right rollback ' +
                'select set table temporary then to transaction trigger ' +
                'union unique update use using values view when where while ' +
                'with',
            types:
                'bigint binary bit blob bool boolean char date datetime ' +
                'decimal double enum float int integer json jsonb numeric ' +
                'real serial smallint text time timestamp tinyint uuid ' +
                'varchar',
            usesCapitals: false,
        }),
    ),
    define('swift', 'Swift', 'swift', () =>
        createCode({
            rules: [
                Annotation,
                TripleQuoted.rule,
                { pattern: '#[a-z]+', kind: 'keyword' },
            ],
            keywords:
                'actor any as associatedtype async await break case catch ' +
                'class continue convenience default defer deinit didSet do ' +
                'else enum extension fallthrough fileprivate final for func ' +
                'get guard if import in indirect infix init inout internal ' +
                'is lazy let mutating nonisolated open operator override ' +
                'private protocol public repeat required rethrows return set ' +
                'some static struct subscript super switch throw throws try ' +
                'typealias unowned var weak where while willSet',
            constants: 'true false nil self Self',
            modes: TripleQuoted.modes,
        }),
    ),
    define('toml', 'TOML', 'toml lock', () => createSettingsFile('#.*')),
    define('typescript', 'TypeScript', 'ts tsx mts cts', createScript),
    define('yaml', 'YAML', 'yaml yml', createYaml),
    define('zig', 'Zig', 'zig', () =>
        createCode({
            hasLongComments: false,
            strings: [DoubleQuoted, SingleQuoted],
            rules: [{ pattern: '@\\w+', kind: 'function' }],
            keywords:
                'align allowzero and anyframe anytype asm async await break ' +
                'catch comptime const continue defer else enum errdefer ' +
                'error export extern fn for if inline noalias or orelse ' +
                'packed pub resume return struct suspend switch test ' +
                'threadlocal try union unreachable usingnamespace var ' +
                'volatile while',
            constants: 'true false null undefined',
            types:
                'bool f16 f32 f64 i8 i16 i32 i64 isize type u8 u16 u32 u64 ' +
                'usize void',
        }),
    ),
]

/** A file without colors. */
export const PlainText = 'text'

const getLanguage = (id: string) =>
    Languages.find(language => language.id === id)

export const getLanguageName = (id: string) =>
    getLanguage(id)?.name ?? 'Plain text'

/** What the first line can tell, if the name of the file says nothing. */
const FirstLines: [RegExp, string][] = [
    [/^#!.*\b(?:ba|da|k|z)?sh\b/, 'shell'],
    [/^#!.*\bpython/, 'python'],
    [/^#!.*\b(?:bun|deno|node)\b/, 'javascript'],
    [/^#!.*\bruby/, 'ruby'],
    [/^#!.*\bperl/, 'perl'],
    [/^<\?php/, 'php'],
    [/^\s*<(?:\?xml|!doctype|html)\b/i, 'html'],
    [/^diff --git /, 'diff'],
]

/** The language of a file, from its name or its first line. */
export function findLanguage(fileName: string, firstLine = '') {
    const name = fileName.toLowerCase()
    // Old logs, such as `server.log.2`
    if (/\.log\.\d+$/.test(name)) return 'log'

    const type = name.includes('.') && name.split('.').at(-1)!
    const language = Languages.find(({ types, files }) =>
        type ? types.includes(type) : files.includes(name),
    )
    return (
        language?.id ??
        FirstLines.find(([pattern]) => pattern.test(firstLine))?.[1] ??
        PlainText
    )
}

/** @returns Nothing for a file without colors. */
export function createLanguageHighlighter(id: string) {
    const language = getLanguage(id)
    return language && createHighlighter(language.create())
}
