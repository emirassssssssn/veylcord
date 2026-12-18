import { createValue } from './value'

/** What the settings page tells about files in chats. */
export interface Report {
    /** How many parts of Discord's chats the plugin has found. */
    parts: number
    /** The last file, and what became of it. */
    last?: string
}

export const report = createValue<Report>({ parts: 0 })

export const tell = (change: Partial<Report>) =>
    report.set({ ...report.get(), ...change })
