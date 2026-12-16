export const linkClassName = "text-[#edab00] hover:text-[#edab00]/80";

const isHTML = (description: string) =>
  /<\/?(a|br|p|div|span|b|i|u|strong|em|ul|ol|li|h\d|html|body)\b[^>]*>/i.test(
    description,
  );

const decodeEntities = (html: string) =>
  html
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([\da-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, decimal: string) =>
      String.fromCodePoint(Number(decimal)),
    )
    .replace(/&amp;/gi, "&");

/**
 * An event's description to edit, where calendars have plain text or HTML. Of
 * its formatting, that's what toHTML knows.
 */
export function toMarkdown(description: string) {
  if (!isHTML(description)) return description;

  // Around the text of each line, as it can't have spaces on its inside
  const mark = (mark: string) => (_: string, _tag: string, text: string) =>
    text.replace(/\S(?:.*\S)?/g, `${mark}$&${mark}`);
  return decodeEntities(
    description
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h\d|tr)>/gi, "$&\n")
      .replace(
        /\n?<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi,
        (_, tag: string, items: string) => {
          let number = 0;
          return `${items.replace(/\s*<li\b[^>]*>\s*/gi, () =>
            tag.toLowerCase() === "ol" ? `\n${++number}. ` : "\n- ",
          )}\n`;
        },
      )
      .replace(/<(b|strong|h\d)\b[^>]*>([\s\S]*?)<\/\1>/gi, mark("**"))
      .replace(/<(i|em)\b[^>]*>([\s\S]*?)<\/\1>/gi, mark("*"))
      .replace(/<u\b[^>]*>/gi, "<u>")
      .replace(
        /<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>(?=(<a\b|[\p{L}\d])?)/giu,
        (_, _quote, href: string, html: string, isFollowed?: string) => {
          const text = html
            .replace(/<[^>]*>/g, "")
            .replace(/\s+/g, " ")
            .trim();
          if (!/^(https?|mailto|tel):/i.test(href)) return text;
          return !isFollowed && (!text || text === href)
            ? href
            : `[${text || href}](${href.replace(/\s/g, "%20").replaceAll(")", "%29")})`;
        },
      )
      // Not <https://…>, which Outlook puts after a link's text
      .replace(/<\/?(?!u>)[a-z][a-z\d]*\b[^>]*>/gi, ""),
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Markdown as HTML: **bold**, *italic*, <u>underlined</u>, [links](https://…)
 * and lists with "- " or "1. ". Or plain text, with just the links written out
 * in it. Safe to render, as any other HTML in it is escaped.
 */
export function toHTML(text: string, { isPlain = false } = {}) {
  // Not to be taken for the * of italics
  const escapeURL = (url: string) => url.replaceAll("*", "&#42;");
  const html = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replace(
      /(?:\[((?:[^[\]\n]|\[[^[\]\n]*\])+)\]\(((?:https?|mailto|tel):[^\s)]+)\))|(?:&lt;)?((?:https?:\/\/|mailto:)(?:(?!&(?:lt|gt|quot);)\S)*(?<!['.,;:!?)\]]))(?:&gt;)?/gi,
      (match, label?: string, href?: string, url?: string) => {
        if (url) {
          // Apart from the text it's in brackets after
          const space = match.startsWith("&lt;") ? " " : "";
          return `${space}<a href="${escapeURL(url)}">${escapeURL(url)}</a>`;
        }
        return isPlain ? match : `<a href="${escapeURL(href!)}">${label!}</a>`;
      },
    );
  return (
    isPlain
      ? html
      : html
          .replace(/&lt;(\/?)u&gt;/g, "<$1u>")
          .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)/g, "<b>$1</b>")
          .replace(/\*(?=\S)(.+?)(?<=\S)\*/g, "<i>$1</i>")
          .replace(
            /(?:^- .*(?:\n|$))+/gm,
            (list) => `<ul>${list.replace(/^- (.*)\n?/gm, "<li>$1</li>")}</ul>`,
          )
          .replace(
            /^1\. .*(?:\n\d+\. .*)+\n?/gm,
            (list) =>
              `<ol>${list.replace(/^\d+\. (.*)\n?/gm, "<li>$1</li>")}</ol>`,
          )
  ).replaceAll("\n", "<br>");
}

/** How much formatting Markdown has, apart from links written out */
const countFormatting = (markdown: string) =>
  toHTML(markdown).match(/<(?:b|i|u|ul|ol)>|<a href="([^"]*)">(?!\1<)/g)
    ?.length ?? 0;

/**
 * Edited Markdown as the event's description. Plain text stays that unless
 * formatting was added, as what looks like it in there may not be meant so.
 */
export const fromMarkdown = (markdown: string, description: string) =>
  countFormatting(markdown) >
  (isHTML(description) ? 0 : countFormatting(description))
    ? toHTML(markdown)
    : markdown;

/** An event's description, which can be anyone's, so only as toHTML has it */
export function EventDescription({ description }: { description: string }) {
  const html = isHTML(description)
    ? toHTML(toMarkdown(description))
    : // Teams and the like pad invites with blank lines
      toHTML(description.replace(/\n{3,}/g, "\n\n"), { isPlain: true });
  return (
    <div
      className="text-sm [overflow-wrap:anywhere] [&_a]:text-[#edab00] [&_a]:hover:text-[#edab00]/80 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
      // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
      dangerouslySetInnerHTML={{
        __html: html.replaceAll(
          "<a ",
          '<a target="_blank" rel="noopener noreferrer" ',
        ),
      }}
    />
  );
}
