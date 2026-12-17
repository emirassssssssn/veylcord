(function (api) {
"use strict";
var exports = {};
function require(id) { return api[id](); }
Object.defineProperty(exports, "default", {
    enumerable: true,
    get: function() {
        return file_content_preview_default;
    }
});
function _finders() {
    var data = require("@veylcord/discord/utils/modules/finders");
    _finders = function() {
        return data;
    };
    return data;
}
function _patcher() {
    var data = require("@veylcord/patcher");
    _patcher = function() {
        return data;
    };
    return data;
}
function _reactnative() {
    var data = require("react-native");
    _reactnative = function() {
        return data;
    };
    return data;
}
function _jsxruntime() {
    var data = require("@veylcord/react/jsx-runtime");
    _jsxruntime = function() {
        return data;
    };
    return data;
}
function _TableRowAssetIcon() {
    var data = require("@veylcord/components/TableRowAssetIcon");
    _TableRowAssetIcon = function() {
        return data;
    };
    return data;
}
function _actions() {
    var data = require("@veylcord/discord/actions");
    _actions = function() {
        return data;
    };
    return data;
}
function _design() {
    var data = require("@veylcord/discord/design");
    _design = function() {
        return data;
    };
    return data;
}
function _reactnativeclipboard() {
    var data = require("@veylcord/externals/react-native-clipboard");
    _reactnativeclipboard = function() {
        return data;
    };
    return data;
}
function _jsxruntime1() {
    var data = require("react/jsx-runtime");
    _jsxruntime1 = function() {
        return data;
    };
    return data;
}
function _react() {
    var data = require("react");
    _react = function() {
        return data;
    };
    return data;
}
function _tokens() {
    var data = require("@veylcord/discord/common/tokens");
    _tokens = function() {
        return data;
    };
    return data;
}
function _finders1() {
    var data = require("@veylcord/modules/finders");
    _finders1 = function() {
        return data;
    };
    return data;
}
function _filters() {
    var data = require("@veylcord/modules/finders/filters");
    _filters = function() {
        return data;
    };
    return data;
}
function _SearchInput() {
    var data = require("@veylcord/components/SearchInput");
    _SearchInput = function() {
        return data;
    };
    return data;
}
function _assets() {
    var data = require("@veylcord/assets");
    _assets = function() {
        return data;
    };
    return data;
}
function _flux() {
    var data = require("@veylcord/discord/flux");
    _flux = function() {
        return data;
    };
    return data;
}
function _native() {
    var data = require("@veylcord/discord/native");
    _native = function() {
        return data;
    };
    return data;
}
function _Page() {
    var data = require("@veylcord/components/Page");
    _Page = function() {
        return data;
    };
    return data;
}
function _assert_this_initialized(self) {
    if (self === void 0) throw new ReferenceError("this hasn't been initialised - super() hasn't been called");
    return self;
}
function _call_super(_this, derived, args) {
    derived = _get_prototype_of(derived);
    return _possible_constructor_return(_this, _is_native_reflect_construct() ? Reflect.construct(derived, args || [], _get_prototype_of(_this).constructor) : derived.apply(_this, args));
}
function _class_call_check(instance, Constructor) {
    if (!(instance instanceof Constructor)) throw new TypeError("Cannot call a class as a function");
}
function _defineProperties(target, props) {
    for(var i = 0; i < props.length; i++){
        var descriptor = props[i];
        descriptor.enumerable = descriptor.enumerable || false;
        descriptor.configurable = true;
        if ("value" in descriptor) descriptor.writable = true;
        Object.defineProperty(target, descriptor.key, descriptor);
    }
}
function _create_class(Constructor, protoProps, staticProps) {
    if (protoProps) _defineProperties(Constructor.prototype, protoProps);
    if (staticProps) _defineProperties(Constructor, staticProps);
    return Constructor;
}
function _define_property(obj, key, value) {
    if (key in obj) {
        Object.defineProperty(obj, key, {
            value: value,
            enumerable: true,
            configurable: true,
            writable: true
        });
    } else obj[key] = value;
    return obj;
}
function _get_prototype_of(o) {
    _get_prototype_of = Object.setPrototypeOf ? Object.getPrototypeOf : function getPrototypeOf(o) {
        return o.__proto__ || Object.getPrototypeOf(o);
    };
    return _get_prototype_of(o);
}
function _inherits(subClass, superClass) {
    if (typeof superClass !== "function" && superClass !== null) {
        throw new TypeError("Super expression must either be null or a function");
    }
    subClass.prototype = Object.create(superClass && superClass.prototype, {
        constructor: {
            value: subClass,
            writable: true,
            configurable: true
        }
    });
    if (superClass) _set_prototype_of(subClass, superClass);
}
function _is_native_reflect_construct() {
    try {
        var result = !Boolean.prototype.valueOf.call(Reflect.construct(Boolean, [], function() {}));
    } catch (_) {}
    return (_is_native_reflect_construct = function() {
        return !!result;
    })();
}
function _possible_constructor_return(self, call) {
    if (call && (_type_of(call) === "object" || typeof call === "function")) return call;
    return _assert_this_initialized(self);
}
function _set_prototype_of(o, p) {
    _set_prototype_of = Object.setPrototypeOf || function setPrototypeOf(o, p) {
        o.__proto__ = p;
        return o;
    };
    return _set_prototype_of(o, p);
}
function _type_of(obj) {
    "@swc/helpers - typeof";
    return obj && typeof Symbol !== "undefined" && obj.constructor === Symbol ? "symbol" : typeof obj;
}
var _class;
//#region ../../myscripts/file-content-preview/copy.ts
/** Android stops apps that copy much more than this. In characters. */ var MaxLength$1 = 2e5;
var TooLong = "This is too long to copy. Select fewer lines.";
var showToast = function showToast(text) {
    return _actions().ToastActionCreators.open("FILE_CONTENT_PREVIEW", {
        text
    });
};
/** Copies lines, and tells if it worked. */ function copyLines(lines) {
    if (lines.reduce(function(sum, line) {
        return sum + line.length + 1;
    }, 0) > MaxLength$1) {
        showToast(TooLong);
        return false;
    }
    _reactnativeclipboard().Clipboard.setString(lines.join("\n"));
    showToast("Copied");
    return true;
}
/** Copies the whole file, also if the end isn't downloaded yet. */ async function copyFile(reader) {
    if ((reader.getState().size ?? 0) > MaxLength$1 * 3) {
        showToast(TooLong);
        return;
    }
    await reader.readAll();
    var { status, lines } = reader.getState();
    if (status === "done") copyLines(lines);
    else if (status === "full") showToast(TooLong);
    else if (status === "failed") showToast("The file couldn't be loaded.");
    else if (status === "not-text") showToast("This isn't a text file.");
}
//#endregion
//#region ../../myscripts/file-content-preview/decode.ts
/**
* Letters of the old Turkish encoding that have another number in Unicode.
* Most others are the same, also in the one for Western Europe.
*/ var Windows1254 = new Map([
    ...[
        8364,
        129,
        8218,
        402,
        8222,
        8230,
        8224,
        8225,
        710,
        8240,
        352,
        8249,
        338,
        141,
        142,
        143,
        144,
        8216,
        8217,
        8220,
        8221,
        8226,
        8211,
        8212,
        732,
        8482,
        353,
        8250,
        339,
        157,
        158,
        376
    ].map(function(code, i) {
        return [
            128 + i,
            code
        ];
    }),
    [
        208,
        286
    ],
    [
        221,
        304
    ],
    [
        222,
        350
    ],
    [
        240,
        287
    ],
    [
        253,
        305
    ],
    [
        254,
        351
    ]
]);
/** What stands for a broken letter. */ var Unknown = 65533;
/** How much of a file decides if it has text. Git does the same. */ var SampleSize$1 = 8e3;
/** A function can't take much more at once. */ var MaxCodes = 4096;
/** Collects letters, as adding them to a text one by one is slow. */ function createText() {
    var text = "";
    var codes = [];
    var flush = function flush() {
        text += String.fromCharCode.apply(null, codes);
        codes = [];
    };
    return {
        add (code) {
            if (codes.push(code) >= MaxCodes) flush();
        },
        /** Much faster for many letters, if each byte is one. */ addBytes (bytes) {
            if (bytes.length < 64) {
                for (var byte of bytes)this.add(byte);
                return;
            }
            flush();
            for(var at = 0; at < bytes.length; at += MaxCodes)text += String.fromCharCode.apply(null, bytes.subarray(at, at + MaxCodes));
        },
        finish () {
            flush();
            return text;
        }
    };
}
/** Length of a letter in UTF-8 by its first byte. 0 if none starts with it. */ function getLetterSize(byte) {
    if (byte < 128) return 1;
    if (byte < 194 || byte > 244) return 0;
    if (byte < 224) return 2;
    return byte < 240 ? 3 : 4;
}
/** The smallest number for each length. Shorter forms aren't allowed. */ var Smallest = [
    0,
    0,
    128,
    2048,
    65536
];
function decodeUtf8(bytes, isLast) {
    var text = createText();
    var broken = 0;
    /** Letters that are longer than one byte. */ var long = 0;
    var at = 0;
    while(at < bytes.length){
        var first = bytes[at];
        var size = getLetterSize(first);
        if (size === 1) {
            var start = at;
            while(at < bytes.length && bytes[at] < 128)at++;
            text.addBytes(bytes.subarray(start, at));
            continue;
        }
        var code = first & 255 >> size + 1;
        var used = 1;
        while(used < size && ((bytes[at + used] ?? 0) & 192) === 128)code = code << 6 | bytes[at + used++] & 63;
        if (!isLast && size && used < size && at + used === bytes.length) break;
        if (!(size > 0 && used === size && code >= Smallest[size] && code <= 1114111 && (code < 55296 || code > 57343))) {
            broken++;
            text.add(Unknown);
            at++;
            continue;
        }
        long++;
        at += size;
        if (code < 65536) text.add(code);
        else {
            text.add(55232 + (code >> 10));
            text.add(56320 + (code & 1023));
        }
    }
    return {
        text: text.finish(),
        used: at,
        broken,
        long
    };
}
function decodeUtf16(bytes, isBigEndian) {
    var text = createText();
    var used = bytes.length & -2;
    for(var at = 0; at < used; at += 2)text.add(isBigEndian ? bytes[at] << 8 | bytes[at + 1] : bytes[at + 1] << 8 | bytes[at]);
    return {
        text: text.finish(),
        used
    };
}
function decodeWindows(bytes) {
    var text = createText();
    for (var byte of bytes)text.add(byte < 128 ? byte : Windows1254.get(byte) ?? byte);
    return text.finish();
}
/** The mark that some programs put at the start of a file. */ function readMark([a, b, c]) {
    if (a === 239 && b === 187 && c === 191) return [
        "UTF-8",
        3
    ];
    if (a === 255 && b === 254) return [
        "UTF-16 LE",
        2
    ];
    if (a === 254 && b === 255) return [
        "UTF-16 BE",
        2
    ];
}
/** Turns a file into text, part by part. */ function createDecoder() {
    var encoding;
    /** It can't be another one than `encoding`. */ var isSure = false;
    /** The start of a letter that goes on in the next part. */ var rest = /* @__PURE__ */ new Uint8Array(0);
    function join(bytes) {
        if (!rest.length) return bytes;
        var all = new Uint8Array(rest.length + bytes.length);
        all.set(rest);
        all.set(bytes, rest.length);
        return all;
    }
    return {
        getEncoding: function getEncoding() {
            return encoding ?? "UTF-8";
        },
        /** @returns Nothing if the file has something else than text. */ decode (part, isLast) {
            var bytes = join(part);
            if (!encoding) {
                var mark = readMark(bytes);
                if (mark) {
                    encoding = mark[0];
                    isSure = true;
                    bytes = bytes.subarray(mark[1]);
                } else if (bytes.subarray(0, SampleSize$1).indexOf(0) >= 0) return;
                encoding ??= "UTF-8";
            }
            if (encoding === "Windows-1254") return decodeWindows(bytes);
            if (encoding !== "UTF-8") {
                var { text, used } = decodeUtf16(bytes, encoding === "UTF-16 BE");
                rest = bytes.slice(used);
                return text;
            }
            var { text: text1, used: used1, broken, long } = decodeUtf8(bytes, isLast);
            if (!isSure && broken > long) {
                encoding = "Windows-1254";
                rest = /* @__PURE__ */ new Uint8Array(0);
                return decodeWindows(bytes);
            }
            isSure ||= long > 0;
            rest = bytes.slice(used1);
            return text1;
        }
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/reader.ts
/** The first part is small, so that the text is there soon. */ var FirstSize = 65536;
var NextSize = 262144;
var Limits = {
    bytes: 4194304,
    lines: 1e5
};
var Escape = "\\u001b";
/** Characters that aren't letters. Tabs and the ends of lines can stay. */ var Hidden = "\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\u2028\\u2029";
/** Colors in logs of terminals. */ var Colors = new RegExp(`${Escape}\\[[0-9;?]*[A-Za-z]`, "g");
var UnfinishedColor = new RegExp(`${Escape}(\\[[0-9;?]*)?$`);
var Controls = new RegExp(`[${Hidden}]`, "g");
var LineEnd = /\r\n|\n|\r/;
/** What the errors of Discord's server mean. */ var Problems = {
    403: "The link to this file is too old. Open the chat again, and try once more.",
    404: "This file is not on Discord anymore."
};
/** Adds text to lines, also if it ends in the middle of one. */ function createLines() {
    var lines = [
        ""
    ];
    var held = "";
    var endsWithReturn = false;
    return {
        lines,
        add (text, isLast) {
            var next = held + text;
            held = "";
            if (endsWithReturn && next.startsWith("\n")) next = next.slice(1);
            if (text) endsWithReturn = text.endsWith("\r");
            var unfinished = isLast ? null : UnfinishedColor.exec(next);
            if (unfinished) {
                held = unfinished[0];
                next = next.slice(0, unfinished.index);
            }
            var added = next.replace(Colors, "").replace(Controls, "�").split(LineEnd);
            lines[lines.length - 1] += added[0];
            for(var i = 1; i < added.length; i++)lines.push(added[i]);
            if (isLast && lines.length > 1 && !lines.at(-1)) lines.pop();
        }
    };
}
/**
* Downloads a file from Discord, and turns it into lines.
*
* @param firstSize The size of the first part, in bytes.
*/ function createReader(url, firstSize = FirstSize) {
    var listeners = /* @__PURE__ */ new Set();
    var controller = new AbortController();
    var decoder = createDecoder();
    var { lines, add } = createLines();
    var state = {
        status: "waiting",
        lines,
        encoding: "UTF-8"
    };
    /** In bytes. */ var position = 0;
    var reading;
    function setState(change) {
        if (controller.signal.aborted) return;
        state = {
            ...state,
            problem: void 0,
            ...change
        };
        for (var listener of [
            ...listeners
        ])listener();
    }
    var fail = function fail(problem) {
        return setState({
            status: "failed",
            problem
        });
    };
    /** @returns Nothing if Discord's server doesn't send the file. */ async function download() {
        var length = position ? NextSize : firstSize;
        var response = await fetch(url, {
            headers: {
                Range: `bytes=${position}-${position + length - 1}`
            },
            signal: controller.signal
        });
        if (response.status === 416) return {
            bytes: /* @__PURE__ */ new Uint8Array(0),
            isLast: true,
            size: position
        };
        if (!response.ok) {
            var { status } = response;
            fail(Problems[status] ?? `Discord answered with error ${status}.`);
            return;
        }
        var bytes = new Uint8Array(await response.arrayBuffer());
        if (response.status !== 206) return {
            bytes: bytes.subarray(position, Limits.bytes),
            isLast: bytes.length <= Limits.bytes,
            size: bytes.length
        };
        var end = position + bytes.length;
        var total = /\/(\d+)$/.exec(response.headers.get("content-range") ?? "");
        if (!total) return {
            bytes,
            isLast: bytes.length < length
        };
        var size = Number(total[1]);
        return {
            bytes,
            isLast: !bytes.length || end >= size,
            size
        };
    }
    async function read() {
        setState({
            status: "loading"
        });
        try {
            var part = await download();
            if (controller.signal.aborted || !part) return;
            var { bytes, isLast, size } = part;
            var text = decoder.decode(bytes, isLast);
            if (text === void 0) {
                setState({
                    status: "not-text",
                    size
                });
                return;
            }
            position += bytes.length;
            add(text, isLast);
            var isFull = position >= Limits.bytes || lines.length >= Limits.lines;
            setState({
                status: isLast ? "done" : isFull ? "full" : "waiting",
                size: size ?? (isLast ? position : void 0),
                encoding: decoder.getEncoding()
            });
        } catch  {
            fail("Check your internet connection.");
        }
    }
    var canRead = function canRead() {
        return !controller.signal.aborted && (state.status === "waiting" || state.status === "failed");
    };
    function readMore() {
        if (reading) return reading;
        if (!canRead()) return Promise.resolve();
        reading = read().finally(function() {
            reading = void 0;
        });
        return reading;
    }
    return {
        getState: function getState() {
            return state;
        },
        subscribe (listener) {
            listeners.add(listener);
            return function() {
                listeners.delete(listener);
            };
        },
        readMore,
        async readAll () {
            do await readMore();
            while (state.status === "waiting" && canRead());
        },
        close: function close() {
            return controller.abort();
        }
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/CardMenu.tsx
var SheetKey = "FILE_CONTENT_PREVIEW_MENU";
/** The menu of a file in a chat. */ var openCardMenu = function openCardMenu(props) {
    return _actions().ActionSheetActionCreators.openLazy(Promise.resolve({
        default: CardMenu
    }), SheetKey, props);
};
function CardMenu({ url, fileName, onOpen, onChooseLanguage, onOpenInBrowser }) {
    var rows = [
        [
            "Open the whole file",
            "MaximizeIcon",
            onOpen
        ],
        [
            "Copy everything",
            "CopyIcon",
            function() {
                return void copyFile(createReader(url));
            }
        ],
        [
            "Change language",
            "TextWithIcon",
            onChooseLanguage
        ],
        [
            "Open in browser",
            "LinkExternalMediumIcon",
            onOpenInBrowser
        ]
    ];
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.ActionSheet, {
        header: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.BottomSheetTitleHeader, {
            title: fileName
        }),
        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Stack, {
            spacing: 16,
            style: {
                paddingVertical: 16
            },
            children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRowGroup, {
                hasIcons: true,
                children: rows.map(function([label, icon, press]) {
                    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRow, {
                        icon: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_TableRowAssetIcon().default, {
                            name: icon
                        }),
                        label,
                        onPress: function onPress() {
                            _actions().ActionSheetActionCreators.hideActionSheet();
                            press();
                        }
                    }, label);
                })
            })
        })
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/pieces.ts
/**
* Cuts a row into parts, where the color of the text or its background changes.
*
* @param start Where the row starts in its line.
* @param spans The colors of the line, with places that count from its start.
* @param marks The matches of the search, with places that count from the row.
*/ function getPieces(start, length, spans, marks = []) {
    var pieces = [];
    var t = 0;
    var m = 0;
    while(spans[t] && spans[t].end <= start)t++;
    for(var at = 0; at < length;){
        var span = spans[t];
        var mark = marks[m];
        var hasColor = !!span && span.start - start <= at;
        var isMarked = !!mark && mark.start <= at;
        var end = Math.min(length, span ? (hasColor ? span.end : span.start) - start : length, mark ? isMarked ? mark.end : mark.start : length);
        pieces.push({
            start: at,
            end,
            kind: hasColor ? span.kind : void 0,
            mark: isMarked ? mark : void 0
        });
        at = end;
        if (hasColor && span.end - start <= at) t++;
        if (isMarked && mark.end <= at) m++;
    }
    return pieces;
}
//#endregion
//#region ../../myscripts/file-content-preview/rows.ts
var createRows = function createRows() {
    return {
        lines: [],
        starts: [],
        widest: 0,
        done: {
            lines: 0,
            end: 0
        }
    };
};
var TabSize = 4;
/** Tabs and letters that can be wider, such as those of Asia and emoji. */ var Special = /[\t\u0900-\uffff]/;
var LowSurrogate = function LowSurrogate(code) {
    return code >= 56320 && code <= 57343;
};
/** How many normal letters have the same width. */ function getWidth(code) {
    if (code === 9) return TabSize;
    if (code >= 55296 && code <= 57343) return 1;
    return code >= 2304 && !(code >= 8208 && code <= 8231 || code === 8364) ? 2 : 1;
}
/** Where the row ends that starts at `start`, and its width. */ function getRowEnd(line, start, columns, isPlain) {
    var { length } = line;
    var end = Math.min(length, start + columns);
    var width = end - start;
    if (!isPlain) {
        width = 0;
        for(end = start; end < length; end++){
            var next = width + getWidth(line.charCodeAt(end));
            if (next > columns && end > start) break;
            width = next;
        }
        if (end < length && end - start > 1 && LowSurrogate(line.charCodeAt(end))) end--;
    }
    if (end === length) return [
        end,
        width
    ];
    var first = start + Math.floor((end - start) * .6);
    for(var at = end; at > first; at--)if (line.charCodeAt(at - 1) === 32) return [
        at,
        width
    ];
    return [
        end,
        width
    ];
}
/**
* Adds the rows of new lines. Does nothing if there are none.
*
* The last line of before can be longer now, so it's done again from its last
* row on.
*/ function addRows(rows, lines, columns) {
    var done = {
        lines: lines.length,
        end: lines.at(-1).length
    };
    if (done.lines === rows.done.lines && done.end === rows.done.end) return;
    rows.done = done;
    var line = rows.lines.pop() ?? 0;
    var start = rows.starts.pop() ?? 0;
    for(; line < lines.length; line++, start = 0){
        var text = lines[line];
        var isPlain = !Special.test(text);
        do {
            var [end, width] = getRowEnd(text, start, columns, isPlain);
            rows.lines.push(line);
            rows.starts.push(start);
            rows.widest = Math.max(rows.widest, width);
            start = end;
        }while (start < text.length);
    }
}
/** The row with a place in a line. */ function findRow({ lines, starts }, line, at = 0) {
    var low = 0;
    var high = lines.length - 1;
    while(low < high){
        var middle = Math.ceil((low + high) / 2);
        if (lines[middle] > line || lines[middle] === line && starts[middle] > at) high = middle - 1;
        else low = middle;
    }
    return low;
}
/** A tab has no fixed size in a text, so it becomes spaces on the screen. */ var showTabs = function showTabs(text) {
    return text.replaceAll("	", " ".repeat(TabSize));
};
/** How much room a part of a line needs. */ function getTextWidth(line, start, end) {
    var width = 0;
    for(var at = start; at < end; at++)width += getWidth(line.charCodeAt(at));
    return width;
}
//#endregion
//#region ../../myscripts/file-content-preview/card-layout.ts
/** All sizes are the ones of computers, where a letter has a size of 14. */ var Sizes = {
    corner: 8,
    /** The space around the text. */ padding: 18,
    /** The bar with the name. */ footer: 60,
    footerPadding: 14,
    name: 14,
    about: 12,
    icon: 20,
    scrollbar: 6,
    /** The space around the scrollbar. */ scrollbarMargin: 3,
    minScrollbar: 24,
    /** The space between two files. */ gap: 8
};
/** From the left to the right. */ var CardButtons = [
    "language",
    "open",
    "more"
];
var ButtonMargin = 6;
/** Discord's font for code has the same width for all letters. */ var LetterWidth = .6;
/** Short files have empty space below, as on computers. */ var Rows = {
    min: 6,
    max: 12
};
/** A message with more than one file needs a lot of room. */ var SmallRows = {
    min: 3,
    max: 6
};
/** About how wide the letters of names are. */ function getNameWidth(text) {
    var width = 0;
    for (var letter of text)width += /[ijl.,'|!:;]/.test(letter) ? .27 : /[mwMW@%]/.test(letter) ? .85 : /[A-Z\d]/.test(letter) || letter > "Ѐ" ? .68 : .54;
    return width * Sizes.name;
}
/** Long names lose letters in the middle, as the ending tells the most. */ function shortenName(name, width) {
    if (getNameWidth(name) <= width) return name;
    var letters = [
        ...name
    ];
    var end = letters.slice(-8).join("");
    var size = letters.length - 8;
    while(size > 1 && getNameWidth(`${letters.slice(0, size).join("")}...${end}`) > width)size--;
    return `${letters.slice(0, Math.max(1, size)).join("")}...${end}`;
}
function layOutText({ lines, part, highlight }, maxRows, columns, wraps, letterWidth, rowHeight) {
    var shown = lines.slice(0, maxRows);
    var rows = createRows();
    if (wraps) addRows(rows, shown, columns);
    else shown.forEach(function(_, line) {
        rows.lines.push(line);
        rows.starts.push(0);
    });
    var count = Math.min(maxRows, rows.lines.length);
    var lastLine = rows.lines[count - 1] ?? 0;
    return {
        /** The part of the file that is in the picture. */ shownPart: part >= 1 && count === rows.lines.length && lastLine >= lines.length - 1 ? 1 : Math.min(.95, (lastLine + 1) / lines.length * part),
        rows: Array.from({
            length: count
        }, function(_, index) {
            var line = rows.lines[index];
            var start = rows.starts[index];
            var text = lines[line];
            var end = rows.lines[index + 1] === line ? rows.starts[index + 1] : wraps ? text.length : Math.min(text.length, columns);
            var words = [];
            var spans = highlight?.(lines, line) ?? [];
            for (var piece of getPieces(start, end - start, spans)){
                var from = start + piece.start;
                var _$part = text.slice(from, start + piece.end);
                for (var { 0: word, index: _$index } of _$part.matchAll(/\S+/g))words.push({
                    x: Sizes.padding + getTextWidth(text, start, from + _$index) * letterWidth,
                    text: word,
                    kind: piece.kind
                });
            }
            return {
                y: Sizes.padding + (index + .72) * rowHeight,
                words
            };
        })
    };
}
function layOutCard(files, width, textSize, wraps) {
    var letterWidth = textSize * LetterWidth;
    var rowHeight = Math.round(textSize * 1.125);
    var columns = Math.max(8, Math.floor((width - Sizes.padding * 2 - Sizes.scrollbarMargin) / letterWidth));
    var limits = files.length > 1 ? SmallRows : Rows;
    var buttons = CardButtons.length * 36 + ButtonMargin;
    var y = 0;
    var boxes = files.map(function(file) {
        var { rows, shownPart } = layOutText(file, limits.max, columns, wraps, letterWidth, rowHeight);
        var textHeight = Sizes.padding * 2 + Math.max(limits.min, rows.length) * rowHeight;
        var room = textHeight - Sizes.scrollbarMargin * 2;
        var box = {
            y,
            height: textHeight + Sizes.footer,
            textHeight,
            rows,
            scrollbar: {
                y: Sizes.scrollbarMargin,
                height: Math.max(Sizes.minScrollbar, room * shownPart)
            },
            name: shortenName(file.name, width - Sizes.footerPadding - buttons - 8),
            about: file.about
        };
        y += box.height + Sizes.gap;
        return box;
    });
    return {
        width,
        height: y - Sizes.gap,
        textSize,
        boxes
    };
}
/** Where the icon of a button starts. */ var getButtonPlace = function getButtonPlace({ width }, { textHeight }, index) {
    return {
        x: width - ButtonMargin - (CardButtons.length - index) * 36 + (36 - Sizes.icon) / 2,
        y: textHeight + (Sizes.footer - Sizes.icon) / 2
    };
};
/** The file and the button at a place. Everything else opens the file. */ function findButton({ width, boxes }, x, y) {
    var index = Math.max(0, boxes.findLastIndex(function(box) {
        return y >= box.y;
    }));
    var box = boxes[index];
    var isInBar = y >= box.y + box.textHeight && y <= box.y + box.height;
    var fromLeft = x - (width - ButtonMargin - CardButtons.length * 36);
    var button = CardButtons[Math.floor(fromLeft / 36)];
    return {
        index,
        button: isInBar && fromLeft >= 0 && button || "open"
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/icons.ts
/** The icons of a file, on a square of 24. */ var Icons = {
    /** `<>` */ language: "M8.5 6.5 3 12l5.5 5.5M15.5 6.5 21 12l-5.5 5.5",
    open: "M14 10l6-6M14.5 4H20v5.5M10 14l-6 6M9.5 20H4v-5.5",
    close: "M20 4l-6 6M14 4.5V10h5.5M4 20l6-6M10 19.5V14H4.5",
    more: "M5 12h.01M12 12h.01M19 12h.01"
};
//#endregion
//#region ../../myscripts/file-content-preview/styles.ts
/** The same in all themes of Discord. */ var ScrollbarColor = "#595a63";
/** Discord's own fonts. */ var Fonts = {
    code: "ggmono-Normal",
    name: "ggsans-Medium",
    size: "ggsans-Normal"
};
/** Follows the theme of Discord. */ function createSheet() {
    var { colors } = _tokens().Tokens.default;
    return _design().Design.createStyles({
        page: {
            flex: 1,
            backgroundColor: colors.BACKGROUND_BASE_LOW
        },
        center: {
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            padding: 24
        },
        centerText: {
            textAlign: "center"
        },
        topBar: {
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderColor: colors.BORDER_SUBTLE
        },
        area: {
            flex: 1,
            overflow: "hidden",
            backgroundColor: colors.BACKGROUND_BASE_LOWEST
        },
        scrollbarArea: {
            position: "absolute",
            top: 0,
            right: 2,
            bottom: 0
        },
        scrollbar: {
            flex: 1,
            width: 6,
            alignSelf: "flex-end",
            borderRadius: 3,
            backgroundColor: ScrollbarColor
        },
        bottomBar: {
            borderTopWidth: 1,
            borderColor: colors.BORDER_SUBTLE,
            backgroundColor: colors.BACKGROUND_SURFACE_HIGH
        },
        bottomRow: {
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            minHeight: 60,
            paddingLeft: 16,
            paddingRight: 8
        },
        noticeRow: {
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderColor: colors.BORDER_SUBTLE
        },
        languageRow: {
            flexDirection: "row",
            alignItems: "center",
            minHeight: 48,
            paddingHorizontal: 16
        },
        grow: {
            flex: 1
        },
        icon: {
            width: 24,
            height: 24,
            tintColor: colors.ICON_DEFAULT
        },
        code: {
            fontFamily: `${Fonts.code}, SourceCodePro-Normal`
        },
        text: {
            color: colors.TEXT_CODE
        },
        number: {
            color: colors.TEXT_MUTED
        },
        selected: {
            backgroundColor: colors.BACKGROUND_MOD_STRONG
        },
        mark: {
            backgroundColor: colors.MENTION_BACKGROUND
        },
        currentMark: {
            color: colors.STATUS_WARNING_TEXT,
            backgroundColor: colors.STATUS_WARNING_BACKGROUND
        }
    });
}
var useSheet;
function useStyles() {
    useSheet ??= createSheet();
    return useSheet();
}
var useInsets;
/** The size of the buttons or the line at the bottom of the phone. */ function useBottomSpace() {
    useInsets ??= (0, _finders().lookupModuleWithImportedPath)("modules/safe_area/useSafeAreaInsets.native.tsx")[0]?.default ?? function() {
        return {
            bottom: 0
        };
    };
    return useInsets().bottom;
}
//#endregion
//#region ../../myscripts/file-content-preview/svg.tsx
var drawing;
var getDrawing = function getDrawing() {
    return drawing ??= (0, _finders1().lookupModule)((0, _filters().withProps)("Svg", "Path", "Rect", "Text", "TSpan"))[0];
};
/** The path of an icon. This is also a part of the pictures in chats. */ function IconPath({ name, color, transform }) {
    var { Path } = getDrawing();
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Path, {
        d: Icons[name],
        fill: "none",
        stroke: color,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: name === "more" ? 4 : 2,
        transform
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/CardPicture.tsx
/** A problem here must not close the chat. */ var PictureDrawer = (_class = /*#__PURE__*/ function(Component) {
    "use strict";
    _inherits(_class, Component);
    function _class() {
        _class_call_check(this, _class);
        var _this;
        _this = _call_super(this, _class, arguments), _define_property(_this, "state", {
            hasFailed: false
        });
        return _this;
    }
    _create_class(_class, [
        {
            key: "componentDidCatch",
            value: function componentDidCatch(error) {
                this.props.onError(error);
            }
        },
        {
            key: "render",
            value: function render() {
                return this.state.hasFailed ? null : /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(CurrentPicture, {
                    painter: this.props.painter
                });
            }
        }
    ]);
    return _class;
}(_react().Component), _define_property(_class, "getDerivedStateFromError", function() {
    return {
        hasFailed: true
    };
}), _class);
/**
* Draws the next picture that a chat needs.
*
* Android only turns drawings into pictures that are on the screen. This one is
* as small as a dot, and the picture still gets its full size.
*/ function CurrentPicture({ painter }) {
    var job = (0, _react().useSyncExternalStore)(painter.subscribe, painter.getJob);
    if (!job || !getDrawing()) return null;
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
        importantForAccessibility: "no-hide-descendants",
        pointerEvents: "none",
        style: {
            position: "absolute",
            top: 0,
            left: 0,
            width: 1,
            height: 1,
            opacity: .01
        },
        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(CardPicture, {
            job
        }, job.id)
    });
}
function CardPicture({ job }) {
    var { Svg } = getDrawing();
    var svg = (0, _react().useRef)(null);
    var { layout, colors, size } = job;
    (0, _react().useEffect)(function() {
        job.start();
        svg.current.toDataURL(job.finish, size);
    }, [
        job
    ]);
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Svg, {
        height: 1,
        ref: svg,
        viewBox: `0 0 ${layout.width} ${layout.height}`,
        width: 1,
        children: layout.boxes.map(function(box) {
            return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(CardBox, {
                box,
                colors,
                layout
            }, box.y);
        })
    });
}
/** The outline of a box, or of a part of it with only two round corners. */ function getOutline(width, top, bottom, isTop = false) {
    var r = Sizes.corner;
    return isTop ? `M0 ${bottom}V${top + r}a${r} ${r} 0 0 1 ${r} ${-r}H${width - r}a${r} ${r} 0 0 1 ${r} ${r}V${bottom}z` : `M0 ${top}H${width}V${bottom - r}a${r} ${r} 0 0 1 ${-r} ${r}H${r}a${r} ${r} 0 0 1 ${-r} ${-r}z`;
}
function CardBox({ box, layout, colors }) {
    var { Path, Rect, Text, TSpan } = getDrawing();
    var { width, textSize } = layout;
    var { y, height, textHeight, rows, scrollbar, name, about } = box;
    var middle = y + textHeight;
    var bottom = y + height;
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_jsxruntime1().Fragment, {
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Path, {
                d: getOutline(width, y, middle, true),
                fill: colors.area
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Path, {
                d: getOutline(width, middle, bottom),
                fill: colors.footer
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Path, {
                d: `M0 ${middle}H${width}`,
                stroke: colors.border,
                strokeWidth: 1
            }),
            rows.map(function(row) {
                return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Text, {
                    fill: colors.text,
                    fontFamily: Fonts.code,
                    fontSize: textSize,
                    children: row.words.map(function({ x, text, kind }) {
                        return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(TSpan, {
                            fill: kind ? colors.kinds[kind] : colors.text,
                            x,
                            y: y + row.y,
                            children: text
                        }, x);
                    })
                }, row.y);
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Rect, {
                fill: colors.scrollbar,
                height: scrollbar.height,
                rx: Sizes.scrollbar / 2,
                width: Sizes.scrollbar,
                x: width - Sizes.scrollbar - Sizes.scrollbarMargin,
                y: y + scrollbar.y
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Text, {
                fill: colors.name,
                fontFamily: Fonts.name,
                fontSize: Sizes.name,
                x: Sizes.footerPadding,
                y: middle + 27,
                children: name
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Text, {
                fill: colors.about,
                fontFamily: Fonts.size,
                fontSize: Sizes.about,
                x: Sizes.footerPadding,
                y: middle + 45,
                children: about
            }),
            CardButtons.map(function(button, index) {
                var place = getButtonPlace(layout, box, index);
                return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconPath, {
                    color: colors.icon,
                    name: button,
                    transform: `translate(${place.x} ${y + place.y}) scale(${Sizes.icon / 24})`
                }, button);
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Rect, {
                fill: "none",
                height: height - 1,
                rx: Sizes.corner,
                stroke: colors.border,
                strokeWidth: 1,
                width: width - 1,
                x: .5,
                y: y + .5
            })
        ]
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/IconButton.tsx
/** Pictures of Discord that mean about the same. */ var OtherIcons = {
    language: "TextWithIcon",
    open: "MaximizeIcon",
    close: "XSmallIcon",
    more: "MoreHorizontalIcon"
};
function IconButton({ icon, fileIcon, label, isDisabled = false, ...props }) {
    var styles = useStyles();
    var drawing = fileIcon && getDrawing();
    var name = icon ?? (fileIcon && OtherIcons[fileIcon]);
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Pressable, {
        ...props,
        accessibilityLabel: label,
        accessibilityRole: "button",
        disabled: isDisabled,
        hitSlop: 4,
        style: {
            padding: 8,
            opacity: isDisabled ? .4 : 1
        },
        children: drawing ? /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(drawing.Svg, {
            height: 24,
            viewBox: `0 0 24 24`,
            width: 24,
            children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconPath, {
                color: styles.icon.tintColor,
                name: fileIcon
            })
        }) : /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Image, {
            source: (0, _assets().getAssetIdByName)(name, "png"),
            style: styles.icon
        })
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/bars.tsx
/** Writes numbers as `12,345`. */ var showNumber = function showNumber(value) {
    return String(value).replace(/\B(?=(\d{3})+$)/g, ",");
};
var showLineCount = function showLineCount(count) {
    return `${showNumber(count)} ${count === 1 ? "line" : "lines"}`;
};
/** Computers also show no less than one kilobyte. */ function showSize(bytes) {
    var size = Math.ceil(bytes / 1024);
    return size < 1024 ? `${size} KB` : `${(size / 1024).toFixed(1)} MB`;
}
/** Finds words in the file. */ function SearchBar({ query, position, count, isRunning, onChange, onMove }) {
    var styles = useStyles();
    var empty = isRunning ? "Searching" : "Not found";
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
        style: styles.topBar,
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
                style: styles.grow,
                children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_SearchInput().default, {
                    autoFocus: true,
                    onChange,
                    value: query
                })
            }),
            !!query && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                color: "text-muted",
                style: {
                    marginLeft: 8
                },
                variant: "text-sm/medium",
                children: count ? `${position + 1}/${count}${isRunning ? "+" : ""}` : empty
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                icon: "ChevronSmallUpIcon",
                isDisabled: !count,
                label: "Previous match",
                onPress: function onPress() {
                    return onMove(-1);
                }
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                icon: "ChevronSmallDownIcon",
                isDisabled: !count,
                label: "Next match",
                onPress: function onPress() {
                    return onMove(1);
                }
            })
        ]
    });
}
/** Stays above the buttons or the line of the phone. */ function BottomBar({ children }) {
    var styles = useStyles();
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
        style: [
            styles.bottomBar,
            {
                paddingBottom: useBottomSpace()
            }
        ],
        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
            style: styles.bottomRow,
            children
        })
    });
}
/** The bar below a file, as in the chats of computers. */ function FileBar({ fileName, file: { size, encoding }, menu, onChooseLanguage, onClose }) {
    var styles = useStyles();
    var { ContextMenu } = _design().Design;
    var about = [
        size !== void 0 && showSize(size),
        encoding !== "UTF-8" && encoding
    ].filter(Boolean).join(", ");
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(BottomBar, {
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
                style: styles.grow,
                children: [
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                        color: "text-default",
                        lineClamp: 1,
                        variant: "text-md/medium",
                        children: fileName
                    }),
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                        color: "text-muted",
                        variant: "text-xs/normal",
                        children: about
                    })
                ]
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                fileIcon: "language",
                label: "Change language",
                onPress: onChooseLanguage
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                fileIcon: "close",
                label: "Back to chat",
                onPress: onClose
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(ContextMenu, {
                items: menu,
                children: function children(props) {
                    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                        ...props,
                        fileIcon: "more",
                        label: "More options"
                    });
                }
            })
        ]
    });
}
/** Tells if a part of the file is missing. */ function PartBar({ file: { status, problem }, onRetry }) {
    var styles = useStyles();
    if (status !== "failed" && status !== "full") return null;
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
        style: styles.noticeRow,
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                color: "text-muted",
                style: styles.grow,
                variant: "text-xs/medium",
                children: status === "full" ? "This file is very long, so only its start is here." : `The rest couldn't be loaded. ${problem}`
            }),
            status === "failed" && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Button, {
                onPress: onRetry,
                size: "sm",
                text: "Try again",
                variant: "secondary"
            })
        ]
    });
}
function SelectionBar({ count, onCopy, onCancel }) {
    var styles = useStyles();
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(BottomBar, {
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                color: "text-default",
                style: styles.grow,
                variant: "text-sm/medium",
                children: `${showLineCount(count)} selected. Tap another line to select up to it.`
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                icon: "CopyIcon",
                label: "Copy",
                onPress: onCopy
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                icon: "XSmallIcon",
                label: "Cancel",
                onPress: onCancel
            })
        ]
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/palette.ts
/** The colors that Discord has for code on computers. */ var Dark = {
    keyword: "#f87975",
    string: "#58b277",
    comment: "#7f8187",
    number: "#7cc5f0",
    function: "#8398ff",
    type: "#e7b26a",
    property: "#8bc7f5"
};
/** Darker ones, as the others are hard to read on a light background. */ var Light = {
    keyword: "#c4302b",
    string: "#1f7a3d",
    comment: "#686b73",
    number: "#0b62a8",
    function: "#3d4fd0",
    type: "#8a5600",
    property: "#1a6891"
};
/** @param background A number such as `0xff121214`. */ function getPalette(background) {
    var red = background >> 16 & 255;
    var green = background >> 8 & 255;
    var blue = background & 255;
    return red * .3 + green * .59 + blue * .11 > 140 ? Light : Dark;
}
//#endregion
//#region ../../myscripts/file-content-preview/card-colors.ts
/** The colors of the current theme, as pictures don't follow it. */ function getCardColors() {
    var { theme } = _flux().Stores.ThemeStore ?? {
        theme: "dark"
    };
    var { colors, internal } = _tokens().Tokens.default;
    var get = function get(name) {
        return internal.resolveSemanticColor(theme, colors[name]);
    };
    var area = get("BACKGROUND_BASE_LOWEST");
    return {
        area,
        footer: get("BACKGROUND_SURFACE_HIGH"),
        border: get("BORDER_SUBTLE"),
        text: get("TEXT_CODE"),
        name: get("TEXT_DEFAULT"),
        about: get("TEXT_MUTED"),
        icon: get("ICON_DEFAULT"),
        scrollbar: ScrollbarColor,
        kinds: getPalette(Number((0, _reactnative().processColor)(area)))
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/grammar.ts
/** The parts that many languages have in common. */ var split = function split(words = "") {
    return words.split(" ").filter(Boolean);
};
/** A text between two signs, which ends with the line. */ var quoted = function quoted(sign) {
    return {
        pattern: `${sign}(?:\\\\.|[^${sign}\\\\])*${sign}?`,
        kind: "string"
    };
};
var DoubleQuoted = quoted("\"");
var SingleQuoted = quoted("'");
/** A comment or a text that can go on for many lines. */ function createLong(name, kind, open, close) {
    var rule = {
        pattern: open,
        kind,
        next: name
    };
    var mode = {
        kind,
        rules: [
            {
                pattern: close,
                next: "^"
            }
        ]
    };
    if (kind === "string") mode.rules.unshift({
        pattern: "\\\\."
    });
    return {
        rule,
        modes: {
            [name]: mode
        }
    };
}
var LongComment = createLong("comment", "comment", "\\/\\*", "\\*\\/");
var TripleQuoted = createLong("text", "string", "\"\"\"", "\"\"\"");
var Numbers = {
    pattern: "\\b0[xX][\\da-fA-F_]+\\w*|\\b0[bB][01_]+\\w*|\\b\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?\\w*",
    kind: "number"
};
/** A slash can also start a comment. */ var Operators = {
    pattern: "[-+*%=<>!&|^~?]+|\\/(?![\\/*])",
    kind: "keyword"
};
var Link = {
    pattern: "https?:\\/\\/[^\\s<>\"')\\]]+",
    kind: "property"
};
/** Such as `@Override`. */ var Annotation = {
    pattern: "@[A-Za-z_][\\w.]*",
    kind: "type"
};
/** A comment with `#`, which is also a part of some names. */ var HashComment = "(?<![^\\s;])#.*";
var Space = 32;
var Dot = 46;
/** If the next sign after some spaces is `(`. */ function isCalled(line, end) {
    while(line.charCodeAt(end) === Space)end++;
    return line[end] === "(";
}
/** Names, and the words that mean something in a language. */ function createWords({ keywords, constants = "true false null", types, ignoresCase = false, word = "[A-Za-z_$][\\w$]*", usesCapitals = true }) {
    var kinds = /* @__PURE__ */ new Map();
    for (var name of split(types))kinds.set(name, "type");
    for (var name1 of split(constants))kinds.set(name1, "number");
    for (var name2 of split(keywords))kinds.set(name2, "keyword");
    return {
        pattern: word,
        kind (text, line, start, end) {
            var isMember = line.charCodeAt(start - 1) === Dot && line.charCodeAt(start - 2) !== Dot;
            var kind = kinds.get(ignoresCase ? text.toLowerCase() : text);
            if (kind && !isMember) return kind;
            if (isCalled(line, end)) return "function";
            if (!usesCapitals) return;
            if (/^[A-Z][A-Z\d_]+$/.test(text)) return "number";
            if (/^[A-Z]/.test(text)) return "type";
        }
    };
}
/** A language like most others. */ var createCode = function createCode({ comment = "\\/\\/.*", hasLongComments = true, strings = [
    DoubleQuoted,
    SingleQuoted
], rules = [], modes, ...options }) {
    return {
        main: {
            ignoresCase: options.ignoresCase,
            rules: [
                ...rules,
                {
                    pattern: comment,
                    kind: "comment"
                },
                ...hasLongComments ? [
                    LongComment.rule
                ] : [],
                ...strings,
                createWords(options),
                Numbers,
                Operators
            ]
        },
        ...hasLongComments && LongComment.modes,
        ...modes
    };
};
//#endregion
//#region ../../myscripts/file-content-preview/highlighter.ts
/** Longer lines are data, and nobody reads them. In characters. */ var MaxLength = 2e3;
/** How many lines above can matter, if the user jumps to the middle. */ var MaxLinesAbove = 300;
var MaxDepth$1 = 40;
var NoSpans$1 = [];
var createState = function createState(mode, parent) {
    return {
        mode,
        parent,
        depth: parent ? parent.depth + 1 : 0,
        inner: /* @__PURE__ */ new Map()
    };
};
function enter(state, mode) {
    if (state.depth >= MaxDepth$1) return state;
    var next = state.inner.get(mode);
    if (!next) state.inner.set(mode, next = createState(mode, state));
    return next;
}
/** The state after a rule with `next`. */ function move(state, next) {
    if (!next.startsWith("^")) return enter(state, next);
    var parent = state.parent ?? state;
    return next === "^" ? parent : enter(parent, next.slice(1));
}
/**
* Finds out which parts of lines have which kind.
*
* It only looks at the lines that are on the screen, and at some above them.
*/ function createHighlighter(grammar) {
    var patterns = /* @__PURE__ */ new Map();
    var done = /* @__PURE__ */ new Map();
    var first = createState("main");
    function getPattern(mode) {
        var pattern = patterns.get(mode);
        if (!pattern) {
            var { rules, ignoresCase } = grammar[mode];
            pattern = new RegExp(rules.map(function(rule) {
                return `(${rule.pattern})`;
            }).join("|"), ignoresCase ? "gi" : "g");
            patterns.set(mode, pattern);
        }
        return pattern;
    }
    function read(text, start) {
        if (text.length > MaxLength) return {
            text,
            start,
            end: start,
            spans: NoSpans$1
        };
        var spans = [];
        function add(from, to, kind) {
            if (!kind || from === to) return;
            var last = spans.at(-1);
            if (last?.kind === kind && last.end === from) last.end = to;
            else spans.push({
                start: from,
                end: to,
                kind
            });
        }
        var state = start;
        var at = 0;
        for(var left = text.length * 2 + 8; left; left--){
            var { rules, kind } = grammar[state.mode];
            var pattern = getPattern(state.mode);
            pattern.lastIndex = at;
            var match = pattern.exec(text);
            if (!match) break;
            var from = match.index;
            var to = from + match[0].length;
            var i = 0;
            while(match[i + 1] === void 0)i++;
            var rule = rules[i];
            add(at, from, kind);
            add(from, to, (typeof rule.kind === "function" ? rule.kind(match[0], text, from, to) : rule.kind) ?? kind);
            if (rule.next) state = move(state, rule.next);
            at = to;
        }
        add(at, text.length, grammar[state.mode].kind);
        return {
            text,
            start,
            end: state,
            spans
        };
    }
    /** Uses what is there from before, if it's still right. */ function get(text, index, start) {
        var line = done.get(index);
        if (line?.text !== text || line.start !== start) {
            line = read(text, start);
            done.set(index, line);
        }
        return line;
    }
    /** Always the same list for the same line, so that rows don't change. */ return function(lines, index) {
        var end = Math.max(0, index - MaxLinesAbove);
        var from = index;
        while(from > end && !done.has(from - 1))from--;
        var state = done.get(from - 1)?.end ?? first;
        for(; from < index; from++)state = get(lines[from], from, state).end;
        return get(lines[index], index, state).spans;
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/text-grammar.ts
/** Files with data, notes, and commands, which differ most from each other. */ var createJson = function createJson() {
    return {
        main: {
            rules: [
                {
                    pattern: "\"(?:\\\\.|[^\"\\\\])*\"(?=\\s*:)",
                    kind: "property"
                },
                {
                    pattern: "[A-Za-z_$][\\w$]*(?=\\s*:)",
                    kind: "property"
                },
                DoubleQuoted,
                SingleQuoted,
                {
                    pattern: "\\/\\/.*",
                    kind: "comment"
                },
                LongComment.rule,
                {
                    pattern: "\\b(?:true|false|null|Infinity|NaN)\\b|-?\\b\\d[\\w.+-]*",
                    kind: "number"
                }
            ]
        },
        ...LongComment.modes
    };
};
/** Files with a name and a value in each line. */ var createSettingsFile = function createSettingsFile(comment) {
    return {
        main: {
            rules: [
                {
                    pattern: comment,
                    kind: "comment"
                },
                {
                    pattern: "^\\s*\\[.*\\]",
                    kind: "function"
                },
                {
                    pattern: "^\\s*(?:\"[^\"]*\"|[^\\s=:;\\[\"'][^=:]*?)(?=\\s*[=:])",
                    kind: "property"
                },
                {
                    pattern: "\"\"\"|'''",
                    kind: "string",
                    next: "text"
                },
                DoubleQuoted,
                SingleQuoted,
                {
                    pattern: "(?<![\\w-])(?:true|false|null|yes|no|on|off)(?![\\w-])",
                    kind: "number"
                },
                {
                    pattern: "(?<![\\w.-])-?\\d[\\w.:+-]*",
                    kind: "number"
                },
                {
                    pattern: "\\$\\{[^}]*\\}|\\$\\w+|%\\w+%",
                    kind: "type"
                },
                {
                    pattern: "=",
                    kind: "keyword"
                }
            ]
        },
        text: {
            kind: "string",
            rules: [
                {
                    pattern: "\\\\."
                },
                {
                    pattern: "\"\"\"|'''",
                    next: "^"
                }
            ]
        }
    };
};
/** Where a value can start and end in YAML. */ var YamlStart = "(?<=[:,\\[-]\\s+|\\[)";
var YamlEnd = "(?=\\s*(?:$|[,\\]}#]))";
var createYaml = function createYaml() {
    return {
        main: {
            rules: [
                {
                    pattern: HashComment,
                    kind: "comment"
                },
                {
                    pattern: "^(?:---|\\.\\.\\.)\\s*$",
                    kind: "keyword"
                },
                {
                    pattern: "(?<=^\\s*(?:-\\s+)*|[{,]\\s*)(?:\"[^\"]*\"|'[^']*'|[^\\s#:,{}\\[\\]\"'&*!|>%@`-][^:#,{}\\[\\]]*)(?=\\s*:(?:\\s|$))",
                    kind: "property"
                },
                DoubleQuoted,
                {
                    pattern: "'(?:''|[^'])*'?",
                    kind: "string"
                },
                {
                    pattern: "(?<!\\S)[&*!][\\w!\\/.-]+",
                    kind: "type"
                },
                {
                    pattern: `${YamlStart}(?:true|false|null|yes|no|on|off|~|[-+]?\\d[\\d_]*(?:\\.\\d+)?)${YamlEnd}`,
                    kind: "number"
                },
                {
                    pattern: "(?<=\\s)[|>][+-]?\\d?\\s*$|(?<=^\\s*)-(?=\\s|$)",
                    kind: "keyword"
                }
            ]
        }
    };
};
var createMarkdown = function createMarkdown() {
    return {
        main: {
            rules: [
                {
                    pattern: "^\\s*(?:```|~~~).*",
                    kind: "type",
                    next: "code"
                },
                {
                    pattern: "<!--",
                    kind: "comment",
                    next: "comment"
                },
                {
                    pattern: "^\\s{0,3}#{1,6}\\s.*",
                    kind: "function"
                },
                {
                    pattern: "^\\s*>.*",
                    kind: "comment"
                },
                {
                    pattern: "^\\s*(?:-\\s*){3,}$",
                    kind: "keyword"
                },
                {
                    pattern: "^\\s*(?:[-*+]|\\d+[.)])(?=\\s)",
                    kind: "keyword"
                },
                {
                    pattern: "`+[^`]+`+",
                    kind: "string"
                },
                {
                    pattern: "\\*\\*[^*]+\\*\\*|__[^_]+__",
                    kind: "type"
                },
                {
                    pattern: "!?\\[[^\\]]*\\]\\([^)]*\\)",
                    kind: "property"
                },
                Link,
                {
                    pattern: "<\\/?[A-Za-z][^>]*>",
                    kind: "keyword"
                }
            ]
        },
        code: {
            kind: "string",
            rules: [
                {
                    pattern: "^\\s*(?:```|~~~)\\s*$",
                    kind: "type",
                    next: "^"
                }
            ]
        },
        comment: {
            kind: "comment",
            rules: [
                {
                    pattern: "-->",
                    next: "^"
                }
            ]
        }
    };
};
var createDiff = function createDiff() {
    return {
        main: {
            rules: [
                {
                    pattern: "^(?:diff |index |--- |\\+\\+\\+ |new file|deleted file|similarity |rename |old mode|new mode|Binary ).*",
                    kind: "type"
                },
                {
                    pattern: "^@@.*",
                    kind: "function"
                },
                {
                    pattern: "^\\+.*",
                    kind: "string"
                },
                {
                    pattern: "^-.*",
                    kind: "keyword"
                }
            ]
        }
    };
};
/** What programs write while they run. */ var createLog = function createLog() {
    return {
        main: {
            ignoresCase: true,
            rules: [
                {
                    pattern: "\\b\\d{4}[-/.]\\d\\d[-/.]\\d\\d(?:[T ]\\d\\d:\\d\\d(?::\\d\\d)?(?:[.,]\\d+)?(?:Z|[+-]\\d\\d:?\\d\\d)?)?|\\b\\d\\d?:\\d\\d:\\d\\d(?:[.,]\\d+)?",
                    kind: "comment"
                },
                Link,
                {
                    pattern: "\\b(?:error|fatal|severe|critical|panic|fail(?:ed|ure)?|denied)\\b|\\b[\\w$.]*(?:exception|error)\\b",
                    kind: "keyword"
                },
                {
                    pattern: "\\bwarn(?:ing)?\\b",
                    kind: "type"
                },
                {
                    pattern: "\\b(?:info|notice|success)\\b",
                    kind: "function"
                },
                {
                    pattern: "\\b(?:debug|trace|verbose)\\b",
                    kind: "comment"
                },
                {
                    pattern: "^\\s+at .*",
                    kind: "comment"
                },
                {
                    pattern: "\"(?:\\\\.|[^\"\\\\])*\"",
                    kind: "string"
                },
                {
                    pattern: "\\b(?:0x[\\da-f]+|\\d+(?:\\.\\d+)*(?:[a-z]{1,2})?|true|false|null)\\b%?",
                    kind: "number"
                }
            ]
        }
    };
};
var ShellVariable = {
    pattern: "\\$(?:\\w+|\\{[^}]*\\}|[@#?$!*-])",
    kind: "property"
};
var Option = {
    pattern: "(?<=\\s)--?[A-Za-z][\\w-]*",
    kind: "type"
};
var LoneNumber = {
    pattern: "(?<![\\w.-])\\d+(?![\\w.-])",
    kind: "number"
};
var createShell = function createShell() {
    return {
        main: {
            rules: [
                {
                    pattern: HashComment,
                    kind: "comment"
                },
                {
                    pattern: "\\\\."
                },
                {
                    pattern: "\"",
                    kind: "string",
                    next: "text"
                },
                {
                    pattern: "'",
                    kind: "string",
                    next: "plain-text"
                },
                ShellVariable,
                {
                    pattern: "(?<=^|[\\s;(])\\w+(?=\\+?=)",
                    kind: "property"
                },
                Option,
                createWords({
                    keywords: "alias break case continue declare do done elif else esac exit export fi for function if in local readonly return select set shift source then time trap unset until while",
                    constants: "true false",
                    usesCapitals: false,
                    word: "(?<![\\w/.-])[A-Za-z_][\\w-]*(?![\\w/.])"
                }),
                LoneNumber,
                {
                    pattern: "[|&;<>]+|[!=]=?",
                    kind: "keyword"
                }
            ]
        },
        text: {
            kind: "string",
            rules: [
                {
                    pattern: "\\\\."
                },
                ShellVariable,
                {
                    pattern: "\"",
                    next: "^"
                }
            ]
        },
        "plain-text": {
            kind: "string",
            rules: [
                {
                    pattern: "'",
                    next: "^"
                }
            ]
        }
    };
};
var createPowerShell = function createPowerShell() {
    return createCode({
        comment: "#.*",
        hasLongComments: false,
        ignoresCase: true,
        rules: [
            {
                pattern: "<#",
                kind: "comment",
                next: "comment"
            },
            {
                pattern: "\\$(?:\\{[^}]*\\}|[\\w:]+|[$?^])",
                kind: "property"
            },
            {
                pattern: "\\[[A-Za-z][\\w.]*(?:\\[\\])?\\]",
                kind: "type"
            },
            {
                pattern: "(?<![\\w-])-(?:[ci]?(?:eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split)|and|or|not|xor|is|isnot|as|join|f)\\b",
                kind: "keyword"
            },
            Option,
            {
                pattern: "\\b[A-Za-z]+-[A-Za-z]\\w*",
                kind: "function"
            }
        ],
        strings: [
            {
                pattern: "\"(?:`.|\"\"|[^\"`])*\"?",
                kind: "string"
            },
            {
                pattern: "'(?:''|[^'])*'?",
                kind: "string"
            }
        ],
        keywords: "begin break catch class continue do else elseif end enum exit filter finally for foreach function if in param process return switch throw trap try until using while",
        constants: "",
        usesCapitals: false,
        modes: {
            comment: {
                kind: "comment",
                rules: [
                    {
                        pattern: "#>",
                        next: "^"
                    }
                ]
            }
        }
    });
};
var createBatch = function createBatch() {
    return {
        main: {
            ignoresCase: true,
            rules: [
                {
                    pattern: "^\\s*(?:@?rem\\b|::).*",
                    kind: "comment"
                },
                {
                    pattern: "^\\s*:\\w+",
                    kind: "function"
                },
                DoubleQuoted,
                {
                    pattern: "%%?~?\\w+%?|![^!\\s]+!",
                    kind: "property"
                },
                createWords({
                    keywords: "call cd cls copy del do echo else endlocal equ exist exit for geq goto gtr if in leq lss mkdir move neq not off on pause popd pushd ren rmdir set setlocal shift start title type",
                    constants: "errorlevel nul",
                    ignoresCase: true,
                    usesCapitals: false
                }),
                {
                    pattern: "(?<=\\s)\\/\\w+",
                    kind: "type"
                },
                LoneNumber,
                {
                    pattern: "[&|<>=@]+",
                    kind: "keyword"
                }
            ]
        }
    };
};
var createMakefile = function createMakefile() {
    return {
        main: {
            rules: [
                {
                    pattern: "#.*",
                    kind: "comment"
                },
                {
                    pattern: "\\$[({][^)}]*[)}]|\\$[@<^*?+%$]",
                    kind: "property"
                },
                {
                    pattern: "^[^\\s:#=$][^:#=]*(?=:(?!=))",
                    kind: "function"
                },
                {
                    pattern: "^\\s*-?(?:include|ifeq|ifneq|ifdef|ifndef|else|endif|define|endef|export|override)\\b",
                    kind: "keyword"
                },
                {
                    pattern: "^\\s*[\\w.-]+(?=\\s*[:?+!]?=)",
                    kind: "type"
                },
                DoubleQuoted,
                SingleQuoted,
                {
                    pattern: "[:?+!]?=|[|&;<>]+",
                    kind: "keyword"
                }
            ]
        }
    };
};
var createDockerfile = function createDockerfile() {
    return {
        main: {
            ignoresCase: true,
            rules: [
                {
                    pattern: "^\\s*#.*",
                    kind: "comment"
                },
                {
                    pattern: "^\\s*(?:from|run|cmd|label|maintainer|expose|env|add|copy|entrypoint|volume|user|workdir|arg|onbuild|stopsignal|healthcheck|shell)\\b|(?<=\\s)as(?=\\s)",
                    kind: "keyword"
                },
                DoubleQuoted,
                SingleQuoted,
                ShellVariable,
                Option,
                {
                    pattern: "(?<=\\s)\\w+(?==)",
                    kind: "property"
                },
                LoneNumber,
                {
                    pattern: "[|&;=\\\\]+",
                    kind: "keyword"
                }
            ]
        }
    };
};
//#endregion
//#region ../../myscripts/file-content-preview/web-grammar.ts
var ScriptWords = createWords({
    keywords: "abstract as async await break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface is keyof let namespace new of override private protected public readonly return satisfies set static super switch this throw try type typeof var void while with yield",
    constants: "true false null undefined NaN Infinity",
    types: "any bigint boolean never number object string symbol unknown"
});
/** Words that are only special in some places, and names in all others. */ var SoftWords = new Set("abstract as async declare from get infer is namespace of override private protected public readonly satisfies set type".split(" "));
var ScriptRules = [
    DoubleQuoted,
    SingleQuoted,
    {
        pattern: "(?<=(?:^|[=(,:;!&|?{}\\[+~>]|\\breturn)\\s*)\\/(?![\\/*\\s])(?:\\\\.|\\[(?:\\\\.|[^\\]\\\\])*\\]|[^\\/\\\\\\[])+\\/[a-z]*",
        kind: "string"
    },
    {
        pattern: "(?<=(?:^|[(>?:&|,{}]|\\breturn)\\s*)<[A-Za-z][\\w.]*|<\\/[A-Za-z][\\w.]*",
        kind: "keyword"
    },
    Annotation,
    {
        pattern: ScriptWords.pattern,
        kind (text, line, start, end) {
            var kind = ScriptWords.kind(text, line, start, end);
            if (kind !== "keyword" || !SoftWords.has(text)) return kind;
            if (isCalled(line, end)) return "function";
            return /^\s*(?:[=:;,.)\]}]|$)/.test(line.slice(end, end + 20)) ? void 0 : kind;
        }
    },
    Numbers,
    Operators
];
/**
* JavaScript and TypeScript, also inside of web pages.
*
* @param ends How it ends, if it's inside of something else.
*/ function createScriptModes(main, ends = []) {
    var name = function name(mode) {
        return `${main}-${mode}`;
    };
    var rules = [
        {
            pattern: "\\/\\/.*",
            kind: "comment"
        },
        {
            pattern: "\\/\\*",
            kind: "comment",
            next: name("comment")
        },
        {
            pattern: "`",
            kind: "string",
            next: name("template")
        },
        ...ScriptRules
    ];
    return {
        [main]: {
            rules: [
                ...ends,
                ...rules
            ]
        },
        [name("comment")]: {
            kind: "comment",
            rules: [
                {
                    pattern: "\\*\\/",
                    next: "^"
                }
            ]
        },
        [name("template")]: {
            kind: "string",
            rules: [
                {
                    pattern: "\\\\."
                },
                {
                    pattern: "`",
                    next: "^"
                },
                {
                    pattern: "\\$\\{",
                    kind: "keyword",
                    next: name("value")
                }
            ]
        },
        [name("value")]: {
            rules: [
                {
                    pattern: "\\}",
                    kind: "keyword",
                    next: "^"
                },
                {
                    pattern: "\\{",
                    next: name("block")
                },
                ...rules
            ]
        },
        [name("block")]: {
            rules: [
                {
                    pattern: "\\}",
                    next: "^"
                },
                {
                    pattern: "\\{",
                    next: name("block")
                },
                ...rules
            ]
        }
    };
}
var createStyleModes = function createStyleModes(main, ends = []) {
    return {
        [main]: {
            rules: [
                ...ends,
                {
                    pattern: "\\/\\*",
                    kind: "comment",
                    next: `${main}-comment`
                },
                {
                    pattern: "(?<![:\\w])\\/\\/.*",
                    kind: "comment"
                },
                DoubleQuoted,
                SingleQuoted,
                {
                    pattern: "\\burl\\([^)\"']*\\)",
                    kind: "string"
                },
                {
                    pattern: "@[\\w-]+|!important",
                    kind: "keyword"
                },
                {
                    pattern: "#[\\da-fA-F]{3,8}\\b",
                    kind: "number"
                },
                {
                    pattern: "(?:--|\\$)[\\w-]+",
                    kind: "type"
                },
                {
                    pattern: "[A-Za-z-]+(?=\\s*:(?!:)[^{};]*(?:[;}]|$))",
                    kind: "property"
                },
                {
                    pattern: "[.#][A-Za-z_-][\\w-]*",
                    kind: "type"
                },
                {
                    pattern: "::?[a-z-]+(?![^;{]*;)",
                    kind: "function"
                },
                {
                    pattern: "[A-Za-z-]+(?=\\()",
                    kind: "function"
                },
                {
                    pattern: "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:%|[a-z]+)?",
                    kind: "number"
                },
                {
                    pattern: "[A-Za-z_][\\w-]*"
                },
                {
                    pattern: "[>+~*&=]+",
                    kind: "keyword"
                }
            ]
        },
        [`${main}-comment`]: {
            kind: "comment",
            rules: [
                {
                    pattern: "\\*\\/",
                    next: "^"
                }
            ]
        }
    };
};
var createScript = function createScript() {
    return createScriptModes("main");
};
var createStyle = function createStyle() {
    return createStyleModes("main");
};
var Attributes = [
    {
        pattern: "\"[^\"]*\"|'[^']*'",
        kind: "string"
    },
    {
        pattern: "\"",
        kind: "string",
        next: "value"
    },
    {
        pattern: "[^\\s=>\"'\\/]+",
        kind: "type"
    },
    {
        pattern: "=",
        kind: "keyword"
    }
];
/** A tag with code of another language after it. */ var createCodeTag = function createCodeTag(language) {
    return {
        rules: [
            {
                pattern: "\\/>",
                kind: "keyword",
                next: "^"
            },
            {
                pattern: ">",
                kind: "keyword",
                next: `^${language}`
            },
            ...Attributes
        ]
    };
};
var createTagEnd = function createTagEnd(name) {
    return [
        {
            pattern: `(?=<\\/${name}\\b)`,
            next: "^"
        }
    ];
};
/** Web pages, and other files with tags. */ var createMarkup = function createMarkup() {
    return {
        main: {
            ignoresCase: true,
            rules: [
                {
                    pattern: "<!--",
                    kind: "comment",
                    next: "comment"
                },
                {
                    pattern: "<!\\[CDATA\\[",
                    kind: "keyword",
                    next: "data"
                },
                {
                    pattern: "<script(?=[\\s>])",
                    kind: "keyword",
                    next: "script-tag"
                },
                {
                    pattern: "<style(?=[\\s>])",
                    kind: "keyword",
                    next: "style-tag"
                },
                {
                    pattern: "<[\\/!?]?[A-Za-z][\\w:.-]*",
                    kind: "keyword",
                    next: "tag"
                },
                {
                    pattern: "&#?\\w+;",
                    kind: "number"
                }
            ]
        },
        comment: {
            kind: "comment",
            rules: [
                {
                    pattern: "-->",
                    next: "^"
                }
            ]
        },
        data: {
            kind: "string",
            rules: [
                {
                    pattern: "\\]\\]>",
                    kind: "keyword",
                    next: "^"
                }
            ]
        },
        tag: {
            rules: [
                {
                    pattern: "[\\/?]?>",
                    kind: "keyword",
                    next: "^"
                },
                ...Attributes
            ]
        },
        value: {
            kind: "string",
            rules: [
                {
                    pattern: "\"",
                    next: "^"
                }
            ]
        },
        "script-tag": createCodeTag("script"),
        "style-tag": createCodeTag("style"),
        ...createScriptModes("script", createTagEnd("script")),
        ...createStyleModes("style", createTagEnd("style"))
    };
};
//#endregion
//#region ../../myscripts/file-content-preview/languages.ts
var define = function define(id, name, types, create, files = "") {
    return {
        id,
        name,
        types: types.split(" "),
        files: files.split(" "),
        create
    };
};
var CWords = "alignas alignof asm break case catch class concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do dynamic_cast else enum explicit export extern final for friend goto if inline mutable namespace new noexcept operator override private protected public register reinterpret_cast requires restrict return sizeof static static_assert static_cast struct switch template this thread_local throw try typedef typeid typename union using virtual volatile while";
var CTypes = "auto bool byte char double float int long short signed unsigned void size_t ssize_t wchar_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t uintptr_t FILE";
/** Such as `#include <stdio.h>`. */ var Directive = {
    pattern: "^\\s*#\\s*[a-z]+(?:\\s*<[^>]+>)?",
    kind: "keyword"
};
var OtherTripleQuoted = createLong("other-text", "string", "'''", "'''");
var BackQuoted = createLong("text", "string", "`", "`");
/** The kinds of files that get colors. */ var Languages = [
    define("batch", "Batch", "bat cmd", createBatch),
    define("c", "C", "c h", function() {
        return createCode({
            rules: [
                Directive
            ],
            keywords: CWords,
            constants: "true false NULL",
            types: CTypes
        });
    }),
    define("cpp", "C++", "cpp cc cxx hpp hh hxx ino m mm", function() {
        return createCode({
            rules: [
                Directive,
                Annotation
            ],
            keywords: CWords,
            constants: "true false nullptr NULL nil YES NO",
            types: CTypes
        });
    }),
    define("csharp", "C#", "cs csx", function() {
        return createCode({
            rules: [
                Directive,
                {
                    pattern: "[$@]+\"(?:\\\\.|\"\"|[^\"\\\\])*\"?",
                    kind: "string"
                }
            ],
            keywords: "abstract as async await base break case catch checked class const continue default delegate do else enum event explicit extern finally fixed for foreach get goto if implicit in init interface internal is lock namespace new operator out override params partial private protected public readonly record ref required return sealed set sizeof stackalloc static struct switch this throw try typeof unchecked unsafe using value virtual volatile when where while with yield",
            types: "bool byte char decimal double dynamic float int long nint object sbyte short string uint ulong ushort var void"
        });
    }),
    define("css", "CSS", "css scss sass less", createStyle),
    define("dart", "Dart", "dart", function() {
        return createCode({
            rules: [
                Annotation,
                TripleQuoted.rule
            ],
            keywords: "abstract as assert async await base break case catch class const continue covariant default deferred do else enum export extends extension external factory final finally for get if implements import in interface is late library mixin new of on operator part required rethrow return sealed set show static super switch sync this throw try typedef var when while with yield",
            types: "bool double dynamic int num void",
            modes: TripleQuoted.modes
        });
    }),
    define("diff", "Diff", "diff patch", createDiff),
    define("docker", "Dockerfile", "dockerfile", createDockerfile, "dockerfile containerfile"),
    define("elixir", "Elixir", "ex exs", function() {
        return createCode({
            comment: "#.*",
            hasLongComments: false,
            rules: [
                TripleQuoted.rule,
                {
                    pattern: "(?<![\\w:]):[A-Za-z_]\\w*|@\\w+",
                    kind: "property"
                }
            ],
            keywords: "after alias and case catch cond def defimpl defmacro defmodule defp defprotocol defstruct do else end fn for if import in not or quote raise receive require rescue try unless unquote use when with",
            constants: "true false nil",
            modes: TripleQuoted.modes
        });
    }),
    define("go", "Go", "go mod", function() {
        return createCode({
            rules: [
                BackQuoted.rule
            ],
            keywords: "break case chan const continue default defer else fallthrough for func go goto if import interface map module package range replace require return select struct switch type var",
            constants: "true false nil iota",
            types: "any bool byte complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr",
            modes: BackQuoted.modes
        });
    }),
    define("graphql", "GraphQL", "graphql gql", function() {
        return createCode({
            comment: "#.*",
            hasLongComments: false,
            rules: [
                TripleQuoted.rule,
                {
                    pattern: "[$@]\\w+",
                    kind: "property"
                }
            ],
            keywords: "directive enum extend fragment implements input interface mutation on query scalar schema subscription type union",
            types: "Boolean Float ID Int String",
            modes: TripleQuoted.modes
        });
    }),
    define("groovy", "Groovy", "groovy gradle", function() {
        return createCode({
            rules: [
                Annotation,
                TripleQuoted.rule
            ],
            keywords: "abstract as assert break case catch class continue def default do else enum extends final finally for if implements import in instanceof interface new package private protected public return static super switch this throw throws trait try var while",
            types: "boolean byte char double float int long short void",
            modes: TripleQuoted.modes
        });
    }, "jenkinsfile"),
    define("haskell", "Haskell", "hs", function() {
        var comment = createLong("comment", "comment", "\\{-", "-\\}");
        return createCode({
            comment: "--.*",
            hasLongComments: false,
            rules: [
                comment.rule
            ],
            strings: [
                DoubleQuoted
            ],
            keywords: "case class data default deriving do else foreign if import in infix infixl infixr instance let module newtype of qualified then type where",
            constants: "True False Nothing",
            modes: comment.modes
        });
    }),
    define("html", "HTML, XML", "html htm xhtml xml svg vue svelte astro plist csproj vbproj vcxproj props targets resx xaml rss gpx kml xsd xsl", createMarkup),
    define("ini", "INI", "ini cfg conf config properties env editorconfig gitconfig npmrc desktop inf reg service po pot", function() {
        return createSettingsFile("(?<!\\S)[#;].*");
    }),
    define("java", "Java", "java aidl", function() {
        return createCode({
            rules: [
                Annotation,
                TripleQuoted.rule
            ],
            keywords: "abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package permits private protected public record return sealed static strictfp super switch synchronized this throw throws transient try var volatile while yield",
            types: "boolean byte char double float int long short void",
            modes: TripleQuoted.modes
        });
    }),
    define("javascript", "JavaScript", "js jsx mjs cjs es6", createScript),
    define("json", "JSON", "json json5 jsonc jsonl ndjson geojson har map webmanifest ipynb prettierrc eslintrc babelrc", createJson),
    define("kotlin", "Kotlin", "kt kts", function() {
        return createCode({
            rules: [
                Annotation,
                TripleQuoted.rule
            ],
            keywords: "abstract actual annotation as break by catch class companion const constructor continue crossinline data do else enum expect external final finally for fun if import in infix init inline inner interface internal is lateinit noinline object open operator out override package private protected public reified return sealed super suspend tailrec this throw try typealias val value var vararg when where while",
            modes: TripleQuoted.modes
        });
    }),
    define("log", "Log", "log out", createLog),
    define("lua", "Lua", "lua luau", function() {
        var comment = createLong("comment", "comment", "--\\[\\[", "\\]\\]");
        var text = createLong("text", "string", "\\[\\[", "\\]\\]");
        return createCode({
            comment: "--.*",
            hasLongComments: false,
            rules: [
                comment.rule,
                text.rule
            ],
            keywords: "and break continue do else elseif end export for function goto if in local not or repeat return then type until while",
            constants: "true false nil self",
            modes: {
                ...comment.modes,
                ...text.modes
            }
        });
    }),
    define("makefile", "Makefile", "mk mak make", createMakefile, "makefile gnumakefile"),
    define("markdown", "Markdown", "md markdown mdx", createMarkdown, "readme changelog contributing"),
    define("perl", "Perl", "pl pm", function() {
        return createCode({
            comment: HashComment,
            hasLongComments: false,
            rules: [
                {
                    pattern: "[$@%]\\{?\\w+\\}?",
                    kind: "property"
                }
            ],
            keywords: "and bless chomp die do else elsif eq foreach for ge gt if last le lt my ne next no not or our package print push require return shift sub undef unless until use while",
            constants: "",
            usesCapitals: false
        });
    }),
    define("php", "PHP", "php phtml", function() {
        return createCode({
            comment: "\\/\\/.*|#(?!\\[).*",
            rules: [
                {
                    pattern: "<\\?(?:php|=)?|\\?>",
                    kind: "keyword"
                },
                {
                    pattern: "\\$\\w+",
                    kind: "property"
                }
            ],
            keywords: "abstract and as break callable case catch class clone const continue declare default do echo else elseif empty enum endforeach endif endwhile extends final finally fn for foreach function global if implements include include_once instanceof interface isset list match namespace new or private protected public readonly require require_once return static switch throw trait try unset use var while yield",
            constants: "true false null TRUE FALSE NULL",
            types: "array bool float int iterable mixed never object string void"
        });
    }),
    define("powershell", "PowerShell", "ps1 psm1 psd1", createPowerShell),
    define("proto", "Protocol Buffers", "proto", function() {
        return createCode({
            keywords: "enum extend extensions import map message oneof option optional package public repeated required reserved returns rpc service stream syntax to",
            types: "bool bytes double fixed32 fixed64 float int32 int64 sfixed32 sfixed64 sint32 sint64 string uint32 uint64"
        });
    }),
    define("python", "Python", "py pyw pyi", function() {
        return createCode({
            comment: "#.*",
            hasLongComments: false,
            rules: [
                {
                    pattern: "^\\s*@[\\w.]+",
                    kind: "type"
                },
                {
                    pattern: "\\b[A-Za-z]{1,2}(?=[\"'])",
                    kind: "string"
                },
                TripleQuoted.rule,
                OtherTripleQuoted.rule
            ],
            keywords: "and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield",
            constants: "True False None self cls",
            types: "bool bytes complex dict float frozenset int list object set str tuple",
            modes: {
                ...TripleQuoted.modes,
                ...OtherTripleQuoted.modes
            }
        });
    }),
    define("r", "R", "r", function() {
        return createCode({
            comment: "#.*",
            hasLongComments: false,
            word: "[A-Za-z.][\\w.]*",
            keywords: "break else for function if in library next repeat require return while",
            constants: "TRUE FALSE NULL NA NaN Inf",
            usesCapitals: false
        });
    }),
    define("ruby", "Ruby", "rb rake gemspec podspec", function() {
        return createCode({
            comment: HashComment,
            hasLongComments: false,
            rules: [
                {
                    pattern: "(?<![\\w:]):[A-Za-z_]\\w*",
                    kind: "number"
                },
                {
                    pattern: "@{1,2}\\w+|\\$\\w+",
                    kind: "property"
                }
            ],
            word: "[A-Za-z_]\\w*[?!]?",
            keywords: "alias and attr_accessor attr_reader begin break case class def defined? do else elsif end ensure extend for if in include module next not or private protected public raise redo require require_relative rescue retry return super then undef unless until when while yield",
            constants: "true false nil self"
        });
    }, "brewfile gemfile podfile rakefile vagrantfile"),
    define("rust", "Rust", "rs", function() {
        return createCode({
            rules: [
                {
                    pattern: "#!?\\[[^\\]]*\\]",
                    kind: "type"
                },
                {
                    pattern: "'[a-z_]\\w*(?!')",
                    kind: "type"
                },
                {
                    pattern: "\\b\\w+!(?!=)",
                    kind: "function"
                }
            ],
            keywords: "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type union unsafe use where while",
            types: "bool char f32 f64 i8 i16 i32 i64 i128 isize str u8 u16 u32 u64 u128 usize"
        });
    }),
    define("scala", "Scala", "scala sc", function() {
        return createCode({
            rules: [
                Annotation,
                TripleQuoted.rule
            ],
            keywords: "abstract case catch class def do else enum extends extension final finally for given if implicit import lazy match new object override package private protected return sealed super then this throw trait try type using val var while with yield",
            modes: TripleQuoted.modes
        });
    }),
    define("shell", "Shell", "sh bash zsh ksh fish bashrc zshrc profile command", createShell),
    define("sql", "SQL", "sql psql ddl", function() {
        return createCode({
            comment: "--.*",
            ignoresCase: true,
            strings: [
                {
                    pattern: "'(?:''|[^'])*'?",
                    kind: "string"
                },
                {
                    pattern: "\"[^\"]*\"?|`[^`]*`?",
                    kind: "property"
                }
            ],
            keywords: "add all alter and any as asc auto_increment autoincrement begin between by cascade case check column commit constraint create cross database declare default delete desc distinct drop else end exists explain foreign from full function grant group having if ignore in index inner insert into is join key left like limit natural not offset on or order outer partition pragma primary procedure references rename replace returning revoke right rollback select set table temporary then to transaction trigger union unique update use using values view when where while with",
            types: "bigint binary bit blob bool boolean char date datetime decimal double enum float int integer json jsonb numeric real serial smallint text time timestamp tinyint uuid varchar",
            usesCapitals: false
        });
    }),
    define("swift", "Swift", "swift", function() {
        return createCode({
            rules: [
                Annotation,
                TripleQuoted.rule,
                {
                    pattern: "#[a-z]+",
                    kind: "keyword"
                }
            ],
            keywords: "actor any as associatedtype async await break case catch class continue convenience default defer deinit didSet do else enum extension fallthrough fileprivate final for func get guard if import in indirect infix init inout internal is lazy let mutating nonisolated open operator override private protocol public repeat required rethrows return set some static struct subscript super switch throw throws try typealias unowned var weak where while willSet",
            constants: "true false nil self Self",
            modes: TripleQuoted.modes
        });
    }),
    define("toml", "TOML", "toml lock", function() {
        return createSettingsFile("#.*");
    }),
    define("typescript", "TypeScript", "ts tsx mts cts", createScript),
    define("yaml", "YAML", "yaml yml", createYaml),
    define("zig", "Zig", "zig", function() {
        return createCode({
            hasLongComments: false,
            strings: [
                DoubleQuoted,
                SingleQuoted
            ],
            rules: [
                {
                    pattern: "@\\w+",
                    kind: "function"
                }
            ],
            keywords: "align allowzero and anyframe anytype asm async await break catch comptime const continue defer else enum errdefer error export extern fn for if inline noalias or orelse packed pub resume return struct suspend switch test threadlocal try union unreachable usingnamespace var volatile while",
            constants: "true false null undefined",
            types: "bool f16 f32 f64 i8 i16 i32 i64 isize type u8 u16 u32 u64 usize void"
        });
    })
];
/** A file without colors. */ var PlainText = "text";
var getLanguage = function getLanguage(id) {
    return Languages.find(function(language) {
        return language.id === id;
    });
};
var getLanguageName = function getLanguageName(id) {
    return getLanguage(id)?.name ?? "Plain text";
};
/** What the first line can tell, if the name of the file says nothing. */ var FirstLines = [
    [
        /^#!.*\b(?:ba|da|k|z)?sh\b/,
        "shell"
    ],
    [
        /^#!.*\bpython/,
        "python"
    ],
    [
        /^#!.*\b(?:bun|deno|node)\b/,
        "javascript"
    ],
    [
        /^#!.*\bruby/,
        "ruby"
    ],
    [
        /^#!.*\bperl/,
        "perl"
    ],
    [
        /^<\?php/,
        "php"
    ],
    [
        /^\s*<(?:\?xml|!doctype|html)\b/i,
        "html"
    ],
    [
        /^diff --git /,
        "diff"
    ]
];
/** The language of a file, from its name or its first line. */ function findLanguage(fileName, firstLine = "") {
    var name = fileName.toLowerCase();
    if (/\.log\.\d+$/.test(name)) return "log";
    var type = name.includes(".") && name.split(".").at(-1);
    return Languages.find(function({ types, files }) {
        return type ? types.includes(type) : files.includes(name);
    })?.id ?? FirstLines.find(function([pattern]) {
        return pattern.test(firstLine);
    })?.[1] ?? "text";
}
/** @returns Nothing for a file without colors. */ function createLanguageHighlighter(id) {
    var language = getLanguage(id);
    return language && createHighlighter(language.create());
}
//#endregion
//#region ../../myscripts/file-content-preview/value.ts
/** Something that the title bar and the page below both use. */ function createValue(value) {
    var listeners = /* @__PURE__ */ new Set();
    return {
        get: function get() {
            return value;
        },
        set (next) {
            value = next;
            for (var listener of [
                ...listeners
            ])listener();
        },
        subscribe (listener) {
            listeners.add(listener);
            return function() {
                listeners.delete(listener);
            };
        }
    };
}
var useValue = function useValue({ subscribe, get }) {
    return (0, _react().useSyncExternalStore)(subscribe, get);
};
//#endregion
//#region ../../myscripts/file-content-preview/choices.ts
/** The same for all links to a file, as new links have another end. */ var getFileKey = function getFileKey(url) {
    return url.split(/[?#]/)[0];
};
/** The languages that the user chose for files, until Discord restarts. */ var choices = createValue({});
/** @param id Nothing if the plugin should find the language itself. */ var chooseLanguage = function chooseLanguage(url, id) {
    return choices.set({
        ...choices.get(),
        [getFileKey(url)]: id
    });
};
var getLanguageId = function getLanguageId(url, fileName, firstLine) {
    return choices.get()[getFileKey(url)] ?? findLanguage(fileName, firstLine);
};
/** The language of a file in the preview, and what finds its colors. */ function useLanguage(url, fileName, firstLine) {
    var choice = useValue(choices)[getFileKey(url)];
    var found = (0, _react().useMemo)(function() {
        return findLanguage(fileName, firstLine);
    }, [
        fileName,
        firstLine
    ]);
    var id = choice ?? found;
    return {
        choice,
        found,
        highlight: (0, _react().useMemo)(function() {
            return createLanguageHighlighter(id);
        }, [
            id
        ])
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/painter.ts
var Folder = "veylcord-file-previews";
/** In milliseconds. A picture normally needs much less. */ var MaxTime = 8e3;
/** The start of all pictures of this type. */ var PngStart = "iVBORw0KGgo";
/**
* If nothing was drawn. A row of equal pixels needs almost no space, so this
* picture is much smaller than one with a text.
*/ var isEmpty = function isEmpty(png, { width, height }) {
    return png.length < width * height / 190 + 1200;
};
async function save(png, name) {
    var path = await _native().FileModule.writeFile("cache", `${Folder}/${name}.png`, png, "base64");
    return path.startsWith("file:") ? path : `file://${path}`;
}
/** Deletes the pictures of the last time. */ async function clearFolder() {
    try {
        await _native().FileModule.clearFolder("cache", Folder);
    } catch  {}
}
/** Draws pictures one after the other, while a chat is open. */ function createPainter() {
    var cleared = clearFolder();
    var listeners = /* @__PURE__ */ new Set();
    var jobs = [];
    /** The one that is on the screen now. */ var current;
    var count = 0;
    function remove(job) {
        var index = jobs.indexOf(job);
        if (index < 0) return false;
        jobs.splice(index, 1);
        if (current === job) current = void 0;
        for (var listener of [
            ...listeners
        ])listener();
        return true;
    }
    function draw(layout, colors, scale) {
        var size = {
            width: Math.round(layout.width * scale),
            height: Math.round(layout.height * scale)
        };
        return new Promise(function(resolve, reject) {
            var timer;
            var job = {
                id: ++count,
                layout,
                colors,
                size,
                start () {
                    current = job;
                    timer ??= setTimeout(function() {
                        if (remove(job)) reject(/* @__PURE__ */ new Error("The picture took too long"));
                    }, MaxTime);
                },
                finish (data) {
                    clearTimeout(timer);
                    if (!remove(job)) return;
                    var png = data.replace(/\s+/g, "");
                    if (!png.startsWith(PngStart) || isEmpty(png, size)) reject(/* @__PURE__ */ new Error("The picture is empty"));
                    else resolve(png);
                }
            };
            jobs.splice(jobs[0] && jobs[0] === current ? 1 : 0, 0, job);
            for (var listener of [
                ...listeners
            ])listener();
        }).then(async function(png) {
            await cleared;
            return {
                uri: await save(png, `${Date.now().toString(36)}-${++count}`),
                ...size,
                layout
            };
        });
    }
    return {
        draw,
        getJob: function getJob() {
            return jobs[0];
        },
        subscribe (listener) {
            listeners.add(listener);
            return function() {
                listeners.delete(listener);
            };
        }
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/cards.ts
/** How much of a file a chat downloads, in bytes. */ var StartSize = 16384;
/** How many files can download at the same time. */ var MaxDownloads = 3;
/** How many files stay in memory. */ var MaxFiles$1 = 200;
/** In milliseconds, before the plugin tries again after a problem. */ var RetryTime = 6e4;
/** The avatar and the space around a message. */ var ChatMargin = 88;
/** Computers have larger letters in chats than in lists. */ var ExtraTextSize = 2;
/** Runs some things at the same time, and the newest of the others next. */ function createQueue(size) {
    var waiting = [];
    var running = 0;
    return async function(run) {
        if (running >= size) await new Promise(function(resolve) {
            return waiting.push(resolve);
        });
        running++;
        try {
            return await run();
        } finally{
            running--;
            waiting.pop()?.();
        }
    };
}
/** Adds something, and forgets the oldest if there are too many. */ function remember(map, key, value) {
    map.delete(key);
    map.set(key, value);
    if (map.size > MaxFiles$1) map.delete(map.keys().next().value);
}
async function loadStart(url) {
    var reader = createReader(url, StartSize);
    await reader.readMore();
    reader.close();
    var { status, lines, size } = reader.getState();
    if (status !== "done" && status !== "waiting" && status !== "full") throw new Error(`The start of a file is missing (${status})`);
    var isWhole = status === "done";
    if (!isWhole && lines.length > 1) lines.pop();
    return {
        lines,
        size,
        part: isWhole || !size ? 1 : Math.min(1, StartSize / size)
    };
}
/** Makes the pictures for chats, and keeps them. */ function createCards(getSettings, onReady, onError) {
    var painter = createPainter();
    var download = createQueue(MaxDownloads);
    var starts = /* @__PURE__ */ new Map();
    /** Each one for its files in one look. */ var pictures = /* @__PURE__ */ new Map();
    /** The last picture of the same files, until a new one is there. */ var latest = /* @__PURE__ */ new Map();
    var waiting = /* @__PURE__ */ new Map();
    var failed = /* @__PURE__ */ new Map();
    function getStart(url) {
        var key = getFileKey(url);
        var start = starts.get(key);
        if (!start) {
            start = download(function() {
                return loadStart(url);
            });
            remember(starts, key, start);
            start.catch(function() {
                return starts.delete(key);
            });
        }
        return start;
    }
    /** What changes how a picture looks. */ function getLook() {
        var { width, height, fontScale = 1 } = _reactnative().Dimensions.get("window");
        var { wraps, textSize } = getSettings();
        return {
            colors: getCardColors(),
            textSize: Math.round((textSize + ExtraTextSize) * fontScale),
            width: Math.round(Math.min(480, Math.max(220, Math.min(width, height) - ChatMargin))),
            wraps
        };
    }
    async function create(files, { colors, textSize, width, wraps }) {
        var layout = layOutCard(await Promise.all(files.map(async function({ url, fileName }) {
            var start = await getStart(url);
            var language = getLanguageId(url, fileName, start.lines[0]);
            return {
                ...start,
                name: fileName,
                about: start.size === void 0 ? "" : showSize(start.size),
                highlight: createLanguageHighlighter(language)
            };
        })), width, textSize, wraps);
        var scale = Math.min(3, Math.max(2, _reactnative().PixelRatio.get()));
        return painter.draw(layout, colors, scale);
    }
    /** Starts to make a picture, if it isn't there yet. */ function get(files, place) {
        var look = getLook();
        var names = files.map(function({ url }) {
            return getFileKey(url);
        }).join("\n");
        var languages = files.map(function({ url, fileName }) {
            return getLanguageId(url, fileName);
        });
        var key = JSON.stringify([
            names,
            languages,
            look
        ]);
        var picture = pictures.get(key);
        if (picture) return picture;
        var places = waiting.get(key);
        if (places) places.set(place.messageId, place);
        else if (Date.now() - (failed.get(key) ?? 0) > RetryTime) {
            failed.delete(key);
            waiting.set(key, /* @__PURE__ */ new Map([
                [
                    place.messageId,
                    place
                ]
            ]));
            create(files, look).then(function(picture) {
                remember(pictures, key, picture);
                remember(latest, names, picture);
            }, function(error) {
                failed.set(key, Date.now());
                onError(error);
            }).finally(function() {
                var places = waiting.get(key);
                waiting.delete(key);
                if (places && pictures.has(key)) onReady([
                    ...places.values()
                ]);
            });
        }
        return latest.get(names);
    }
    return {
        get,
        painter
    };
}
//#endregion
//#region ../../myscripts/file-content-preview/touch.tsx
/** In milliseconds, between the touch and what Discord tells about it. */ var MaxAge = 3e3;
var gestures;
var getGestures = function getGestures() {
    return gestures ??= (0, _finders1().lookupModule)((0, _filters().withProps)("Gesture", "GestureDetector"))[0];
};
var last = {
    x: 0,
    y: 0,
    time: 0
};
/** The last touch in a chat, if it was just now. */ var getLastTouch = function getLastTouch() {
    return Date.now() - last.time < MaxAge ? last : void 0;
};
/**
* Remembers where the user touches what is inside.
*
* It ends right after the start of each touch, so it doesn't change what
* happens with them.
*/ function TouchArea({ children }) {
    var { Gesture, GestureDetector } = getGestures();
    var gesture = (0, _react().useMemo)(function() {
        return Gesture.Tap().maxDuration(1).runOnJS(true).onBegin(function({ absoluteX: x, absoluteY: y }) {
            last = {
                x,
                y,
                time: Date.now()
            };
        });
    }, []);
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(GestureDetector, {
        gesture,
        children
    });
}
var canTrackTouches = function canTrackTouches() {
    return !!getGestures();
};
//#endregion
//#region ../../myscripts/file-content-preview/chat.tsx
/** Where Discord has the parts of a chat that the plugin changes. */ var Paths$1 = {
    content: "modules/messages/native/renderer/createMessageContent.tsx",
    rows: "modules/messages/native/hooks/useRowManager.tsx",
    taps: "modules/messages/native/handlers/handleMessagesTapImage.tsx",
    chat: "modules/chat/native/Chat.android.tsx"
};
/** A message with more files shows the others as before. */ var MaxFiles = 3;
/** How many chats and messages the plugin remembers. */ var MaxChats = 8;
var MaxMessages = 500;
/** In milliseconds. Pictures that are ready together change the chat once. */ var RedrawDelay = 50;
/** Pictures and videos, which Android puts next to each other. */ var isMedia = function isMedia({ attachmentType }) {
    return attachmentType === "image" || attachmentType === "video";
};
/**
* Shows files in chats as computers do, with the start of their text.
*
* Android draws the messages, so there's no component to change. It knows
* pictures, and so the plugin gives it a picture of the file.
*/ function addCards({ cleanup, logger }, getSettings, { isText, open, openInBrowser }) {
    /** The messages that have a picture now. */ var shown = /* @__PURE__ */ new Map();
    var chats = /* @__PURE__ */ new Map();
    var changed = /* @__PURE__ */ new Map();
    var isPlanned = false;
    var logError = function logError(error) {
        return logger.error("Could not show a file in the chat", error);
    };
    var cards = createCards(getSettings, redraw, logError);
    /** Makes messages new, after something about their files changed. */ function redraw(places) {
        for (var { channelId, messageId } of places){
            var ids = changed.get(channelId) ?? /* @__PURE__ */ new Set();
            changed.set(channelId, ids.add(messageId));
        }
        if (isPlanned) return;
        isPlanned = true;
        setTimeout(function() {
            isPlanned = false;
            for (var [channelId, updateMessageIds] of changed)try {
                chats.get(channelId)?.({
                    updateMessageIds,
                    isAnimated: false
                });
            } catch (error) {
                logError(error);
            }
            changed.clear();
        }, RedrawDelay);
    }
    function addCard({ message, isInlineReplyPreview, renderContentOnly }, content) {
        var { id: messageId, channel_id: channelId } = message;
        shown.delete(messageId);
        var { attachments } = content;
        if (!getSettings().isInChat || !attachments?.length || isInlineReplyPreview || renderContentOnly || attachments.some(isMedia)) return;
        var texts = attachments.filter(function({ url, filename, isSpoiler, isObscure }) {
            return /^https?:/.test(url ?? "") && !!filename && isText(filename) && !isSpoiler && !isObscure;
        }).slice(0, MaxFiles);
        if (!texts.length) return;
        var files = texts.map(function({ url, filename }) {
            return {
                url,
                fileName: filename
            };
        });
        var place = {
            channelId,
            messageId
        };
        var picture = cards.get(files, place);
        if (!picture) return;
        content.attachments = attachments.flatMap(function(attachment) {
            if (!texts.includes(attachment)) return [
                attachment
            ];
            if (attachment !== texts[0]) return [];
            return [
                {
                    ...attachment,
                    url: picture.uri,
                    width: picture.width,
                    height: picture.height,
                    attachmentType: "image",
                    textPreviewLabel: void 0,
                    textPreviewHint: void 0
                }
            ];
        });
        shown.set(messageId, {
            files,
            picture,
            place
        });
        if (shown.size > MaxMessages) shown.delete(shown.keys().next().value);
    }
    /** @returns If the tap was on a picture of this plugin. */ function press({ id, type, layout }) {
        var card = type === "attachment" ? shown.get(id) : void 0;
        if (!card) return false;
        var { files, picture } = card;
        var touch = getLastTouch();
        var index = 0;
        var button = "open";
        if (touch && layout?.width && layout.height) ({ index, button } = findButton(picture.layout, (touch.x - layout.x) / layout.width * picture.layout.width, (touch.y - layout.y) / layout.height * picture.layout.height));
        var file = files[index];
        if (button === "more") openCardMenu({
            ...file,
            onOpen: function onOpen() {
                return open(file);
            },
            onChooseLanguage: function onChooseLanguage() {
                return open(file, true);
            },
            onOpenInBrowser: function onOpenInBrowser() {
                return openInBrowser(file.url);
            }
        });
        else open(file, button === "language");
        return true;
    }
    function changeContent(exports1) {
        cleanup((0, _patcher().instead)(exports1, "default", function([options], createContent) {
            var content = createContent(options);
            try {
                addCard(options, content);
            } catch (error) {
                logError(error);
            }
            return content;
        }));
    }
    function changeRows(exports1) {
        cleanup((0, _patcher().instead)(exports1, "default", function([options], useRowManager) {
            var manager = useRowManager(options);
            var { channelId } = options;
            if (channelId) {
                chats.delete(channelId);
                chats.set(channelId, manager.updateRows);
                if (chats.size > MaxChats) chats.delete(chats.keys().next().value);
            }
            return manager;
        }));
    }
    function changeTaps(exports1) {
        cleanup((0, _patcher().instead)(exports1, "handleMessagesTapImage", function([options], original) {
            try {
                if (press(options.tapImageData)) return;
            } catch (error) {
                logError(error);
            }
            return original(options);
        }));
    }
    /** Chats that were open before stay as they are, as they would start again. */ var isNew = /* @__PURE__ */ new WeakMap();
    function changeChat({ default: Chat }) {
        cleanup((0, _jsxruntime().insteadJSX)(Chat, function([type, props, key], jsx$1) {
            var { ref, children } = props;
            var chat = {
                ...props,
                children: /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_jsxruntime1().Fragment, {
                    children: [
                        children,
                        /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(PictureDrawer, {
                            onError: logError,
                            painter: cards.painter
                        })
                    ]
                })
            };
            if (!ref || typeof ref !== "object" || !canTrackTouches()) return jsx$1(type, chat, key);
            if (!isNew.has(ref)) isNew.set(ref, !ref.current);
            return isNew.get(ref) ? jsx$1(TouchArea, {
                children: jsx$1(type, chat)
            }, key) : jsx$1(type, chat, key);
        }));
    }
    cleanup((0, _finders().getModuleWithImportedPath)(Paths$1.content, changeContent), (0, _finders().getModuleWithImportedPath)(Paths$1.rows, changeRows), (0, _finders().getModuleWithImportedPath)(Paths$1.taps, changeTaps), (0, _finders().getModuleWithImportedPath)(Paths$1.chat, changeChat), choices.subscribe(function() {
        var all = choices.get();
        redraw([
            ...shown.values()
        ].filter(function({ files }) {
            return files.some(function({ url }) {
                return getFileKey(url) in all;
            });
        }).map(function({ place }) {
            return place;
        }));
    }), function() {
        redraw([
            ...shown.values()
        ].map(function({ place }) {
            return place;
        }));
        shown.clear();
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/file-types.ts
/** Text files that aren't in Discord's own list, and have no colors. */ var MoreTypes = new Set("bak csv diz gitattributes gitignore hcl ics lrc lst m3u m3u8 nfo opml prisma pub rst sbv sln smali sol srt strings sub sum tf theme tsv txt url vcf vtt".split(" "));
/** Files that have a name, but no ending. */ var TextNames = new Set("authors brewfile changelog codeowners contributors copying dockerfile gemfile jenkinsfile license makefile notice podfile procfile rakefile readme todo vagrantfile version".split(" "));
/** Pictures, sounds, videos, and others that never have text. */ var OtherTypes = new Set("3gp 7z aab aac aar ai apk apks avi avif blend bmp br bz2 class dat db deb dex dll dmg doc docx eot epub exe fbx flac flv gif gz heic heif ico ipa iso jar jpeg jpg jxl m4a m4v mid midi mkv mov mp3 mp4 mpeg mpg msi obb odt oga ogg ogv opus otf pdf png ppt pptx psd pyc rar rpm so sqlite stl tar tgz tif tiff ttf wasm wav webm webp wma wmv woff woff2 xapk xls xlsx xz zip zst".split(" "));
var getType = function getType(name) {
    var lower = name.toLowerCase();
    return lower.slice(lower.lastIndexOf(".") + 1);
};
/** Reads the types that the user added, such as `.abc, xyz`. */ var parseTypes = function parseTypes(types) {
    return types.toLowerCase().split(/[\s,;]+/).map(function(type) {
        return type.replace(/^[.*]+/, "");
    }).filter(Boolean);
};
/**
* @param isKnown Discord's own check, which only knows lowercase names.
* @param moreTypes The types that the user added.
*/ function isTextFile(name, isKnown, moreTypes = "") {
    if (!name) return false;
    var type = getType(name);
    if (findLanguage(name) !== "text") return true;
    if (!name.includes(".")) return TextNames.has(type);
    return isKnown(name.toLowerCase()) || MoreTypes.has(type) || parseTypes(moreTypes).includes(type);
}
/** If it makes sense to look into a file of an unknown type. */ var canHaveText = function canHaveText(name, contentType) {
    return !OtherTypes.has(getType(name)) && !/^(audio|font|image|video)\//.test(contentType ?? "");
};
/** The name of a file from its address. */ function getFileName(url) {
    var name = url.split(/[?#]/)[0].split("/").pop();
    try {
        return decodeURIComponent(name);
    } catch  {
        return name;
    }
}
//#endregion
//#region ../../myscripts/file-content-preview/MenuItems.tsx
/** The files in a message, and in the ones that it forwards. */ var getFiles = function getFiles({ attachments, messageSnapshots }) {
    return [
        ...attachments ?? [],
        ...(messageSnapshots ?? []).flatMap(function({ message }) {
            return message?.attachments ?? [];
        })
    ];
};
/** One entry for each file, in the menu of a message. */ function MenuItems({ files, onOpen }) {
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRowGroup, {
        hasIcons: true,
        children: files.map(function(file, i) {
            return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRow, {
                icon: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_TableRowAssetIcon().default, {
                    name: "FileIcon"
                }),
                label: "Preview file",
                onPress: function onPress() {
                    _actions().ActionSheetActionCreators.hideActionSheet();
                    onOpen(file);
                },
                subLabel: file.filename
            }, file.id ?? i);
        })
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/menu.ts
var MaxDepth = 6;
/**
* Adds an element after the groups of a menu.
*
* The groups are the first list of children, below wrappers with one child.
* Returns the same menu if it has no such list.
*/ function addToMenu(menu, added) {
    return addBelow(menu, added, MaxDepth) ?? menu;
}
function addBelow(node, added, depth) {
    if (!depth || !(0, _react().isValidElement)(node)) return;
    var { children } = node.props;
    if (Array.isArray(children)) return (0, _react().cloneElement)(node, void 0, ...children, added);
    var child = addBelow(children, added, depth - 1);
    return child && (0, _react().cloneElement)(node, void 0, child);
}
//#endregion
//#region ../../myscripts/file-content-preview/LanguageList.tsx
/** Changes the colors of a file, like the button `<>` on computers. */ function LanguageList({ choice, found, onChoose, onClose }) {
    var styles = useStyles();
    var [query, setQuery] = (0, _react().useState)("");
    var words = query.trim().toLowerCase();
    var options = [
        {
            name: `Automatic (${getLanguageName(found)})`,
            types: ""
        },
        {
            id: PlainText,
            name: getLanguageName(PlainText),
            types: "txt"
        },
        ...Languages.map(function({ id, name, types }) {
            return {
                id,
                name,
                types: types.join(" ")
            };
        })
    ].filter(function({ name, types }) {
        return `${name} ${types}`.toLowerCase().includes(words);
    });
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
        style: styles.page,
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
                style: styles.topBar,
                children: [
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
                        style: styles.grow,
                        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_SearchInput().default, {
                            onChange: setQuery,
                            value: query
                        })
                    }),
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(IconButton, {
                        icon: "XSmallIcon",
                        label: "Close",
                        onPress: onClose
                    })
                ]
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().FlatList, {
                data: options,
                keyExtractor: function keyExtractor({ id = "" }) {
                    return id;
                },
                keyboardShouldPersistTaps: "handled",
                ListEmptyComponent: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                    color: "text-muted",
                    style: [
                        styles.centerText,
                        {
                            padding: 24
                        }
                    ],
                    variant: "text-md/medium",
                    children: "No language has this name."
                }),
                renderItem: function renderItem({ item: { id, name } }) {
                    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().Pressable, {
                        accessibilityRole: "button",
                        accessibilityState: {
                            selected: id === choice
                        },
                        onPress: function onPress() {
                            return onChoose(id);
                        },
                        style: styles.languageRow,
                        children: [
                            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                                color: "text-default",
                                style: styles.grow,
                                variant: "text-md/medium",
                                children: name
                            }),
                            id === choice && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Image, {
                                source: (0, _assets().getAssetIdByName)("CheckmarkSmallIcon", "png"),
                                style: styles.icon
                            })
                        ]
                    });
                },
                style: {
                    flex: 1
                }
            })
        ]
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/Row.tsx
var createRow = function createRow() {
    return (0, _react().memo)(function FilePreviewRow({ line, number, text, start, spans, marks, isSelected, styles, onPress, onLongPress }) {
        return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().Pressable, {
            onLongPress: function onLongPress1() {
                return onLongPress(line);
            },
            onPress: function onPress1() {
                return onPress(line);
            },
            style: [
                styles.row,
                isSelected && styles.selected
            ],
            children: [
                number !== void 0 && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Text, {
                    allowFontScaling: false,
                    numberOfLines: 1,
                    style: styles.number,
                    children: number
                }),
                /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Text, {
                    allowFontScaling: false,
                    ellipsizeMode: "clip",
                    numberOfLines: 1,
                    style: styles.text,
                    children: getPieces(start, text.length, spans, marks).map(function(piece) {
                        var part = showTabs(text.slice(piece.start, piece.end));
                        var style = getStyle(piece, styles);
                        return style ? /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Text, {
                            style,
                            children: part
                        }, piece.start) : part;
                    })
                })
            ]
        });
    });
};
var Row;
/** Rows only draw again if something in them changed. */ var getRow = function getRow() {
    return Row ??= createRow();
};
function getStyle({ kind, mark }, { kinds, mark: marked, currentMark }) {
    var color = kind && kinds[kind];
    if (!mark) return color;
    return mark.isCurrent ? currentMark : [
        color,
        marked
    ];
}
//#endregion
//#region ../../myscripts/file-content-preview/Scrollbar.tsx
var MinSize = 36;
/** The space above and below it. */ var Margin = 4;
/** Easier to hold than the bar itself, which is thin. */ var TouchWidth = 24;
/**
* Shows which part of the file is on the screen, like on computers.
*
* The user can also move it, as a long file has a long way to its end.
*/ function Scrollbar({ offset, height, contentHeight, getOffset, onScroll }) {
    var styles = useStyles();
    var start = (0, _react().useRef)({
        finger: 0,
        offset: 0
    });
    var room = height - 8;
    var size = Math.min(room, Math.max(MinSize, room * height / Math.max(height, contentHeight)));
    var way = room - size;
    var distance = Math.max(1, contentHeight - height);
    var canMove = function canMove() {
        return way > 0;
    };
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
        pointerEvents: "box-none",
        style: styles.scrollbarArea,
        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Animated.View, {
            onMoveShouldSetResponder: canMove,
            onResponderGrant: function onResponderGrant({ nativeEvent: { pageY } }) {
                start.current = {
                    finger: pageY,
                    offset: getOffset()
                };
            },
            onResponderMove: function onResponderMove({ nativeEvent: { pageY } }) {
                var moved = (pageY - start.current.finger) / way;
                var next = start.current.offset + moved * distance;
                onScroll(Math.min(distance, Math.max(0, next)));
            },
            onResponderTerminationRequest: function onResponderTerminationRequest() {
                return false;
            },
            onStartShouldSetResponder: canMove,
            style: {
                width: TouchWidth,
                height: size,
                transform: [
                    {
                        translateY: offset.interpolate({
                            inputRange: [
                                0,
                                distance
                            ],
                            outputRange: [
                                Margin,
                                Margin + way
                            ],
                            extrapolate: "clamp"
                        })
                    }
                ]
            },
            children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
                style: styles.scrollbar
            })
        })
    });
}
/** In milliseconds. The app stays smooth while it searches. */ var StepTime = 8;
var TypingDelay = 200;
/** Finds a text in lines. Capital letters make no difference. */ function createSearch(query) {
    var matches = [];
    var pattern = new RegExp(query.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"), "gi");
    var line = 0;
    return {
        /** Always the same list, which gets longer. */ matches,
        /** In characters. */ size: query.length,
        /**
		* Goes on for some milliseconds.
		*
		* @param end The first line that it can't look at yet.
		* @returns If there is more to do.
		*/ run (lines, end, time) {
            var stop = Date.now() + time;
            for(var i = 1; line < end; i++){
                if (matches.length >= 2e3) return false;
                find(lines[line], line);
                line++;
                if (i % 64 === 0 && Date.now() > stop) return true;
            }
            return false;
        }
    };
    function find(text, line) {
        pattern.lastIndex = 0;
        var match = pattern.exec(text);
        while(match && matches.length < 2e3){
            matches.push({
                line,
                start: match.index
            });
            match = pattern.exec(text);
        }
    }
}
/** Searches the file, and downloads the rest of it meanwhile. */ function useSearch(reader, query) {
    var [result, setResult] = (0, _react().useState)();
    (0, _react().useEffect)(function() {
        if (!query) return;
        var search = createSearch(query);
        var timer = setTimeout(step, TypingDelay);
        function step() {
            timer = void 0;
            var { status, lines } = reader.getState();
            var end = status === "done" || status === "full" ? lines.length : lines.length - 1;
            var hasMore = search.run(lines, end, StepTime);
            var count = search.matches.length;
            var isRunning = hasMore || count < 2e3 && (status === "loading" || status === "waiting");
            setResult(function(last) {
                return last?.search === search && last.count === count && last.isRunning === isRunning ? last : {
                    query,
                    search,
                    count,
                    isRunning
                };
            });
            if (hasMore) timer = setTimeout(step, 0);
            else if (isRunning) reader.readMore();
        }
        var unsubscribe = reader.subscribe(function() {
            timer ??= setTimeout(step, 0);
        });
        return function() {
            unsubscribe();
            clearTimeout(timer);
        };
    }, [
        reader,
        query
    ]);
    return result?.query === query ? result : {
        query,
        count: 0,
        isRunning: !!query
    };
}
var NoMarks$1 = [];
/** The matches in one row, with places that count from its start. */ function getMarks({ matches, size }, current, line, start, end) {
    var low = 0;
    var high = matches.length;
    while(low < high){
        var middle = low + high >> 1;
        var match = matches[middle];
        if (match.line < line || match.line === line && match.start + size <= start) low = middle + 1;
        else high = middle;
    }
    var marks = [];
    for(; low < matches.length; low++){
        var match1 = matches[low];
        if (match1.line !== line || match1.start >= end) break;
        marks.push({
            start: Math.max(0, match1.start - start),
            end: Math.min(end, match1.start + size) - start,
            isCurrent: match1 === current
        });
    }
    return marks.length ? marks : NoMarks$1;
}
//#endregion
//#region ../../myscripts/file-content-preview/Lines.tsx
/** Android gets slow if one row has many thousands of letters. */ var MaxColumns = 400;
/** How many letters decide how wide one is. */ var SampleSize = 100;
/** Downloads more if there are fewer screens than this below. */ var ScreensAhead = 4;
/** Letters of other fonts can be a bit wider than planned. */ var Slack = 1.1;
/** The space above the first line, and next to the text. */ var Padding = 16;
var NoMarks = [];
var NoSpans = [];
function Lines({ file: { lines }, settings: { wraps, hasNumbers, textSize }, highlight, search, current, selection, onSelect, onNeedMore }) {
    var colors = useStyles();
    var { fontScale = 1 } = (0, _reactnative().useWindowDimensions)();
    var [area, setArea] = (0, _react().useState)({
        width: 0,
        height: 0
    });
    var [sample, setSample] = (0, _react().useState)();
    var list = (0, _react().useRef)(null);
    var sideways = (0, _react().useRef)(null);
    var layout = (0, _react().useRef)(void 0);
    /** What is at the top of the screen. */ var top = (0, _react().useRef)({
        offset: 0,
        line: 0,
        start: 0
    });
    var [offset] = (0, _react().useState)(function() {
        return new (_reactnative()).Animated.Value(0);
    });
    var fontSize = textSize * fontScale;
    var rowHeight = _reactnative().PixelRatio.roundToNearestPixel(fontSize * 1.5);
    var letterWidth = sample ? sample.width / sample.size * fontSize : 0;
    var isReady = letterWidth > 0 && area.width > 0 && area.height > 0;
    var numberWidth = hasNumbers ? Math.max(3, String(lines.length).length) * letterWidth + 24 : Padding;
    var columns = wraps && isReady ? Math.min(MaxColumns, Math.max(8, Math.floor((area.width - numberWidth - Padding) / letterWidth))) : MaxColumns;
    if (isReady) {
        if (layout.current?.columns !== columns) layout.current = {
            columns,
            rows: createRows()
        };
        addRows(layout.current.rows, lines, columns);
    }
    var rows = layout.current?.rows ?? createRows();
    var contentHeight = rows.lines.length * rowHeight + 32;
    var width = wraps ? area.width : Math.max(area.width, numberWidth + (rows.widest + 2) * letterWidth * Slack);
    var textWidth = wraps ? (columns + 2) * letterWidth * Slack : width - numberWidth;
    var styles = (0, _react().useMemo)(function() {
        var font = {
            ...colors.code,
            fontSize,
            lineHeight: rowHeight,
            includeFontPadding: false
        };
        var palette = getPalette(Number((0, _reactnative().processColor)(colors.area.backgroundColor)));
        return {
            row: {
                flexDirection: "row",
                height: rowHeight,
                paddingLeft: hasNumbers ? 0 : numberWidth
            },
            number: {
                ...colors.number,
                ...font,
                width: numberWidth,
                paddingRight: 12,
                textAlign: "right"
            },
            text: {
                ...colors.text,
                ...font,
                width: textWidth
            },
            selected: colors.selected,
            mark: colors.mark,
            currentMark: colors.currentMark,
            kinds: Object.fromEntries(Object.entries(palette).map(function([kind, color]) {
                return [
                    kind,
                    {
                        color
                    }
                ];
            }))
        };
    }, [
        colors,
        fontSize,
        rowHeight,
        numberWidth,
        textWidth,
        hasNumbers
    ]);
    var scrollTo = function scrollTo(offset) {
        return list.current?.scrollToOffset({
            offset,
            animated: false
        });
    };
    (0, _react().useLayoutEffect)(function() {
        var { offset, line, start } = top.current;
        sideways.current?.scrollTo({
            x: 0,
            animated: false
        });
        if (offset) scrollTo(findRow(rows, line, start) * rowHeight + Padding);
    }, [
        columns,
        rowHeight
    ]);
    (0, _react().useEffect)(function() {
        if (!current || !isReady) return;
        var { line, start } = current;
        var row = findRow(rows, line, start);
        scrollTo(Math.max(0, Padding + row * rowHeight - area.height / 3));
        var x = getTextWidth(lines[line], rows.starts[row], start) * letterWidth;
        sideways.current?.scrollTo({
            x: wraps || x < area.width / 2 ? 0 : x - area.width / 4,
            animated: false
        });
    }, [
        current,
        isReady
    ]);
    function readAhead() {
        var below = contentHeight - top.current.offset - area.height;
        if (isReady && below < area.height * ScreensAhead) onNeedMore();
    }
    (0, _react().useEffect)(readAhead);
    var selectionRef = (0, _react().useRef)(selection);
    selectionRef.current = selection;
    var startSelection = (0, _react().useCallback)(function(line) {
        return onSelect({
            from: line,
            to: line
        });
    }, [
        onSelect
    ]);
    var changeSelection = (0, _react().useCallback)(function(line) {
        var { current: _$current } = selectionRef;
        if (_$current) onSelect({
            from: _$current.from,
            to: line
        });
    }, [
        onSelect
    ]);
    var Row = getRow();
    function renderRow({ index }) {
        var line = rows.lines[index];
        var start = rows.starts[index];
        var text = lines[line];
        var end = rows.lines[index + 1] === line ? rows.starts[index + 1] : text.length;
        return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Row, {
            isSelected: !!selection && line >= Math.min(selection.from, selection.to) && line <= Math.max(selection.from, selection.to),
            line,
            marks: search ? getMarks(search, current, line, start, end) : NoMarks,
            number: hasNumbers ? start ? "" : String(line + 1) : void 0,
            onLongPress: startSelection,
            onPress: changeSelection,
            start,
            styles,
            text: text.slice(start, end),
            spans: highlight?.(lines, line) ?? NoSpans
        });
    }
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
        onLayout: function onLayout({ nativeEvent: { layout } }) {
            return setArea({
                width: layout.width,
                height: layout.height
            });
        },
        style: colors.area,
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
                importantForAccessibility: "no-hide-descendants",
                pointerEvents: "none",
                style: {
                    position: "absolute",
                    flexDirection: "row",
                    width: 5e3,
                    opacity: 0
                },
                children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().Text, {
                    allowFontScaling: false,
                    onLayout: function onLayout({ nativeEvent: { layout } }) {
                        return setSample({
                            size: fontSize * SampleSize,
                            width: layout.width
                        });
                    },
                    style: [
                        colors.code,
                        {
                            fontSize
                        }
                    ],
                    children: "0".repeat(SampleSize)
                })
            }),
            isReady && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().ScrollView, {
                horizontal: true,
                ref: sideways,
                scrollEnabled: !wraps,
                children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().VirtualizedList, {
                    contentContainerStyle: {
                        paddingVertical: Padding
                    },
                    data: rows,
                    getItem: function getItem(_, index) {
                        return index;
                    },
                    getItemCount: function getItemCount(data) {
                        return data.lines.length;
                    },
                    getItemLayout: function getItemLayout(_, index) {
                        return {
                            index,
                            length: rowHeight,
                            offset: Padding + rowHeight * index
                        };
                    },
                    initialNumToRender: Math.ceil(area.height / rowHeight),
                    keyExtractor: function keyExtractor(index) {
                        return String(index);
                    },
                    maxToRenderPerBatch: 30,
                    onScroll: function onScroll({ nativeEvent: { contentOffset } }) {
                        var y = Math.max(0, contentOffset.y);
                        var row = Math.min(Math.max(0, Math.floor((y - Padding) / rowHeight)), rows.lines.length - 1);
                        offset.setValue(y);
                        top.current = {
                            offset: y,
                            line: rows.lines[row] ?? 0,
                            start: rows.starts[row] ?? 0
                        };
                        readAhead();
                    },
                    ref: list,
                    renderItem: renderRow,
                    scrollEventThrottle: 16,
                    showsVerticalScrollIndicator: false,
                    style: {
                        width,
                        height: area.height
                    },
                    windowSize: 5
                })
            }),
            isReady && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Scrollbar, {
                contentHeight,
                getOffset: function getOffset() {
                    return top.current.offset;
                },
                height: area.height,
                offset,
                onScroll: scrollTo
            })
        ]
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/settings.ts
var TextSizes = [
    {
        label: "Small",
        size: 10
    },
    {
        label: "Normal",
        size: 12
    },
    {
        label: "Large",
        size: 14
    },
    {
        label: "Very large",
        size: 17
    },
    {
        label: "Huge",
        size: 20
    }
];
var Defaults = {
    isInChat: true,
    opensOnTap: true,
    isInMenu: true,
    wraps: true,
    hasNumbers: false,
    textSize: 12,
    moreTypes: ""
};
/** The next larger or smaller size, if there is one. */ var getNextSize = function getNextSize(size, step) {
    return TextSizes[TextSizes.findIndex(function(option) {
        return option.size === size;
    }) + step]?.size;
};
var useSettings = function useSettings(storage) {
    return {
        ...Defaults,
        ...storage.use()
    };
};
//#endregion
//#region ../../myscripts/file-content-preview/Content.tsx
/** The page below the title. */ function Content({ url, fileName, reader, storage, searching, choosing, onOpenInBrowser, onClose }) {
    var styles = useStyles();
    var settings = useSettings(storage);
    var file = (0, _react().useSyncExternalStore)(reader.subscribe, reader.getState);
    var isSearching = useValue(searching);
    var isChoosing = useValue(choosing);
    var [query, setQuery] = (0, _react().useState)("");
    var [position, setPosition] = (0, _react().useState)(0);
    var [selection, setSelection] = (0, _react().useState)();
    var { search, count, isRunning } = useSearch(reader, isSearching ? query : "");
    var { status, lines, problem } = file;
    var { choice, found, highlight } = useLanguage(url, fileName, lines[0]);
    var menu = useMenu(reader, storage, onOpenInBrowser);
    var readMore = function readMore() {
        return void reader.readMore();
    };
    if (isChoosing) return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(LanguageList, {
        choice,
        found,
        onChoose: function onChoose(id) {
            chooseLanguage(url, id);
            choosing.set(false);
        },
        onClose: function onClose() {
            return choosing.set(false);
        }
    });
    if (status === "not-text") return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Notice, {
        button: "Open in browser",
        onPress: onOpenInBrowser,
        text: "This isn't a text file, so there is nothing to read here."
    });
    if (lines.length === 1 && !lines[0]) {
        if (status === "failed") return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Notice, {
            button: "Try again",
            onPress: readMore,
            text: `The file couldn't be loaded. ${problem}`
        });
        if (status === "done") return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Notice, {
            text: "This file is empty."
        });
        return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().View, {
            style: [
                styles.page,
                styles.center
            ],
            children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().ActivityIndicator, {
                size: "large"
            })
        });
    }
    function copySelection({ from, to }) {
        if (copyLines(lines.slice(Math.min(from, to), Math.max(from, to) + 1))) setSelection(void 0);
    }
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
        style: styles.page,
        children: [
            isSearching && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(SearchBar, {
                count,
                isRunning,
                onChange: function onChange(text) {
                    setQuery(text);
                    setPosition(0);
                },
                onMove: function onMove(step) {
                    return setPosition((position + step + count) % count);
                },
                position,
                query
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(PartBar, {
                file,
                onRetry: readMore
            }),
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Lines, {
                current: search?.matches[position],
                file,
                highlight,
                onNeedMore: function onNeedMore() {
                    if (status === "waiting") readMore();
                },
                onSelect: setSelection,
                search,
                selection,
                settings
            }),
            selection ? /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(SelectionBar, {
                count: Math.abs(selection.to - selection.from) + 1,
                onCancel: function onCancel() {
                    return setSelection(void 0);
                },
                onCopy: function onCopy() {
                    return copySelection(selection);
                }
            }) : /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(FileBar, {
                file,
                fileName,
                menu,
                onChooseLanguage: function onChooseLanguage() {
                    return choosing.set(true);
                },
                onClose
            })
        ]
    });
}
function useMenu(reader, storage, onOpenInBrowser) {
    var { wraps, hasNumbers, textSize } = useSettings(storage);
    return (0, _react().useMemo)(function() {
        var larger = getNextSize(textSize, 1);
        var smaller = getNextSize(textSize, -1);
        var look = [
            {
                label: wraps ? "Don't wrap long lines" : "Wrap long lines",
                action: function action() {
                    return void storage.set({
                        wraps: !wraps
                    });
                }
            },
            {
                label: hasNumbers ? "Hide line numbers" : "Show line numbers",
                action: function action() {
                    return void storage.set({
                        hasNumbers: !hasNumbers
                    });
                }
            }
        ];
        if (larger) look.push({
            label: "Larger text",
            action: function action() {
                return void storage.set({
                    textSize: larger
                });
            }
        });
        if (smaller) look.push({
            label: "Smaller text",
            action: function action() {
                return void storage.set({
                    textSize: smaller
                });
            }
        });
        return [
            look,
            [
                {
                    label: "Copy everything",
                    action: function action() {
                        return void copyFile(reader);
                    }
                },
                {
                    label: "Open in browser",
                    action: onOpenInBrowser
                }
            ]
        ];
    }, [
        wraps,
        hasNumbers,
        textSize
    ]);
}
function Notice({ text, button, onPress }) {
    var styles = useStyles();
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_reactnative().View, {
        style: [
            styles.page,
            styles.center
        ],
        children: [
            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Text, {
                color: "text-muted",
                style: styles.centerText,
                variant: "text-md/medium",
                children: text
            }),
            button && /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.Button, {
                onPress,
                text: button,
                variant: "secondary"
            })
        ]
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/PreviewWindow.tsx
/** The same one as Discord's own preview has. */ var WindowKey = "PlaintextFilePreview";
var getParts = function getParts() {
    return _design().Design;
};
var getModalActions = function getModalActions() {
    return (0, _finders().lookupModuleWithImportedPath)("actions/ModalActionCreators.tsx")[0]?.default;
};
var close = function close() {
    return getModalActions()?.popWithKey(WindowKey);
};
/** Shows a file. Returns if Discord still has everything for it. */ function openWindow(props) {
    var actions = getModalActions();
    var parts = getParts();
    if (!actions || !parts.Modal || !parts.ContextMenu || !parts.HeaderActionButton || !parts.getHeaderCloseButton) return false;
    actions.pushLazy(Promise.resolve({
        default: PreviewWindow
    }), props, WindowKey);
    return true;
}
function PreviewWindow({ url, isChoosing, ...props }) {
    var { Modal, getHeaderCloseButton } = getParts();
    var [reader] = (0, _react().useState)(function() {
        return createReader(url);
    });
    var [searching] = (0, _react().useState)(function() {
        return createValue(false);
    });
    var [choosing] = (0, _react().useState)(function() {
        return createValue(isChoosing);
    });
    (0, _react().useEffect)(function() {
        reader.readMore();
        return reader.close;
    }, [
        reader
    ]);
    var screens = (0, _react().useMemo)(function() {
        return {
            PREVIEW: {
                title: "File preview",
                headerLeft: getHeaderCloseButton(close),
                headerRight: function headerRight() {
                    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(SearchButton, {
                        searching
                    });
                },
                render: function render() {
                    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Content, {
                        ...props,
                        choosing,
                        onClose: close,
                        reader,
                        searching,
                        url
                    });
                }
            }
        };
    }, [
        reader
    ]);
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(Modal, {
        initialRouteName: "PREVIEW",
        screens
    });
}
function SearchButton({ searching }) {
    var { HeaderActionButton } = getParts();
    var isSearching = useValue(searching);
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(HeaderActionButton, {
        accessibilityLabel: isSearching ? "Close search" : "Search",
        onPress: function onPress() {
            return searching.set(!isSearching);
        },
        source: (0, _assets().getAssetIdByName)(isSearching ? "XSmallIcon" : "MagnifyingGlassIcon", "png")
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/SettingsPage.tsx
function SettingsPage({ api: { jsonStorage } }) {
    var settings = useSettings(jsonStorage);
    return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_Page().default, {
        spacing: 0,
        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_reactnative().ScrollView, {
            keyboardShouldPersistTaps: "handled",
            style: {
                flex: 1
            },
            children: /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_design().Design.Stack, {
                spacing: 24,
                style: {
                    paddingBottom: 32
                },
                children: [
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRowGroup, {
                        title: "Chats",
                        children: /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableSwitchRow, {
                            label: "Files with their text",
                            onValueChange: function onValueChange(isInChat) {
                                return jsonStorage.set({
                                    isInChat
                                });
                            },
                            subLabel: "Shows the start of text files in chats, like Discord on computers. Downloads up to 16 KB of each one. Open the chat again to see the change.",
                            value: settings.isInChat
                        })
                    }),
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_design().Design.TableRowGroup, {
                        title: "Open files",
                        children: [
                            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableSwitchRow, {
                                label: "Tap on a text file",
                                onValueChange: function onValueChange(opensOnTap) {
                                    return jsonStorage.set({
                                        opensOnTap
                                    });
                                },
                                subLabel: "Opens the preview, and not the browser. The preview has a button for the browser.",
                                value: settings.opensOnTap
                            }),
                            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableSwitchRow, {
                                label: "Menu of messages",
                                onValueChange: function onValueChange(isInMenu) {
                                    return jsonStorage.set({
                                        isInMenu
                                    });
                                },
                                subLabel: "Hold a message with a file to find its preview. This also works for files of an unknown type.",
                                value: settings.isInMenu
                            })
                        ]
                    }),
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsxs)(_design().Design.TableRowGroup, {
                        title: "Text",
                        children: [
                            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableSwitchRow, {
                                label: "Wrap long lines",
                                onValueChange: function onValueChange(wraps) {
                                    return jsonStorage.set({
                                        wraps
                                    });
                                },
                                subLabel: "If this is off, you can move the text to the side.",
                                value: settings.wraps
                            }),
                            /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableSwitchRow, {
                                label: "Line numbers",
                                onValueChange: function onValueChange(hasNumbers) {
                                    return jsonStorage.set({
                                        hasNumbers
                                    });
                                },
                                value: settings.hasNumbers
                            })
                        ]
                    }),
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRadioGroup, {
                        defaultValue: String(settings.textSize),
                        onChange: function onChange(size) {
                            return jsonStorage.set({
                                textSize: Number(size)
                            });
                        },
                        title: "Text size",
                        children: TextSizes.map(function({ label, size }) {
                            return /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TableRadioRow, {
                                label,
                                value: String(size)
                            }, size);
                        })
                    }),
                    /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(_design().Design.TextInput, {
                        defaultValue: settings.moreTypes,
                        description: "The plugin knows hundreds of types. If yours is missing, write its ending here. Open the chat again to see the change.",
                        label: "More types of text files",
                        onChange: function onChange(moreTypes) {
                            return jsonStorage.set({
                                moreTypes
                            });
                        },
                        placeholder: "abc, xyz"
                    })
                ]
            })
        })
    });
}
//#endregion
//#region ../../myscripts/file-content-preview/index.tsx
/** Where Discord has the parts that the plugin changes. */ var Paths = {
    types: "modules/messages/PlaintextFilePreviewHelpers.tsx",
    opener: "modules/media/native/openPlaintextFilePreview.tsx",
    taps: "components_native/chat/contentHandlers.tsx",
    menu: "modules/messages/native/long_press/LongPressMessageActionSheet.tsx"
};
/** Files that aren't sent yet have another kind of address. */ var isOnline = function isOnline(url) {
    return /^https?:/.test(url ?? "");
};
var file_content_preview_default = plugin({
    jsonStorage: {
        load: true,
        default: Defaults
    },
    start ({ cleanup, jsonStorage, logger }) {
        var getSettings = function getSettings() {
            return {
                ...Defaults,
                ...jsonStorage.cache
            };
        };
        var isKnown = function isKnown() {
            return false;
        };
        var handlers;
        var openLink;
        /** The next window starts with the list of languages. */ var isChoosing = false;
        var isText = function isText(fileName) {
            return isTextFile(fileName, isKnown, getSettings().moreTypes);
        };
        var openInBrowser = function openInBrowser(url) {
            return openLink ? openLink({
                nativeEvent: {
                    data: {
                        attachmentUrl: url
                    }
                }
            }) : _reactnative().Linking.openURL(url);
        };
        function openFile({ url, fileName }) {
            var startsWithLanguages = isChoosing;
            isChoosing = false;
            return openWindow({
                url,
                fileName: fileName || getFileName(url),
                storage: jsonStorage,
                isChoosing: startsWithLanguages,
                onOpenInBrowser: function onOpenInBrowser() {
                    return openInBrowser(url);
                }
            });
        }
        /** Goes through Discord, as it knows how to get a new link. */ function showFile({ url, fileName }, startsWithLanguages = false) {
            isChoosing = startsWithLanguages;
            if (handlers) handlers.onTapAttachmentTextPreview({
                nativeEvent: {
                    data: {
                        attachmentUrl: url,
                        fileName
                    }
                }
            });
            else openFile({
                url,
                fileName
            });
        }
        function changeTypes(exports1) {
            isKnown = exports1.isPlaintextPreviewableFile;
            cleanup((0, _patcher().instead)(exports1, "isPlaintextPreviewableFile", function([fileName], original) {
                return original(fileName) || isText(fileName);
            }));
        }
        function changeOpener(exports1) {
            cleanup((0, _patcher().instead)(exports1, "openPlaintextFilePreview", function([file], original) {
                return isOnline(file.url) && openFile(file) || original(file);
            }));
        }
        function changeTaps({ contentHandlers }) {
            handlers = contentHandlers;
            openLink = contentHandlers.onTapAttachmentLink;
            cleanup((0, _patcher().instead)(contentHandlers, "onTapAttachmentLink", function([event], original) {
                var { attachmentUrl: url, fileName } = event.nativeEvent?.data ?? {};
                if (!isOnline(url) || !getSettings().opensOnTap) return original(event);
                var name = fileName || getFileName(url);
                return isText(name) ? showFile({
                    url,
                    fileName: name
                }) : original(event);
            }));
        }
        function changeMenu(exports1) {
            cleanup((0, _patcher().instead)(exports1, "default", function(args, original) {
                var menu = original(...args);
                var [{ message }] = args;
                if (!message || !getSettings().isInMenu) return menu;
                var files = getFiles(message).filter(function({ url, filename = "", content_type }) {
                    return isOnline(url) && (isText(filename) || canHaveText(filename, content_type));
                });
                if (!files.length) return menu;
                return addToMenu(menu, /* @__PURE__ */ (0, (_jsxruntime1()).jsx)(MenuItems, {
                    files,
                    onOpen: function onOpen({ url = "", filename = "" }) {
                        return showFile({
                            url,
                            fileName: filename
                        });
                    }
                }, "FILE_CONTENT_PREVIEW"));
            }));
        }
        cleanup((0, _finders().getModuleWithImportedPath)(Paths.types, changeTypes), (0, _finders().getModuleWithImportedPath)(Paths.opener, changeOpener), (0, _finders().getModuleWithImportedPath)(Paths.taps, changeTaps), (0, _finders().getModuleWithImportedPath)(Paths.menu, changeMenu));
        addCards({
            cleanup,
            logger
        }, getSettings, {
            isText,
            open: showFile,
            openInBrowser
        });
    },
    SettingsComponent: SettingsPage
});
return exports;
})({"@veylcord/discord/utils/modules/finders": function () { return veylcord.discord.utils.modules.finders; }, "@veylcord/patcher": function () { return veylcord.patcher; }, "react-native": function () { return veylcord.react.ReactNative; }, "@veylcord/react/jsx-runtime": function () { return veylcord.react.jsxRuntime; }, "@veylcord/components/TableRowAssetIcon": function () { return { default: veylcord.components.TableRowAssetIcon }; }, "@veylcord/discord/actions": function () { return veylcord.discord.actions; }, "@veylcord/discord/design": function () { return veylcord.discord.design; }, "@veylcord/externals/react-native-clipboard": function () { return veylcord.externals.ReactNativeClipboard; }, "react/jsx-runtime": function () { return veylcord.react.ReactJSXRuntime; }, "react": function () { return Object.create(veylcord.react.React, { default: { value: veylcord.react.React } }); }, "@veylcord/discord/common/tokens": function () { return veylcord.discord.common.tokens; }, "@veylcord/modules/finders": function () { return veylcord.modules.finders; }, "@veylcord/modules/finders/filters": function () { return veylcord.modules.finders.filters; }, "@veylcord/components/SearchInput": function () { return { default: veylcord.components.SearchInput }; }, "@veylcord/assets": function () { return veylcord.assets; }, "@veylcord/discord/flux": function () { return veylcord.discord.flux; }, "@veylcord/discord/native": function () { return veylcord.discord.native; }, "@veylcord/components/Page": function () { return { default: veylcord.components.Page }; }})