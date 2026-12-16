import { describe, expect, test } from 'vitest'
import { cleanLinks } from './links'

describe('cleanLinks', () => {
    test.each([
        [
            'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=AbC_-&t=42',
            'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42',
        ],
        [
            'https://youtu.be/dQw4w9WgXcQ?si=AbCd_',
            'https://youtu.be/dQw4w9WgXcQ',
        ],
        [
            'https://open.spotify.com/intl-tr/track/1?si=abc',
            'https://open.spotify.com/intl-tr/track/1',
        ],
        [
            'https://x.com/user/status/1?s=46&t=xyz',
            'https://x.com/user/status/1',
        ],
        [
            'https://www.instagram.com/p/1/?igsh=abc==&img_index=2',
            'https://www.instagram.com/p/1/?img_index=2',
        ],
        [
            'https://example.com/?UTM_Source=a&id=5&fbclid=b#part',
            'https://example.com/?id=5#part',
        ],
    ])('cleans %s', (link, cleaned) => {
        expect(cleanLinks(link)).toBe(cleaned)
    })

    test.each([
        'https://example.com/?s=search&t=1&si=2',
        'https://notyoutube.com/?si=2',
        'https://example.com/path',
        'https://example.com/?',
        'https://cdn.discordapp.com/attachments/1/2/a.png?ex=1&is=2&hm=3&',
        'utm_source=a without a link',
        'no links at all?utm_source=a&b',
    ])('keeps %s', text => {
        expect(cleanLinks(text)).toBe(text)
    })

    test('keeps the text and Markdown around links', () => {
        expect(
            cleanLinks(
                'See https://a.com/?utm_source=x, (https://b.com/x_(y)?utm_id=1) and ||https://c.com/?gclid=1||.',
            ),
        ).toBe(
            'See https://a.com/, (https://b.com/x_(y)) and ||https://c.com/||.',
        )
        expect(
            cleanLinks(
                '[a](https://a.com?utm_id=1),[b](https://youtu.be/1?si=2&t=3) <https://b.com/?fbclid=1>',
            ),
        ).toBe(
            '[a](https://a.com),[b](https://youtu.be/1?t=3) <https://b.com/>',
        )
    })

    test('keeps links in code', () => {
        const code =
            '`https://a.com/?utm_id=1` ```\nhttps://a.com/?utm_id=1\n```'
        expect(cleanLinks(code)).toBe(code)
        expect(cleanLinks(`${code} https://a.com/?utm_id=1`)).toBe(
            `${code} https://a.com/`,
        )
    })

    test('reads the host behind credentials and ports', () => {
        expect(cleanLinks('https://x.com@example.com/?s=1')).toBe(
            'https://x.com@example.com/?s=1',
        )
        expect(cleanLinks('https://X.com:443/a?s=1')).toBe(
            'https://X.com:443/a',
        )
    })
})
