/**
 * Themes to start from.
 *
 * Each one shows another part of what themes can do, and says so in its comments.
 */

export const StartCode = `@theme {
    name: "My theme";
    base: dark;
}

palette {
    background: #16181d;
    accent: #5865f2;
}
`

const Evergreen = `// Three colors are enough for a whole theme.
// Everything in Discord gets a color that fits to them.
@theme {
    name: "Evergreen";
    author: "Better Themes";
    description: "Deep green, made from a palette";
    base: dark;
}

$leaf: #4fb286;

palette {
    background: #10201b;
    text: #d7e8df;
    accent: $leaf;
}

// Single colors can still be something else.
// own() is the color that the palette made.
colors {
    TEXT_LINK: lighten($leaf, 10%);
    MENTION_FOREGROUND: lighten($leaf, 20%);
    MENTION_BACKGROUND: alpha($leaf, 20%);
    BORDER_SUBTLE: alpha($leaf, 18%);
    ICON_STATUS_*: saturate(own(), 10%);
}
`

const Terminal = `// Shows what fonts, corners, and raw colors can do.
@theme {
    name: "Terminal";
    author: "Better Themes";
    description: "Green letters on black, without round corners";
    base: onyx;
}

$green: #39ff88;

palette {
    background: #030604;
    text: #b9f5cf;
    accent: $green;
}

colors {
    TEXT_STRONG: $green;
    TEXT_LINK: #7dd3fc;
    BORDER_*: alpha($green, 22%);
    BACKGROUND_SURFACE_HIGH: #07100a;
    CARD_BACKGROUND_DEFAULT: #07100a;
}

corners {
    // Every corner, apart from circles
    *: 2;
}

text {
    family: monospace;
    code-family: monospace;
    scale: 94%;
    "heading-*" {
        uppercase: true;
        letter-spacing: 1;
    }
}

icons {
    // Only icons that Discord paints, so pictures stay as they are
    *: $green;
}

layout {
    shadows: off;
}
`

const Paper = `// A light theme with another font.
@theme {
    name: "Paper";
    author: "Better Themes";
    description: "Like a book, with warm paper and ink";
    base: light;
}

$ink: #3b3129;
$paper: #f6efe1;

palette {
    background: $paper;
    text: $ink;
    accent: #a4552f;
}

colors {
    TEXT_LINK: #8a3f1d;
    BORDER_SUBTLE: alpha($ink, 14%);
    BACKGROUND_CODE: darken($paper, 4%);
}

text {
    family: serif;
    scale: 104%;
    "text-*" {
        line-height: own() * 1.06;
    }
}

corners {
    md: 8;
    lg: 10;
    xl: 14;
}

layout {
    shadows: off;
}
`

const Bubblegum = `// Shows how to change icons, one by one or many at once.
@theme {
    name: "Bubblegum";
    author: "Better Themes";
    description: "Pink, round, and with icons in many colors";
    base: dark;
}

$pink: #ff7ac6;
$blue: #7ad7ff;

palette {
    background: #24162b;
    text: #f7e6f5;
    accent: $pink;
}

corners {
    sm: 12;
    md: 18;
    lg: 24;
    xl: 32;
}

icons {
    // The more exact name wins, wherever it is
    *: mix($pink, own(), 45%);
    *Voice*: $blue;
    *Microphone*: $blue;
    BellIcon: #ffd166;
    SettingsIcon: #c3a6ff;
    StarIcon {
        color: #ffd166;
        scale: 110%;
        rotate: 12;
    }
}
`

const Compact = `// Has no colors at all, so it goes with any theme of Discord or Veylcord.
@theme {
    name: "Compact";
    author: "Better Themes";
    description: "Smaller text and less space, for more on the screen";
}

text {
    scale: 92%;
}

layout {
    spacing: 80%;
}

corners {
    xl: 16;
    xxl: 20;
}
`

/** In the order that they are shown in. */
export const Examples: readonly { name: string; code: string; about: string }[] =
    [
        {
            name: 'Evergreen',
            about: 'Colors from a palette of three',
            code: Evergreen,
        },
        {
            name: 'Terminal',
            about: 'Another font, sharp corners, and green icons',
            code: Terminal,
        },
        {
            name: 'Paper',
            about: 'A light theme that looks like a book',
            code: Paper,
        },
        {
            name: 'Bubblegum',
            about: 'Round, with icons in many colors',
            code: Bubblegum,
        },
        {
            name: 'Compact',
            about: 'Only sizes and spaces, with the colors you have',
            code: Compact,
        },
    ]
