import { crc32, deflateRawSync } from 'zlib'

export interface ZipEntry {
    name: string
    data: Uint8Array
}

const LocalHeaderSignature = 0x04034b50
const CentralHeaderSignature = 0x02014b50
const EndSignature = 0x06054b50

const Version = 20
const Utf8Names = 0x0800
const Deflate = 8
/** 1980-01-01, the earliest date. Constant, so equal files give equal archives. */
const DosDate = 0x0021

/** Creates a ZIP archive. */
export function createZip(entries: ZipEntry[]): Buffer {
    const files: Buffer[] = []
    const directory: Buffer[] = []
    let offset = 0

    for (const { name, data } of entries) {
        const encodedName = Buffer.from(name, 'utf8')
        const compressed = deflateRawSync(data, { level: 9 })

        // Shared by the local and the central header
        const fields = Buffer.alloc(26)
        fields.writeUInt16LE(Version, 0)
        fields.writeUInt16LE(Utf8Names, 2)
        fields.writeUInt16LE(Deflate, 4)
        fields.writeUInt16LE(0, 6)
        fields.writeUInt16LE(DosDate, 8)
        fields.writeUInt32LE(crc32(data), 10)
        fields.writeUInt32LE(compressed.length, 14)
        fields.writeUInt32LE(data.length, 18)
        fields.writeUInt16LE(encodedName.length, 22)

        const file = Buffer.concat([
            uint32(LocalHeaderSignature),
            fields,
            encodedName,
            compressed,
        ])

        const attributes = Buffer.alloc(14)
        attributes.writeUInt32LE(offset, 10)

        directory.push(
            uint32(CentralHeaderSignature),
            uint16(Version),
            fields,
            attributes,
            encodedName,
        )

        files.push(file)
        offset += file.length
    }

    const directorySize = directory.reduce(
        (size, part) => size + part.length,
        0,
    )

    const end = Buffer.alloc(18)
    end.writeUInt16LE(entries.length, 4)
    end.writeUInt16LE(entries.length, 6)
    end.writeUInt32LE(directorySize, 8)
    end.writeUInt32LE(offset, 12)

    return Buffer.concat([...files, ...directory, uint32(EndSignature), end])
}

function uint16(value: number) {
    const buffer = Buffer.alloc(2)
    buffer.writeUInt16LE(value)
    return buffer
}

function uint32(value: number) {
    const buffer = Buffer.alloc(4)
    buffer.writeUInt32LE(value)
    return buffer
}
