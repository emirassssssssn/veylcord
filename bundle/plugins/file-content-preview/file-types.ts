import { findLanguage, PlainText } from './languages'

/** Text files that aren't in Discord's own list, and have no colors. */
const MoreTypes = new Set(
    (
        'bak csv diz gitattributes gitignore hcl ics lrc lst m3u m3u8 nfo ' +
        'opml prisma pub rst sbv sln smali sol srt strings sub sum tf theme ' +
        'tsv txt url vcf vtt'
    ).split(' '),
)

/** Files that have a name, but no ending. */
const TextNames = new Set(
    (
        'authors brewfile changelog codeowners contributors copying ' +
        'dockerfile gemfile jenkinsfile license makefile notice podfile ' +
        'procfile rakefile readme todo vagrantfile version'
    ).split(' '),
)

/** Pictures, sounds, videos, and others that never have text. */
const OtherTypes = new Set(
    (
        '3gp 7z aab aac aar ai apk apks avi avif blend bmp br bz2 class dat ' +
        'db deb dex dll dmg doc docx eot epub exe fbx flac flv gif gz heic ' +
        'heif ico ipa iso jar jpeg jpg jxl m4a m4v mid midi mkv mov mp3 mp4 ' +
        'mpeg mpg msi obb odt oga ogg ogv opus otf pdf png ppt pptx psd pyc ' +
        'rar rpm so sqlite stl tar tgz tif tiff ttf wasm wav webm webp wma ' +
        'wmv woff woff2 xapk xls xlsx xz zip zst'
    ).split(' '),
)

const getType = (name: string) => {
    const lower = name.toLowerCase()
    return lower.slice(lower.lastIndexOf('.') + 1)
}

/** Reads the types that the user added, such as `.abc, xyz`. */
const parseTypes = (types: string) =>
    types
        .toLowerCase()
        .split(/[\s,;]+/)
        .map(type => type.replace(/^[.*]+/, ''))
        .filter(Boolean)

/**
 * @param isKnown Discord's own check, which only knows lowercase names.
 * @param moreTypes The types that the user added.
 */
export function isTextFile(
    name: string,
    isKnown: (name: string) => boolean,
    moreTypes = '',
) {
    if (!name) return false

    const type = getType(name)
    if (findLanguage(name) !== PlainText) return true
    if (!name.includes('.')) return TextNames.has(type)
    return (
        isKnown(name.toLowerCase()) ||
        MoreTypes.has(type) ||
        parseTypes(moreTypes).includes(type)
    )
}

/** If it makes sense to look into a file of an unknown type. */
export const canHaveText = (name: string, contentType?: string | null) =>
    !OtherTypes.has(getType(name)) &&
    !/^(audio|font|image|video)\//.test(contentType ?? '')

/** The name of a file from its address. */
export function getFileName(url: string) {
    const name = url.split(/[?#]/)[0]!.split('/').pop()!
    try {
        return decodeURIComponent(name)
    } catch {
        return name
    }
}
