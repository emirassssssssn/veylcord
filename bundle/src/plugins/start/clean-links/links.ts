const TrackingParams = new Set([
    '_hsenc',
    '_hsmi',
    '_openstat',
    'dclid',
    'fbclid',
    'gbraid',
    'gclid',
    'gclsrc',
    'igsh',
    'igshid',
    'li_fat_id',
    'mc_cid',
    'mc_eid',
    'mkt_tok',
    'msclkid',
    'oly_anon_id',
    'oly_enc_id',
    'srsltid',
    'ttclid',
    'twclid',
    'vero_id',
    'wbraid',
    'yclid',
])

const TrackingPrefixes = ['utm_', 'mtm_']

/** Parameters with another meaning elsewhere, keyed by domain. */
const TrackingParamsByDomain: Record<string, string[]> = {
    'facebook.com': ['mibextid', 'rdid', 'share_url'],
    'reddit.com': ['rdt', 'share_id'],
    'spotify.com': ['si'],
    'tiktok.com': [
        '_r',
        '_t',
        'is_copy_url',
        'is_from_webapp',
        'sender_device',
    ],
    'twitter.com': ['ref_src', 'ref_url', 's', 't'],
    'x.com': ['ref_src', 'ref_url', 's', 't'],
    'youtu.be': ['feature', 'pp', 'si'],
    'youtube.com': ['feature', 'pp', 'si'],
}

/** Code blocks and inline code, captured to survive splitting. */
const CodeRegex = /(```[\s\S]*?```|`[^`\n]+`)/

/** Links with a query, up to the fragment or the surrounding Markdown. */
const LinkRegex = /(https?:\/\/[^\s<>[\]|*"'?#]+)\?([^\s<>[\]()|*"'#]+)/gi

/** Punctuation ending a sentence, not the link. */
const TrailingPunctuationRegex = /[.,:;!?~]+$/

/**
 * Removes tracking parameters from links in a message.
 *
 * Code keeps its links unchanged.
 */
export function cleanLinks(text: string): string {
    return text
        .split(CodeRegex)
        .map((part, index) =>
            // Odd parts are the captured code
            index % 2 ? part : part.replace(LinkRegex, cleanLink),
        )
        .join('')
}

function cleanLink(link: string, base: string, rawQuery: string) {
    const trailing = TrailingPunctuationRegex.exec(rawQuery)?.[0] ?? ''
    const params = rawQuery
        .slice(0, rawQuery.length - trailing.length)
        .split('&')

    const hostParams = trackingParamsOf(hostOf(base))
    const kept = params.filter(param => !isTracking(param, hostParams))

    if (kept.length === params.length) return link
    if (!kept.length) return base + trailing
    return `${base}?${kept.join('&')}${trailing}`
}

function isTracking(param: string, hostParams: string[]) {
    const name = param.split('=', 1)[0].toLowerCase()
    return (
        TrackingParams.has(name) ||
        hostParams.includes(name) ||
        TrackingPrefixes.some(prefix => name.startsWith(prefix))
    )
}

function hostOf(base: string) {
    const authority = base.split('/', 3)[2]
    return authority.split('@').pop()!.split(':', 1)[0].toLowerCase()
}

function trackingParamsOf(host: string): string[] {
    for (const domain in TrackingParamsByDomain)
        if (host === domain || host.endsWith(`.${domain}`))
            return TrackingParamsByDomain[domain]

    return []
}
