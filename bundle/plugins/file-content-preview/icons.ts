/** The icons of a file, on a square of 24. */
export const Icons = {
    /** `<>` */
    language: 'M8.5 6.5 3 12l5.5 5.5M15.5 6.5 21 12l-5.5 5.5',
    open: 'M14 10l6-6M14.5 4H20v5.5M10 14l-6 6M9.5 20H4v-5.5',
    close: 'M20 4l-6 6M14 4.5V10h5.5M4 20l6-6M10 19.5V14H4.5',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
}

export type FileIcon = keyof typeof Icons

export const IconSize = 24
