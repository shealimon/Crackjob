declare module "word-extractor" {
  type WordPartOptions = {
    filterUnicode?: boolean;
    includeFooters?: boolean;
    includeHeadersAndFooters?: boolean;
    includeBody?: boolean;
  };

  export default class WordExtractor {
    extract(source: string | Buffer): Promise<{
      getBody(options?: WordPartOptions): string;
      getFootnotes(options?: WordPartOptions): string;
      getEndnotes(options?: WordPartOptions): string;
      getHeaders(options?: WordPartOptions): string;
      getTextboxes(options?: WordPartOptions): string;
    }>;
  }
}
