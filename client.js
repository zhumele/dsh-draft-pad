/**
 * Draft pad — browser half.
 *
 * A right-sidebar tab for writing a draft away from the composer, so an
 * unfinished message cannot leave on a stray Enter. The draft is highlighted as
 * Markdown, code or plain text while you type, is written to this computer's
 * local storage shortly after you stop typing, and leaves in one click through
 * the copy button.
 *
 * Reaches the Sidebar through its public path only: the tab type into
 * `ctx.sidebarRightTabs`, the body into the keyed `sidebar.right.pane.tab` seat
 * and the chip title into `sidebar.right.pane.tab.title`, both under the
 * definition's `id`. Nothing here touches the Sidebar's store, its panes or its
 * layout.
 */
window.__ModuleLoader__.load({
  id: '@dsh-local/draft-pad',
  factory(require) {
    'use strict';

    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    /** This package: the tab type's identity and the browser module key. */
    const PACKAGE = '@dsh-local/draft-pad';
    /** This package's copy namespace. */
    const NS = 'draftPad';
    /** The tab kind this plugin owns; no other type may claim it. */
    const KIND = PACKAGE + ':draft';
    /** Plugin-owned storage key, separate from the Sidebar's per-session layouts. */
    const STORAGE_KEY = 'dsh.draft-pad.' + PACKAGE;
    /** Highlighting is skipped above this many characters, so a huge paste cannot stall typing. */
    const MAX_HIGHLIGHT = 60000;
    /** Above this many highlight runs the plain text is drawn instead. */
    const MAX_RUNS = 4000;
    /** Auto-open gives up after this many retries (about four seconds). */
    const MAX_OPEN_ATTEMPTS = 24;

    /* ------------------------------------------------------------------ *
     * Copy                                                               *
     * ------------------------------------------------------------------ */

    const EN = {
      'tab.title': 'Draft pad',
      'guide.title': 'Draft pad',
      'guide.description': 'Write a draft and copy it when it is ready.',
      'format.label': 'Draft format',
      'format.text': 'Plain text',
      'format.markdown': 'Markdown',
      'format.javascript': 'JavaScript',
      'format.json': 'JSON',
      'format.python': 'Python',
      'format.html': 'HTML',
      'format.xml': 'XML',
      'format.css': 'CSS',
      'format.shell': 'Shell',
      'format.sql': 'SQL',
      'editor.placeholder': 'Write a draft here. It is saved on this computer as you type.',
      'action.copy': 'Copy',
      'action.beautify': 'Beautify',
      'action.beautify.title': 'Format the draft for readability',
      'status.saving': 'Saving…',
      'status.saved': 'Saved',
      'status.savedAt': 'Saved at {time}',
      'status.error': 'Could not save on this computer',
      'status.copied': 'Copied to clipboard',
      'status.copyFailed': 'Copy failed: the draft is selected — press Ctrl/Cmd+C to copy it',
      'status.highlightOff': 'Highlighting paused for a large draft',
      'status.beautified': 'Beautified',
      'status.beautifyFailed': 'Could not beautify; check the format issue below',
      'issue.title': 'Format issue',
      'issue.json': 'Invalid JSON at line {line}, column {column}',
      'issue.xml.tag': 'Unclosed tag <{tag}>',
      'issue.xml.mismatch': 'Expected </{expected}> but found </{found}>',
      'issue.xml.extra': 'Unexpected closing tag </{tag}>',
      'issue.xml.attr': 'Attribute value must be quoted',
      'issue.xml.name': 'Invalid tag or attribute name',
      'issue.xml.malformed': 'Malformed XML',
      'issue.css.brace': 'Unbalanced braces',
      'issue.css.paren': 'Unbalanced parentheses',
      'issue.css.string': 'Unterminated string or comment',
      'issue.bracket': 'Unbalanced brackets',
      'issue.string': 'Unterminated string or comment',
      'issue.quote': 'Unterminated quote',
    };

    const ZH = {
      'tab.title': '草稿纸',
      'guide.title': '草稿纸',
      'guide.description': '在这里写草稿，写完一键复制。',
      'format.label': '草稿格式',
      'format.text': '纯文本',
      'format.markdown': 'Markdown',
      'format.javascript': 'JavaScript',
      'format.json': 'JSON',
      'format.python': 'Python',
      'format.html': 'HTML',
      'format.xml': 'XML',
      'format.css': 'CSS',
      'format.shell': 'Shell',
      'format.sql': 'SQL',
      'editor.placeholder': '在这里写草稿，边写边保存在本机。',
      'action.copy': '复制',
      'action.beautify': '美化',
      'action.beautify.title': '将草稿格式化，提升可读性',
      'status.saving': '保存中…',
      'status.saved': '已保存',
      'status.savedAt': '已保存 {time}',
      'status.error': '无法保存到本机',
      'status.copied': '已复制到剪贴板',
      'status.copyFailed': '复制失败：草稿已全选，请按 Ctrl/Cmd+C 手动复制',
      'status.highlightOff': '草稿过长，已暂停语法高亮',
      'status.beautified': '已美化',
      'status.beautifyFailed': '无法美化，请查看下方格式问题',
      'issue.title': '格式问题',
      'issue.json': 'JSON 在第 {line} 行第 {column} 列有误',
      'issue.xml.tag': '标签 <{tag}> 未闭合',
      'issue.xml.mismatch': '应为 </{expected}>，但实际是 </{found}>',
      'issue.xml.extra': '多余的闭合标签 </{tag}>',
      'issue.xml.attr': '属性值必须加引号',
      'issue.xml.name': '标签或属性名不合法',
      'issue.xml.malformed': 'XML 格式错误',
      'issue.css.brace': '大括号不匹配',
      'issue.css.paren': '小括号不匹配',
      'issue.css.string': '字符串或注释未结束',
      'issue.bracket': '括号不匹配',
      'issue.string': '字符串或注释未结束',
      'issue.quote': '引号未结束',
    };

    /** Formats the toolbar offers, in display order; the id is the stored value. */
    const FORMATS = [
      { id: 'markdown', key: 'format.markdown' },
      { id: 'text', key: 'format.text' },
      { id: 'javascript', key: 'format.javascript' },
      { id: 'json', key: 'format.json' },
      { id: 'python', key: 'format.python' },
      { id: 'html', key: 'format.html' },
      { id: 'xml', key: 'format.xml' },
      { id: 'css', key: 'format.css' },
      { id: 'shell', key: 'format.shell' },
      { id: 'sql', key: 'format.sql' },
    ];
    const FORMAT_IDS = FORMATS.map(format => format.id);
    const DEFAULT_FORMAT = 'markdown';

    /* ------------------------------------------------------------------ *
     * Highlighting                                                       *
     *                                                                    *
     * A small self-contained tokenizer: no network, no extra module. It  *
     * emits runs of { text, cls } and the body renders them as spans     *
     * coloured by the host's --shiki-token-* palette, so light and dark  *
     * themes switch without this plugin owning a colour.                 *
     * ------------------------------------------------------------------ */

    const RE_SPACE = /\s+/y;
    const RE_IDENT = /[A-Za-z_$][A-Za-z0-9_$]*/y;
    const RE_NUMBER = /(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/y;
    const RE_PUNCT = /[{}()\[\];:,.+\-*/%=<>!&|^~?]/y;
    const RE_TAG = /[A-Za-z][A-Za-z0-9:._-]*/y;
    const RE_ATTR = /[^\s=>/"']+/y;
    const RE_HEX = /[0-9a-fA-F]{3,8}/y;

    const RE_MD_FENCE = /^(\s{0,3})(`{3,}|~{3,})/;
    const RE_MD_HEADING = /^#{1,6}(\s|$)/;
    const RE_MD_QUOTE = /^(\s*>+\s?)/;
    const RE_MD_LIST = /^(\s*(?:[-*+]|\d+[.)])\s+)/;
    const RE_MD_RULE = /^\s{0,3}(?:[-*_]\s*){3,}$/;

    const RE_MD_CODE = /`[^`\n]*`/y;
    const RE_MD_BOLD = /\*\*[^*\n]+\*\*|__[^_\n]+__/y;
    const RE_MD_LINK = /!?\[[^\]\n]*\]\([^)\n]*\)/y;
    const RE_MD_ITALIC = /\*[^*\n]+\*|_[^_\n]+_/y;
    const RE_MD_URL = /https?:\/\/[^\s)<>\]]+/y;

    const CODE_LANGS = {
      javascript: {
        keywords: new Set([
          'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
          'declare', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally',
          'for', 'from', 'function', 'get', 'if', 'implements', 'import', 'in', 'instanceof', 'interface',
          'let', 'namespace', 'new', 'null', 'of', 'private', 'protected', 'public', 'readonly', 'return',
          'satisfies', 'set', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof',
          'undefined', 'var', 'void', 'while', 'yield',
        ]),
        constants: new Set(['NaN', 'Infinity', 'globalThis']),
        line: '//',
        block: ['/*', '*/'],
        strings: ['"', "'", '`'],
      },
      json: {
        keywords: new Set(['true', 'false', 'null']),
        constants: new Set(),
        line: null,
        block: null,
        strings: ['"'],
      },
      python: {
        keywords: new Set([
          'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue',
          'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in',
          'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
          'self', 'match', 'case',
        ]),
        constants: new Set(),
        line: '#',
        block: null,
        strings: ['"""', "'''", '"', "'"],
      },
      shell: {
        keywords: new Set([
          'case', 'cd', 'do', 'done', 'elif', 'else', 'esac', 'eval', 'exec', 'exit', 'export', 'fi', 'for',
          'function', 'if', 'in', 'local', 'read', 'return', 'set', 'shift', 'source', 'then', 'trap',
          'unset', 'until', 'while', 'echo', 'printf', 'sudo',
        ]),
        constants: new Set(),
        line: '#',
        block: null,
        strings: ['"', "'"],
      },
      sql: {
        keywords: new Set([
          'ADD', 'ALL', 'ALTER', 'AND', 'AS', 'ASC', 'BEGIN', 'BETWEEN', 'BY', 'CASE', 'CAST', 'COMMIT',
          'CREATE', 'DELETE', 'DESC', 'DISTINCT', 'DROP', 'ELSE', 'END', 'EXISTS', 'FROM', 'GROUP', 'HAVING',
          'IN', 'INDEX', 'INNER', 'INSERT', 'INTO', 'IS', 'JOIN', 'KEY', 'LEFT', 'LIKE', 'LIMIT', 'NOT',
          'NULL', 'OFFSET', 'ON', 'OR', 'ORDER', 'OUTER', 'PRIMARY', 'RIGHT', 'ROLLBACK', 'SELECT', 'SET',
          'TABLE', 'THEN', 'UNION', 'UNIQUE', 'UPDATE', 'USING', 'VALUES', 'VIEW', 'WHEN', 'WHERE', 'WITH',
        ]),
        constants: new Set(),
        line: '--',
        block: ['/*', '*/'],
        strings: ["'", '"'],
      },
    };

    function sticky(expression, text, index) {
      expression.lastIndex = index;
      return expression.exec(text);
    }

    function isDigit(character) {
      return character >= '0' && character <= '9';
    }

    function isIdentStart(character) {
      return character !== '' && /[A-Za-z_$]/.test(character);
    }

    /** Accumulates runs; adjacent unclassified text shares one run. */
    function createRuns() {
      const runs = [];
      return {
        runs,
        plain(value) {
          if (!value) return;
          const last = runs[runs.length - 1];
          if (last !== undefined && last.cls === undefined) last.text += value;
          else runs.push({ text: value });
        },
        token(value, cls) {
          if (!value) return;
          if (cls === undefined || cls === null) {
            this.plain(value);
            return;
          }
          runs.push({ text: value, cls });
        },
      };
    }

    /** Whether an identifier ends at a call: only spaces and tabs may stand between it and `(`. */
    function isCall(text, index) {
      let cursor = index;
      while (cursor < text.length) {
        const character = text.charAt(cursor);
        if (character !== ' ' && character !== '\t') break;
        cursor += 1;
      }
      return text.charAt(cursor) === '(';
    }

    function scanString(text, index, quote, out) {
      const end = text.length;
      let cursor = index + quote.length;
      while (cursor < end) {
        const character = text.charAt(cursor);
        if (character === '\\') {
          cursor += 2;
          continue;
        }
        if (text.startsWith(quote, cursor)) {
          cursor += quote.length;
          break;
        }
        // A single-quote string ends with its line; a template literal or a
        // triple-quoted Python string may span lines.
        if (character === '\n' && quote !== '`' && quote.length === 1) break;
        cursor += 1;
      }
      const stop = Math.min(cursor, end);
      out.token(text.slice(index, stop), 'string');
      return stop;
    }

    /**
     * JSON-specific highlighter: a quoted string followed by `:` is a key and
     * gets its own colour, while string values keep the ordinary string token.
     */
    function scanJson(text, out) {
      const length = text.length;
      let index = 0;
      while (index < length) {
        const character = text.charAt(index);
        if (character === '"') {
          const stop = scanString(text, index, '"', out);
          // Reclassify this run as a key when the next non-space character is ':'.
          let cursor = stop;
          while (cursor < length && (text.charAt(cursor) === ' ' || text.charAt(cursor) === '\t')) cursor += 1;
          if (text.charAt(cursor) === ':') {
            const last = out.runs[out.runs.length - 1];
            if (last !== undefined && last.cls === 'string') last.cls = 'key';
          }
          index = stop;
          continue;
        }
        if (isDigit(character) || (character === '-' && isDigit(text.charAt(index + 1)))) {
          const number = sticky(RE_NUMBER, text, index);
          if (number !== null) {
            out.token(number[0], 'number');
            index += number[0].length;
            continue;
          }
        }
        if (isIdentStart(character)) {
          const identifier = sticky(RE_IDENT, text, index);
          const word = identifier === null ? character : identifier[0];
          out.token(word, word === 'true' || word === 'false' || word === 'null' ? 'keyword' : null);
          index += word.length;
          continue;
        }
        const space = sticky(RE_SPACE, text, index);
        if (space !== null) {
          out.plain(space[0]);
          index += space[0].length;
          continue;
        }
        out.token(character, 'punct');
        index += 1;
      }
    }

    function scanCode(text, conf, out) {
      const length = text.length;
      let index = 0;
      while (index < length) {
        const character = text.charAt(index);

        if (conf.line !== null && text.startsWith(conf.line, index)) {
          const end = text.indexOf('\n', index);
          const stop = end < 0 ? length : end;
          out.token(text.slice(index, stop), 'comment');
          index = stop;
          continue;
        }

        if (conf.block !== null && text.startsWith(conf.block[0], index)) {
          const end = text.indexOf(conf.block[1], index + conf.block[0].length);
          const stop = end < 0 ? length : end + conf.block[1].length;
          out.token(text.slice(index, stop), 'comment');
          index = stop;
          continue;
        }

        let quote = null;
        for (const candidate of conf.strings) {
          if (text.startsWith(candidate, index)) {
            quote = candidate;
            break;
          }
        }
        if (quote !== null) {
          index = scanString(text, index, quote, out);
          continue;
        }

        if (isDigit(character) || (character === '.' && isDigit(text.charAt(index + 1)))) {
          const number = sticky(RE_NUMBER, text, index);
          if (number !== null) {
            out.token(number[0], 'number');
            index += number[0].length;
            continue;
          }
        }

        if (isIdentStart(character)) {
          const identifier = sticky(RE_IDENT, text, index);
          const word = identifier === null ? character : identifier[0];
          const after = index + word.length;
          let cls = null;
          if (conf.keywords.has(word)) cls = 'keyword';
          else if (isCall(text, after)) cls = 'function';
          else if (conf.constants.has(word)) cls = 'constant';
          out.token(word, cls);
          index = after;
          continue;
        }

        const punctuation = sticky(RE_PUNCT, text, index);
        if (punctuation !== null) {
          out.token(punctuation[0], 'punct');
          index += 1;
          continue;
        }

        const space = sticky(RE_SPACE, text, index);
        if (space !== null) {
          out.plain(space[0]);
          index += space[0].length;
          continue;
        }

        out.plain(character);
        index += 1;
      }
    }

    function scanCss(text, out) {
      const length = text.length;
      let index = 0;
      while (index < length) {
        const character = text.charAt(index);

        if (text.startsWith('/*', index)) {
          const end = text.indexOf('*/', index + 2);
          const stop = end < 0 ? length : end + 2;
          out.token(text.slice(index, stop), 'comment');
          index = stop;
          continue;
        }

        if (character === '"' || character === "'") {
          index = scanString(text, index, character, out);
          continue;
        }

        if (character === '@') {
          const atRule = sticky(RE_IDENT, text, index + 1);
          if (atRule !== null) {
            out.token('@' + atRule[0], 'keyword');
            index += 1 + atRule[0].length;
            continue;
          }
        }

        if (character === '#') {
          const hex = sticky(RE_HEX, text, index + 1);
          const after = hex === null ? index + 1 : index + 1 + hex[0].length;
          const boundary = text.charAt(after);
          if (hex !== null && !/[A-Za-z0-9_-]/.test(boundary)) {
            out.token('#' + hex[0], 'number');
            index = after;
            continue;
          }
          const selector = sticky(RE_IDENT, text, index + 1);
          if (selector !== null) {
            out.token('#' + selector[0], 'function');
            index += 1 + selector[0].length;
            continue;
          }
        }

        if (character === '.' && isIdentStart(text.charAt(index + 1))) {
          const selector = sticky(RE_IDENT, text, index + 1);
          out.token('.' + selector[0], 'function');
          index += 1 + selector[0].length;
          continue;
        }

        if (isDigit(character) || (character === '.' && isDigit(text.charAt(index + 1)))) {
          const number = sticky(RE_NUMBER, text, index);
          if (number !== null) {
            let stop = index + number[0].length;
            while (stop < length && /[A-Za-z%]/.test(text.charAt(stop))) stop += 1;
            out.token(text.slice(index, stop), 'number');
            index = stop;
            continue;
          }
        }

        if (isIdentStart(character) || character === '-') {
          const identifier = sticky(RE_IDENT, text, index);
          if (identifier !== null) {
            let stop = index + identifier[0].length;
            let probe = stop;
            while (probe < length && (text.charAt(probe) === ' ' || text.charAt(probe) === '\t')) probe += 1;
            const property = text.charAt(probe) === ':';
            out.token(identifier[0], property ? 'param' : null);
            index = stop;
            continue;
          }
        }

        const punctuation = sticky(RE_PUNCT, text, index);
        if (punctuation !== null) {
          out.token(punctuation[0], 'punct');
          index += 1;
          continue;
        }

        const space = sticky(RE_SPACE, text, index);
        if (space !== null) {
          out.plain(space[0]);
          index += space[0].length;
          continue;
        }

        out.plain(character);
        index += 1;
      }
    }

    function scanHtml(text, out) {
      const length = text.length;
      let index = 0;
      while (index < length) {
        if (text.startsWith('<!--', index)) {
          const end = text.indexOf('-->', index + 4);
          const stop = end < 0 ? length : end + 3;
          out.token(text.slice(index, stop), 'comment');
          index = stop;
          continue;
        }

        if (text.charAt(index) === '<') {
          const closing = text.startsWith('</', index);
          const open = index + (closing ? 2 : 1);
          const tag = sticky(RE_TAG, text, open);
          if (tag !== null) {
            out.token(text.slice(index, open), 'punct');
            out.token(tag[0], 'keyword');
            let cursor = open + tag[0].length;
            while (cursor < length) {
              const character = text.charAt(cursor);
              if (character === '>') {
                out.token('>', 'punct');
                cursor += 1;
                break;
              }
              if (character === '/') {
                out.token('/', 'punct');
                cursor += 1;
                continue;
              }
              if (character === '"' || character === "'") {
                cursor = scanString(text, cursor, character, out);
                continue;
              }
              const attribute = sticky(RE_ATTR, text, cursor);
              if (attribute !== null) {
                out.token(attribute[0], 'param');
                cursor += attribute[0].length;
                continue;
              }
              out.plain(character);
              cursor += 1;
            }
            index = cursor;
            continue;
          }
        }

        const next = text.indexOf('<', index + 1);
        const stop = next < 0 ? length : next;
        out.plain(text.slice(index, stop));
        index = stop;
      }
    }

    function scanInline(text, out) {
      const length = text.length;
      let index = 0;
      while (index < length) {
        const code = sticky(RE_MD_CODE, text, index);
        if (code !== null) {
          out.token(code[0], 'code');
          index += code[0].length;
          continue;
        }
        const bold = sticky(RE_MD_BOLD, text, index);
        if (bold !== null) {
          out.token(bold[0], 'bold');
          index += bold[0].length;
          continue;
        }
        const link = sticky(RE_MD_LINK, text, index);
        if (link !== null) {
          out.token(link[0], 'link');
          index += link[0].length;
          continue;
        }
        const italic = sticky(RE_MD_ITALIC, text, index);
        if (italic !== null) {
          out.token(italic[0], 'italic');
          index += italic[0].length;
          continue;
        }
        const url = sticky(RE_MD_URL, text, index);
        if (url !== null) {
          out.token(url[0], 'link');
          index += url[0].length;
          continue;
        }
        out.plain(text.charAt(index));
        index += 1;
      }
    }

    function scanMarkdown(text, out) {
      const lines = text.split('\n');
      let fence = null;
      for (let position = 0; position < lines.length; position += 1) {
        const line = lines[position];
        const newline = position === lines.length - 1 ? '' : '\n';
        const opening = RE_MD_FENCE.exec(line);
        if (fence !== null) {
          if (opening !== null && line.trim().startsWith(fence)) {
            out.token(line, 'punct');
            fence = null;
          } else {
            out.token(line, 'code');
          }
          out.plain(newline);
          continue;
        }
        if (opening !== null) {
          fence = opening[2].charAt(0).repeat(3);
          out.token(line, 'punct');
          out.plain(newline);
          continue;
        }
        if (line === '') {
          out.plain(newline);
          continue;
        }
        if (RE_MD_HEADING.test(line)) {
          out.token(line, 'heading');
          out.plain(newline);
          continue;
        }
        if (RE_MD_RULE.test(line)) {
          out.token(line, 'punct');
          out.plain(newline);
          continue;
        }
        const quote = RE_MD_QUOTE.exec(line);
        if (quote !== null) {
          out.token(quote[1], 'punct');
          scanInline(line.slice(quote[1].length), out);
          out.plain(newline);
          continue;
        }
        const item = RE_MD_LIST.exec(line);
        if (item !== null) {
          out.token(item[1], 'punct');
          scanInline(line.slice(item[1].length), out);
          out.plain(newline);
          continue;
        }
        scanInline(line, out);
        out.plain(newline);
      }
    }

    /**
     * Tokenize a draft for display.
     * @param {string} text - the draft.
     * @param {string} lang - one of FORMATS ids.
     * @returns {{runs: Array<{text: string, cls?: string}>, paused: boolean}} the
     *   runs in source order, plus whether highlighting was skipped for size.
     */
    function highlightInfo(text, lang) {
      if (!text) return { runs: [], paused: false };
      if (text.length > MAX_HIGHLIGHT) return { runs: [{ text }], paused: true };
      const out = createRuns();
      if (lang === 'markdown') scanMarkdown(text, out);
      else if (lang === 'json') scanJson(text, out);
      else if (lang === 'html' || lang === 'xml') scanHtml(text, out);
      else if (lang === 'css') scanCss(text, out);
      else if (CODE_LANGS[lang] !== undefined) scanCode(text, CODE_LANGS[lang], out);
      else out.plain(text);
      if (out.runs.length > MAX_RUNS) return { runs: [{ text }], paused: true };
      return { runs: out.runs, paused: false };
    }

    /* ------------------------------------------------------------------ *
     * Beautify and validation                                            *
     *                                                                    *
     * Formats with a strict grammar (JSON, XML/HTML) are validated on    *
     * every edit; bracket and quote balance is checked for the code      *
     * languages. `beautify` never changes the meaning of the draft — it  *
     * only re-indents it — and returns null when the source is invalid.  *
     * ------------------------------------------------------------------ */

    /** Formats that get a Beautify button: everything except prose and plain text. */
    const BEAUTIFIABLE = new Set(['javascript', 'json', 'python', 'html', 'xml', 'css', 'shell', 'sql']);
    /** Formats with a real-time grammar check. */
    const VALIDATED = new Set(['javascript', 'json', 'python', 'html', 'xml', 'css', 'shell', 'sql']);
    const FORMAT_LIMIT = 200000;

    const VOID_TAGS = new Set([
      'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
      'param', 'source', 'track', 'wbr',
    ]);
    const SQL_CLAUSES = new Set([
      'SELECT', 'FROM', 'WHERE', 'GROUP', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET',
      'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE',
      'ALTER', 'DROP', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'UNION',
      'WITH', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'AND', 'OR', 'AS', 'BY',
    ]);
    const PAIRS = { '(': ')', '[': ']', '{': '}' };
    const CLOSERS = { ')': '(', ']': '[', '}': '{' };

    function lineColumn(text, position) {
      let line = 1;
      let column = 1;
      for (let index = 0; index < position && index < text.length; index += 1) {
        if (text.charAt(index) === '\n') {
          line += 1;
          column = 1;
        } else {
          column += 1;
        }
      }
      return { line, column };
    }

    /** Locate a JSON syntax error across V8 error-message variants. */
    function jsonIssue(text, error) {
      const message = error instanceof Error ? error.message : String(error);
      // Newer V8: "Unexpected token ... (line 3 column 5)".
      const lineMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
      if (lineMatch !== null) {
        return { key: 'issue.json', params: { line: Number(lineMatch[1]), column: Number(lineMatch[2]) } };
      }
      // Older V8: "at position N" (N is 0-based).
      const positionMatch = /position\s+(\d+)/i.exec(message);
      if (positionMatch !== null) {
        return { key: 'issue.json', params: lineColumn(text, Math.max(0, Number(positionMatch[1]) - 1)) };
      }
      // Newer V8 may quote the offending token; locate its last word in the text.
      const tokenMatch = /Unexpected token '?([^'\s,]+)'?/i.exec(message);
      if (tokenMatch !== null) {
        const at = text.indexOf(tokenMatch[1]);
        if (at >= 0) return { key: 'issue.json', params: lineColumn(text, at) };
      }
      return { key: 'issue.json', params: { line: 1, column: 1 } };
    }

    /** Parse JSON, returning either the formatted text or an issue descriptor. */
    function formatJson(text) {
      try {
        const value = JSON.parse(text);
        return { value: JSON.stringify(value, null, 2) };
      } catch (error) {
        return { issue: jsonIssue(text, error) };
      }
    }

    /** Split markup into tokens: <tag>, text, declaration or comment. */
    function markupTokens(text) {
      const tokens = [];
      let index = 0;
      while (index < text.length) {
        const lt = text.indexOf('<', index);
        if (lt < 0) {
          if (index < text.length) tokens.push({ type: 'text', raw: text.slice(index) });
          break;
        }
        if (lt > index) tokens.push({ type: 'text', raw: text.slice(index, lt) });
        if (text.startsWith('<!--', lt) || text.startsWith('<![CDATA[', lt)) {
          const isCdata = text.startsWith('<![CDATA[', lt);
          const closing = isCdata ? ']]>' : '-->';
          const end = text.indexOf(closing, lt + 4);
          const stop = end < 0 ? text.length : end + closing.length;
          tokens.push({ type: 'text', raw: text.slice(lt, stop) });
          index = stop;
          continue;
        }
        // Find the tag's closing '>' outside quoted attribute values.
        let gt = -1;
        let quote = '';
        for (let cursor = lt + 1; cursor < text.length; cursor += 1) {
          const character = text.charAt(cursor);
          if (quote !== '') {
            if (character === quote) quote = '';
          } else if (character === '"' || character === "'") {
            quote = character;
          } else if (character === '>') {
            gt = cursor;
            break;
          }
        }
        if (gt < 0) {
          tokens.push({ type: 'text', raw: text.slice(lt) });
          break;
        }
        const raw = text.slice(lt, gt + 1);
        if (raw.startsWith('<?') || raw.startsWith('<!')) tokens.push({ type: 'decl', raw });
        else if (raw.startsWith('</')) tokens.push({ type: 'close', name: tagName(raw.slice(2)), raw });
        else if (raw.endsWith('/>')) tokens.push({ type: 'self', raw });
        else tokens.push({ type: 'open', name: tagName(raw.slice(1)), raw });
        index = gt + 1;
      }
      return tokens;
    }

    function tagName(piece) {
      const match = /^([A-Za-z][A-Za-z0-9:._-]*)/.exec(piece.trim());
      return match === null ? '' : match[1];
    }

    /** Every attribute in a strict XML tag must be `name = "value"` or `name = 'value'`. */
    function validXmlAttributes(raw) {
      const content = raw.replace(/^<\/?/, '').replace(/\/?>$/, '').trim();
      const name = /^[A-Za-z][A-Za-z0-9:._-]*/.exec(content);
      let cursor = name === null ? 0 : name[0].length;
      while (cursor < content.length) {
        while (cursor < content.length && /\s/.test(content.charAt(cursor))) cursor += 1;
        if (cursor >= content.length) break;
        const attribute = /^[A-Za-z_:][A-Za-z0-9:._-]*/.exec(content.slice(cursor));
        if (attribute === null) return false;
        cursor += attribute[0].length;
        while (cursor < content.length && /\s/.test(content.charAt(cursor))) cursor += 1;
        if (content.charAt(cursor) !== '=') return false;
        cursor += 1;
        while (cursor < content.length && /\s/.test(content.charAt(cursor))) cursor += 1;
        const quote = content.charAt(cursor);
        if (quote !== '"' && quote !== "'") return false;
        const end = content.indexOf(quote, cursor + 1);
        if (end < 0) return false;
        cursor = end + 1;
      }
      return true;
    }

    /** Validate a tag stack; HTML is lenient about leftover open tags, XML is strict. */
    function validateMarkup(text, strict) {
      const stack = [];
      for (const token of markupTokens(text)) {
        if (token.type === 'open' || token.type === 'self') {
          if (token.name === '') return { key: 'issue.xml.name', params: {} };
          if (strict && !validXmlAttributes(token.raw)) return { key: 'issue.xml.attr', params: {} };
          if (token.type === 'open' && !VOID_TAGS.has(token.name.toLowerCase())) stack.push(token.name);
        } else if (token.type === 'close') {
          const expected = stack.pop();
          if (expected === undefined) return { key: 'issue.xml.extra', params: { tag: token.name } };
          if (expected !== token.name) {
            return { key: 'issue.xml.mismatch', params: { expected, found: token.name } };
          }
        }
      }
      if (strict && stack.length > 0) {
        return { key: 'issue.xml.tag', params: { tag: stack[stack.length - 1] } };
      }
      return null;
    }

    /** Re-indent markup; preserves text runs and declarations verbatim. */
    function formatMarkup(text) {
      const lines = [];
      let depth = 0;
      for (const token of markupTokens(text)) {
        if (token.type === 'text') {
          const content = token.raw.trim();
          if (content !== '') lines.push('  '.repeat(depth) + content);
        } else if (token.type === 'close') {
          depth = Math.max(0, depth - 1);
          lines.push('  '.repeat(depth) + token.raw);
        } else {
          lines.push('  '.repeat(depth) + token.raw);
          if (token.type === 'open' && !VOID_TAGS.has(token.name.toLowerCase())) depth += 1;
        }
      }
      return lines.join('\n');
    }

    /** Comment syntax per language, so `#` in shell URLs or `//` in Python math aren't mistaken for comments. */
    const COMMENTS = {
      javascript: { line: ['//'], block: ['/*', '*/'] },
      css: { line: [], block: ['/*', '*/'] },
      python: { line: ['#'], block: [] },
      shell: { line: ['#'], block: [] },
      sql: { line: ['--'], block: ['/*', '*/'] },
    };

    /** Tokenize code into strings, comments, brackets, words and whitespace. */
    function codeTokens(text, lang) {
      const rules = COMMENTS[lang] || { line: [], block: [] };
      const tokens = [];
      let index = 0;
      while (index < text.length) {
        const character = text.charAt(index);
        if (character === '"' || character === "'" || character === '`') {
          const quote = character;
          let cursor = index + 1;
          let closed = false;
          while (cursor < text.length) {
            if (text.charAt(cursor) === '\\') { cursor += 2; continue; }
            if (text.charAt(cursor) === quote) { closed = true; cursor += 1; break; }
            if (quote !== '`' && text.charAt(cursor) === '\n') break;
            cursor += 1;
          }
          tokens.push({ type: 'string', raw: text.slice(index, cursor), closed });
          index = cursor;
          continue;
        }
        let isLineComment = false;
        for (const marker of rules.line) {
          if (text.startsWith(marker, index)) { isLineComment = true; break; }
        }
        if (isLineComment) {
          const end = text.indexOf('\n', index);
          const stop = end < 0 ? text.length : end;
          tokens.push({ type: 'lineComment', raw: text.slice(index, stop) });
          index = stop;
          continue;
        }
        if (rules.block.length === 2 && text.startsWith(rules.block[0], index)) {
          const end = text.indexOf(rules.block[1], index + rules.block[0].length);
          const stop = end < 0 ? text.length : end + rules.block[1].length;
          tokens.push({ type: 'comment', raw: text.slice(index, stop), closed: end >= 0 });
          index = stop;
          continue;
        }
        // A `/` after `=`, `(`, `,`, `:` or `return` starts a JS regex literal,
        // whose brackets are part of the pattern, not code. Skip to its end.
        if (lang === 'javascript' && character === '/') {
          const previous = tokens.length > 0 ? tokens[tokens.length - 1] : null;
          const startsExpression = previous === null
            || (previous.type === 'punct' && ['=', '(', ',', ':', '['].indexOf(previous.raw) >= 0)
            || (previous.type === 'word' && previous.raw === 'return');
          if (startsExpression) {
            let cursor = index + 1;
            let inClass = false;
            let closed = false;
            while (cursor < text.length) {
              const current = text.charAt(cursor);
              if (current === '\\') { cursor += 2; continue; }
              if (current === '[') inClass = true;
              else if (current === ']') inClass = false;
              else if (current === '/' && !inClass) { closed = true; cursor += 1; break; }
              else if (current === '\n') break;
              cursor += 1;
            }
            tokens.push({ type: 'string', raw: text.slice(index, cursor), closed });
            index = cursor;
            continue;
          }
        }
        if (character === '{' || character === '}' || character === '(' || character === ')'
          || character === '[' || character === ']' || character === ';' || character === ','
          || character === ':' || character === '=') {
          tokens.push({ type: 'punct', raw: character });
          index += 1;
          continue;
        }
        if (/\s/.test(character)) {
          let cursor = index + 1;
          while (cursor < text.length && /\s/.test(text.charAt(cursor))) cursor += 1;
          tokens.push({ type: 'space', raw: text.slice(index, cursor) });
          index = cursor;
          continue;
        }
        let cursor = index;
        while (cursor < text.length) {
          const current = text.charAt(cursor);
          if (/[\s{}()\[\];,:=`'"\"]/.test(current)) break;
          let commentMark = false;
          for (const marker of rules.line) {
            if (text.startsWith(marker, cursor)) { commentMark = true; break; }
          }
          if (commentMark || (rules.block.length === 2 && text.startsWith(rules.block[0], cursor))) break;
          cursor += 1;
        }
        if (cursor === index) cursor += 1;
        tokens.push({ type: 'word', raw: text.slice(index, cursor) });
        index = cursor;
      }
      return tokens;
    }

    /** Bracket/quote/comment balance check shared by the code languages. */
    function validateCode(text, lang) {
      const stack = [];
      for (const token of codeTokens(text, lang)) {
        if (token.type === 'string' && !token.closed) return { key: 'issue.quote', params: {} };
        if (token.type === 'comment' && !token.closed) return { key: 'issue.string', params: {} };
        if (token.type !== 'punct') continue;
        const value = token.raw;
        if (PAIRS[value] !== undefined) stack.push(value);
        else if (CLOSERS[value] !== undefined) {
          const expected = stack.pop();
          if (expected !== CLOSERS[value]) return { key: 'issue.bracket', params: {} };
        }
      }
      if (stack.length > 0) return { key: 'issue.bracket', params: {} };
      return null;
    }

    /** Generic brace-based pretty printer for JavaScript and CSS. */
    function formatBraced(text, lang) {
      const tokens = codeTokens(text, lang).filter(token => token.type !== 'space');
      const lines = [''];
      let depth = 0;
      const append = (value, newline) => {
        lines[lines.length - 1] += value;
        if (newline) lines.push('  '.repeat(depth));
      };
      let pendingSpace = false;
      for (let position = 0; position < tokens.length; position += 1) {
        const token = tokens[position];
        const value = token.raw;
        if (token.type === 'lineComment' || token.type === 'comment') {
          if (pendingSpace) { append(' ', false); pendingSpace = false; }
          append(value.trim(), true);
          continue;
        }
        if (token.type === 'string' || token.type === 'word') {
          if (pendingSpace && lines[lines.length - 1].trim() !== '') append(' ', false);
          append(value, false);
          pendingSpace = true;
          continue;
        }
        if (value === '=') {
          append(' = ', false);
          pendingSpace = false;
        } else if (value === '{') {
          append(pendingSpace ? '{' : '{', true);
          depth += 1;
          lines[lines.length - 1] = '  '.repeat(depth);
          pendingSpace = false;
        } else if (value === '}') {
          depth = Math.max(0, depth - 1);
          const current = lines[lines.length - 1];
          if (current.trim() === '') {
            lines[lines.length - 1] = '  '.repeat(depth) + '}';
          } else {
            append('}', false);
          }
          pendingSpace = false;
        } else if (value === ';') {
          append(';', true);
          pendingSpace = false;
        } else if (value === ',') {
          append(', ', false);
          pendingSpace = false;
        } else if (value === ':') {
          // A space after ':' only for property/object values inside a block;
          // selectors like `a:hover` and `:root` stay tight.
          const next = tokens[position + 1];
          const valueContext = depth > 0 && next !== undefined
            && (next.type === 'string' || next.type === 'word');
          append(valueContext ? ': ' : ':', false);
          pendingSpace = false;
        } else if (value === '(' || value === '[') {
          append(value, false);
          pendingSpace = false;
        } else if (value === ')' || value === ']') {
          append(value, false);
          pendingSpace = true;
        }
      }
      // Only trim trailing spaces; do not collapse blank lines, which would
      // glue a trailing comment to the following statement.
      return lines.join('\n').replace(/[ \t]+$/gm, '').trim();
    }

    /** Indentation normalizer for Python: one level per trailing colon. */
    function formatPython(text) {
      const dedent = new Set(['elif', 'else', 'except', 'finally', 'case']);
      const lines = [];
      let depth = 0;
      for (const raw of text.split('\n')) {
        const line = raw.trim();
        if (line === '') { lines.push(''); continue; }
        const first = line.split(/\s/)[0];
        if (dedent.has(first)) depth = Math.max(0, depth - 1);
        lines.push('    '.repeat(depth) + line);
        // Only a colon outside a comment opens a new block.
        const withoutComment = line.split('#')[0].trimEnd();
        if (withoutComment.endsWith(':')) depth += 1;
      }
      return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    /** Major SQL clause starters that begin a new line (multi-word clauses handled as units). */
    const SQL_BREAKS = new Set([
      'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET',
      'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'CREATE TABLE',
      'ALTER TABLE', 'DROP TABLE', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN',
      'OUTER JOIN', 'JOIN', 'UNION', 'UNION ALL', 'WITH',
    ]);
    /** Uppercase keywords outside string literals, and break before major clauses. */
    function formatSql(text) {
      // Split into quoted-string / plain segments so literals stay untouched.
      const segments = text.split(/('(?:[^']|'')*')/g);
      let result = '';
      for (const segment of segments) {
        if (segment.startsWith("'")) {
          if (result.trim() !== '' && !/[\s(]$/.test(result)) result += ' ';
          result += segment;
          continue;
        }
        const words = segment.replace(/\s+/g, ' ').trim().split(' ').filter(word => word !== '');
        for (let index = 0; index < words.length; index += 1) {
          let word = words[index];
          const upper = word.toUpperCase();
          // Combine two-word clauses such as GROUP BY / ORDER BY / INSERT INTO.
          const nextUpper = index + 1 < words.length ? words[index + 1].toUpperCase() : '';
          const combined = upper + ' ' + nextUpper;
          const isCombined = SQL_BREAKS.has(combined);
          const clause = isCombined ? combined : upper;
          if (SQL_BREAKS.has(clause)) word = clause;
          else if (SQL_CLAUSES.has(upper)) word = upper;
          if (SQL_BREAKS.has(clause) && result.trim() !== '') result += '\n';
          result += (result.endsWith('\n') || result === '' ? '' : ' ') + word;
          if (isCombined) index += 1;
        }
      }
      return result.replace(/[ \t]+$/gm, '').trim();
    }

    /** Conservative normalization for shell drafts: trim tails, collapse blank runs. */
    function formatShell(text) {
      return text.split('\n').map(line => line.replace(/[ \t]+$/, ''))
        .join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    /** Validate a draft according to its format. Returns an issue or null. */
    function validateDraft(text, lang) {
      if (text.trim() === '' || text.length > FORMAT_LIMIT) return null;
      if (lang === 'json') {
        try {
          JSON.parse(text);
          return null;
        } catch (error) {
          return jsonIssue(text, error);
        }
      }
      if (lang === 'xml' || lang === 'html') return validateMarkup(text, lang === 'xml');
      if (VALIDATED.has(lang)) return validateCode(text, lang);
      return null;
    }

    /** Beautify a draft; returns { value } or { issue }. */
    function beautifyDraft(text, lang) {
      if (text.trim() === '') return { value: '' };
      if (text.length > FORMAT_LIMIT) return { issue: { key: 'issue.string', params: {} } };
      if (lang === 'json') return formatJson(text);
      if (lang === 'xml' || lang === 'html') return { value: formatMarkup(text) };
      if (lang === 'javascript' || lang === 'css') return { value: formatBraced(text, lang) };
      if (lang === 'python') return { value: formatPython(text) };
      if (lang === 'sql') return { value: formatSql(text) };
      if (lang === 'shell') return { value: formatShell(text) };
      return { value: text };
    }

    /* ------------------------------------------------------------------ *
     * Draft store                                                        *
     *                                                                    *
     * One plugin-owned document for the whole profile, kept apart from    *
     * the Sidebar's per-session layouts. Every mounted body shares this   *
     * store, so two panes showing the draft never drift apart.            *
     * ------------------------------------------------------------------ */

    function readStoredDraft() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === null) return null;
        const parsed = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null) return null;
        const text = typeof parsed.text === 'string' ? parsed.text : '';
        const lang = FORMAT_IDS.indexOf(parsed.lang) >= 0 ? parsed.lang : DEFAULT_FORMAT;
        const savedAt = typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : null;
        return { text, lang, savedAt };
      } catch (error) {
        return null;
      }
    }

    function createDraftStore() {
      const stored = readStoredDraft();
      let state = {
        text: stored === null ? '' : stored.text,
        lang: stored === null ? DEFAULT_FORMAT : stored.lang,
        savedAt: stored === null ? null : stored.savedAt,
        status: 'idle',
      };
      const listeners = new Set();
      let timer = null;

      const emit = () => {
        for (const listener of [...listeners]) {
          try {
            listener();
          } catch (error) {
            console.error('draft pad subscriber crashed:', error);
          }
        }
      };

      const flush = () => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        const savedAt = Date.now();
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
            text: state.text,
            lang: state.lang,
            savedAt,
          }));
          state = { ...state, savedAt, status: 'saved' };
        } catch (error) {
          state = { ...state, status: 'error' };
        }
        emit();
      };

      const schedule = () => {
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          flush();
        }, 400);
      };

      return {
        getState() {
          return state;
        },
        getText() {
          return state.text;
        },
        getLang() {
          return state.lang;
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        setText(text) {
          if (state.text === text) return;
          state = { ...state, text, status: 'saving' };
          emit();
          schedule();
        },
        setLang(lang) {
          if (state.lang === lang || FORMAT_IDS.indexOf(lang) < 0) return;
          state = { ...state, lang, status: 'saving' };
          emit();
          schedule();
        },
        dispose() {
          // Keep an unsaved keystroke: a plugin unload must not cost the draft.
          if (timer !== null) flush();
          listeners.clear();
        },
      };
    }

    /** Two-digit clock text, so the status line does not follow the active locale's format. */
    function formatTime(timestamp) {
      const date = new Date(timestamp);
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return hours + ':' + minutes;
    }

    /* ------------------------------------------------------------------ *
     * Components                                                         *
     * ------------------------------------------------------------------ */

    /** The document glyph used by the chip, the guide capsule and the plugin list. */
    function DraftGlyph({ size = 16 }) {
      const dimension = typeof size === 'number' && Number.isFinite(size) ? size : 16;
      return h('svg', {
        width: dimension,
        height: dimension,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        focusable: false,
        style: { display: 'block', flex: '0 0 auto' },
      },
      h('path', {
        d: 'M3.6 2.2h5.9l3 3v8.6a.9.9 0 0 1-.9.9H3.6a.9.9 0 0 1-.9-.9V3.1a.9.9 0 0 1 .9-.9Z',
        stroke: 'currentColor',
        strokeWidth: 1.2,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M9.2 2.4v3.2h3.2',
        stroke: 'currentColor',
        strokeWidth: 1.2,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M5.4 8.6h5.2M5.4 11h3.4',
        stroke: 'currentColor',
        strokeWidth: 1.2,
        strokeLinecap: 'round',
      }));
    }

    function Chevron() {
      return h('svg', {
        width: 10,
        height: 10,
        viewBox: '0 0 10 10',
        fill: 'none',
        'aria-hidden': true,
        focusable: false,
        style: { display: 'block' },
      }, h('path', {
        d: 'M2.4 4 5 6.6 7.6 4',
        stroke: 'currentColor',
        strokeWidth: 1.2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }));
    }

    /** Subscribe one body to the shared draft store. */
    function useDraftState(store) {
      const [state, setState] = useState(store.getState);
      useEffect(() => store.subscribe(() => { setState(store.getState()); }), [store]);
      return state;
    }

    /**
     * The tab body. A guard only: the hooks live in DraftEditor, so no hook is
     * ever skipped on a render that has no store.
     * @param {object} props - the slot's locale `t` and this plugin's injected store.
     */
    function DraftBody(props) {
      if (props.draft === undefined || props.draft === null) return null;
      return h(DraftEditor, props);
    }

    /**
     * The pad itself: the format row, the highlighted editor and the copy action.
     * @param {object} props - the slot's locale `t` and this plugin's injected store.
     */
    function DraftEditor(props) {
      const t = typeof props.t === 'function' ? props.t : key => key;
      const draft = props.draft;

      const state = useDraftState(draft);
      const areaRef = useRef(null);
      const feedbackTimer = useRef(null);
      const [feedback, setFeedback] = useState(null);

      useEffect(() => () => {
        if (feedbackTimer.current !== null) {
          clearTimeout(feedbackTimer.current);
          feedbackTimer.current = null;
        }
      }, []);

      const { runs, paused: highlightPaused } = useMemo(
        () => highlightInfo(state.text, state.lang),
        [state.text, state.lang],
      );

      // Real-time validation: only for the strict formats, and debounced by
      // the natural render cadence. An empty or oversized draft is skipped.
      const issue = useMemo(() => validateDraft(state.text, state.lang), [state.text, state.lang]);
      const issueText = issue === null ? '' : t(issue.key, issue.params || {});

      const settleFeedback = useCallback((kind, failed) => {
        setFeedback(kind);
        if (feedbackTimer.current !== null) clearTimeout(feedbackTimer.current);
        // A copy failure is the user's only recovery instruction, so keep it
        // readable long enough to act on (and it clears on the next feedback).
        feedbackTimer.current = setTimeout(() => {
          feedbackTimer.current = null;
          setFeedback(null);
        }, failed ? 6000 : 1800);
        if (failed) {
          const area = areaRef.current;
          if (area !== null) {
            area.focus();
            area.select();
          }
        }
      }, []);

      const copy = useCallback(() => {
        const value = draft.getText();
        if (!value) return;
        const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
        if (clipboard !== undefined && clipboard !== null && typeof clipboard.writeText === 'function') {
          clipboard.writeText(value).then(
            () => { settleFeedback('copied', false); },
            () => { settleFeedback('copyFailed', true); },
          );
          return;
        }
        settleFeedback('copyFailed', true);
      }, [draft, settleFeedback]);

      const onChange = useCallback((event) => {
        draft.setText(event.target.value);
      }, [draft]);

      const onFormatChange = useCallback((event) => {
        draft.setLang(event.target.value);
      }, [draft]);

      const beautify = useCallback(() => {
        const value = draft.getText();
        if (!value) return;
        const result = beautifyDraft(value, draft.getLang());
        if (result.issue !== undefined) {
          settleFeedback('beautifyFailed', false);
          return;
        }
        if (result.value === value) {
          settleFeedback('beautified', false);
          return;
        }
        draft.setText(result.value);
        settleFeedback('beautified', false);
      }, [draft, settleFeedback]);

      let statusText;
      let tone = 'muted';
      if (feedback === 'copied') {
        statusText = t('status.copied');
        tone = 'ok';
      } else if (feedback === 'beautified') {
        statusText = t('status.beautified');
        tone = 'ok';
      } else if (feedback === 'beautifyFailed') {
        statusText = t('status.beautifyFailed');
        tone = 'error';
      } else if (feedback === 'copyFailed') {
        statusText = t('status.copyFailed');
        tone = 'error';
      } else if (issueText !== '') {
        statusText = issueText;
        tone = 'error';
      } else if (state.status === 'error') {
        statusText = t('status.error');
        tone = 'error';
      } else if (state.status === 'saving') {
        statusText = t('status.saving');
      } else if (state.savedAt !== null) {
        statusText = t('status.savedAt', { time: formatTime(state.savedAt) });
      }
      // A paused highlighter outranks the quiet "saved" line: without this the
      // format selector would silently stop matching what the user sees.
      if (!statusText && highlightPaused) {
        statusText = t('status.highlightOff');
        tone = 'muted';
      }

      return h('div', {
        className: 'dsh-draft-pane',
        'data-invalid': issue !== null ? '' : undefined,
      },
        h('div', { className: 'dsh-draft-bar' },
          h('div', { className: 'dsh-draft-format' },
            h('select', {
              className: 'dsh-draft-select',
              value: state.lang,
              'aria-label': t('format.label'),
              title: t('format.label'),
              onChange: onFormatChange,
            }, FORMATS.map(format => h('option', { key: format.id, value: format.id }, t(format.key)))),
            h('span', { className: 'dsh-draft-chevron' }, h(Chevron)),
          ),
          h('span', {
            className: 'dsh-draft-status',
            'data-tone': tone,
            title: statusText || undefined,
            role: 'status',
            'aria-live': 'polite',
          }, statusText),
          BEAUTIFIABLE.has(state.lang) && h('button', {
            type: 'button',
            className: 'dsh-draft-beautify',
            disabled: state.text === '' || issue !== null,
            title: t('action.beautify.title'),
            onClick: beautify,
          }, t('action.beautify')),
          h('button', {
            type: 'button',
            className: 'dsh-draft-copy',
            disabled: state.text === '',
            onClick: copy,
          }, t('action.copy')),
        ),
        h('div', { className: 'dsh-draft-surface' },
          h('div', { className: 'dsh-draft-stack' },
            h('pre', {
              className: 'dsh-draft-highlight',
              'aria-hidden': true,
              children: runs.length === 0
                ? ''
                : runs.map((run, position) => h(
                  'span',
                  { key: position, className: run.cls === undefined ? undefined : 'dsh-draft-tok-' + run.cls },
                  run.text,
                )),
            }),
            h('textarea', {
              ref: areaRef,
              className: 'dsh-draft-input',
              value: state.text,
              placeholder: t('editor.placeholder'),
              spellCheck: false,
              autoComplete: 'off',
              autoCorrect: 'off',
              autoCapitalize: 'off',
              wrap: 'soft',
              'aria-label': t('tab.title'),
              onChange,
            }),
          ),
        ),
      );
    }

    /** The chip title: the document glyph before the name captured when the tab opened. */
    function DraftTitle(props) {
      const useTabInfo = props.useTabInfo;
      const info = typeof useTabInfo === 'function' ? useTabInfo() : undefined;
      const title = info === undefined ? '' : info.tab.title;
      return h('span', { className: 'dsh-draft-chip' },
        h(DraftGlyph, { size: 14 }),
        h('span', { className: 'dsh-draft-chip-label' }, title));
    }

    /* ------------------------------------------------------------------ *
     * Styles                                                             *
     *                                                                    *
     * Host tokens only: every colour comes from a --dsw-alias-* or        *
     * --shiki-token-* custom property, so light and dark themes follow.   *
     * ------------------------------------------------------------------ */

    const CSS = `
.dsh-draft-pane {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  height: 100%;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
}

.dsh-draft-pane[data-invalid] .dsh-draft-surface {
  box-shadow: inset 2px 0 0 var(--dsw-alias-label-error);
}

.dsh-draft-bar {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  height: 38px;
  padding: 0 6px 0 12px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3);
}

.dsh-draft-format {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  min-width: 0;
}

.dsh-draft-select {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  max-width: 148px;
  height: 24px;
  margin: 0;
  padding: 0 20px 0 8px;
  border: 0.5px solid transparent;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  cursor: pointer;
}

.dsh-draft-select:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-draft-select:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.dsh-draft-select option {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-draft-chevron {
  position: absolute;
  right: 5px;
  display: flex;
  color: var(--dsw-alias-label-tertiary);
  pointer-events: none;
}

.dsh-draft-status {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.dsh-draft-status[data-tone='ok'] {
  color: var(--dsw-alias-state-success-primary);
}

.dsh-draft-status[data-tone='error'] {
  color: var(--dsw-alias-label-error);
}

.dsh-draft-copy {
  flex: 0 0 auto;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  transition: background-color 120ms ease, opacity 120ms ease;
}

@media (hover: hover) {
  .dsh-draft-copy:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
}

.dsh-draft-copy:active:not(:disabled) {
  opacity: 0.86;
}

.dsh-draft-copy:disabled {
  cursor: default;
  opacity: 0.4;
}

.dsh-draft-copy:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}

.dsh-draft-beautify {
  flex: 0 0 auto;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, opacity 120ms ease;
}

@media (hover: hover) {
  .dsh-draft-beautify:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}

.dsh-draft-beautify:active:not(:disabled) {
  opacity: 0.86;
}

.dsh-draft-beautify:disabled {
  cursor: default;
  opacity: 0.4;
}

.dsh-draft-beautify:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}

.dsh-draft-surface {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.dsh-draft-stack {
  position: relative;
  min-height: 100%;
}

.dsh-draft-highlight,
.dsh-draft-input {
  box-sizing: border-box;
  margin: 0;
  padding: 12px 16px;
  border: 0;
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: 1.65;
  letter-spacing: 0;
  tab-size: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.dsh-draft-highlight {
  display: block;
  color: var(--dsw-alias-label-primary);
  pointer-events: none;
}

.dsh-draft-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent;
  color: transparent;
  -webkit-text-fill-color: transparent;
  caret-color: var(--dsw-alias-label-primary);
  outline: none;
  resize: none;
}

.dsh-draft-input::placeholder {
  color: var(--dsw-alias-label-tertiary);
  -webkit-text-fill-color: var(--dsw-alias-label-tertiary);
}

.dsh-draft-input::selection {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 26%, transparent);
}

.dsh-draft-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.dsh-draft-chip-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-draft-tok-comment { color: var(--shiki-token-comment); font-style: italic; }
.dsh-draft-tok-string { color: var(--shiki-token-string); }
.dsh-draft-tok-key { color: var(--shiki-token-parameter); font-weight: 600; }
.dsh-draft-tok-number { color: var(--shiki-token-constant); }
.dsh-draft-tok-keyword { color: var(--shiki-token-keyword); }
.dsh-draft-tok-function { color: var(--shiki-token-function); }
.dsh-draft-tok-constant { color: var(--shiki-token-constant); }
.dsh-draft-tok-param { color: var(--shiki-token-parameter); }
.dsh-draft-tok-punct { color: var(--shiki-token-punctuation); }
.dsh-draft-tok-link { color: var(--shiki-token-link); }
.dsh-draft-tok-heading { color: var(--shiki-token-function); font-weight: 600; }
.dsh-draft-tok-bold { font-weight: 600; }
.dsh-draft-tok-italic { font-style: italic; }
.dsh-draft-tok-code {
  color: var(--shiki-token-string);
  background: var(--dsw-alias-markdown-inline-code);
  border-radius: 3px;
}
`;

    /** Attach the sheet to the document; the returned disposer removes it. */
    function installStyles() {
      if (typeof document === 'undefined' || document.head === null) return () => {};
      const element = document.createElement('style');
      element.setAttribute('data-dsh-draft-pad', '');
      element.textContent = CSS;
      document.head.appendChild(element);
      return () => {
        element.remove();
      };
    }

    /* ------------------------------------------------------------------ *
     * Plugin                                                             *
     * ------------------------------------------------------------------ */

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],

      /**
       * Register the tab type, its body and chip title, and show it once in the
       * Session on screen.
       * @param {object} ctx - the client root context.
       */
      apply(ctx) {
        const t = ctx.locale.bind(NS);

        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'draft-pad: dictionaries');
        ctx.effect(() => installStyles(), 'draft-pad: styles');

        const store = createDraftStore();
        ctx.effect(() => () => { store.dispose(); }, 'draft-pad: draft store');

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: PACKAGE,
          kind: KIND,
          title: () => t('tab.title'),
          guide: [{
            id: 'draft',
            order: 60,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
            icon: DraftGlyph,
          }],
        }), 'draft-pad: tab type');

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: PACKAGE,
          locale: NS,
          inject: () => ({ draft: store }),
        }, DraftBody)), 'draft-pad: tab body');

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: PACKAGE,
        }, DraftTitle)), 'draft-pad: tab title');

        // Show the pad once in the Session on screen, then leave it to the user:
        // a tab they close stays closed, and the guide capsule reopens it later.
        // The disposer stops the subscriptions and the retry timer before it
        // closes this plugin's own tabs, so nothing reopens on the way out.
        ctx.effect(() => {
          let settled = false;
          let attempts = 0;
          let timer = null;
          let stopMounted = null;
          let stopOpenTabs = null;

          const stopWatching = () => {
            if (timer !== null) {
              clearTimeout(timer);
              timer = null;
            }
            if (stopMounted !== null) {
              stopMounted();
              stopMounted = null;
            }
            if (stopOpenTabs !== null) {
              stopOpenTabs();
              stopOpenTabs = null;
            }
          };

          const settle = () => {
            settled = true;
            stopWatching();
          };

          function schedule() {
            if (settled || timer !== null) return;
            attempts += 1;
            if (attempts > MAX_OPEN_ATTEMPTS) {
              settle();
              return;
            }
            timer = setTimeout(() => {
              timer = null;
              attempt();
            }, 160);
          }

          function attempt() {
            if (settled) return;
            const sessionId = ctx.sidebarRight.mounted.getSnapshot();
            if (sessionId === undefined) return;
            const open = ctx.sidebarRight.openTabs.getSnapshot();
            for (const tab of open) {
              if (tab.kind === KIND && tab.sessionId === sessionId) {
                settle();
                return;
              }
            }
            try {
              ctx.sidebarRight.openTab(KIND);
              settle();
            } catch (error) {
              // The on-screen Session's surface may not be minted yet.
              schedule();
            }
          }

          stopMounted = ctx.sidebarRight.mounted.subscribe(() => { attempt(); });
          stopOpenTabs = ctx.sidebarRight.openTabs.subscribe(() => { attempt(); });
          attempt();

          return () => {
            stopWatching();
            const open = ctx.sidebarRight.openTabs.getSnapshot();
            for (const tab of open) {
              if (tab.kind !== KIND) continue;
              try {
                ctx.sidebarRight.closeIn(tab.sessionId, tab.tabId);
              } catch (error) {
                // A Session whose surface is not adopted here keeps its saved
                // layout; the Sidebar owns that cleanup.
              }
            }
          };
        }, 'draft-pad: open in the on-screen session');
      },
    };
  },
});
