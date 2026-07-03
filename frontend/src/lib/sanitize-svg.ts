import DOMPurify from "dompurify";

/** Sanitize diagram SVG markup before inlining into the DOM. */
export function sanitizeSvgMarkup(svg: string): string {
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
  });
}
