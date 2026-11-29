/** Request handler signature for route callbacks. */
export type RequestHandler = (
  request: Request,
  patternResult: URLPatternResult,
) => Response | Promise<Response>;

/** Route tuple pairing a URLPattern with its handler. */
export type Route = [URLPattern, RequestHandler];

/** Metadata describing a classless CSS framework entry. */
export interface Framework {
  name: string;
  htmlUrl: string;
  cssUrl: string;
  siteUrl: string;
}
