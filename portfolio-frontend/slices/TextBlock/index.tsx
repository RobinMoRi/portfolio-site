import { Content } from "@prismicio/client";
import { PrismicRichText, SliceComponentProps } from "@prismicio/react";

/**
 * Props for `TextBlock`.
 */
export type TextBlockProps = SliceComponentProps<Content.TextBlockSlice>;

/**
 * Component for "TextBlock" Slices.
 *
 * Kept so the older AboutMe and footer documents still render in the slice
 * simulator. The new home page doesn't use slices.
 */
const TextBlock = ({ slice }: TextBlockProps) => {
  return (
    <section
      data-slice-type={slice.slice_type}
      data-slice-variation={slice.variation}
      className="prose-text"
    >
      <PrismicRichText field={slice.primary.textblock} />
    </section>
  );
};

export default TextBlock;
