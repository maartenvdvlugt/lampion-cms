/** Turns rich text and photos into HTML. Every text goes through React, so it can't contain code. */
import { audienceOfUpload, type Block, type Image, type TextPart, type TextPiece } from '@lampion-cms/core';
import Link from 'next/link';
import { Fragment, type ComponentProps, type ReactNode } from 'react';

type Of<Type extends Block['type']> = Extract<Block, { type: Type }>;
/** Your own HTML for a kind of block. The others keep the standard one. */
export type Blocks = { [Type in Block['type']]?: (block: Of<Type>) => ReactNode };
export type AddressOf = (image: Image) => string | null;

export interface PhotoProps extends Omit<ComponentProps<'img'>, 'src' | 'alt' | 'width' | 'height'> {
  image: Image | null;
  /** True for the large photo at the top of a page, so it loads first. */
  first?: boolean;
}

/** For a photo that only members may see. */
type Protected = (path: string, more: Omit<ComponentProps<'img'>, 'src'>) => ReactNode;

export const photoWith = (addressOf: AddressOf, showProtected: Protected) =>
  function Photo({ image, first = false, ...more }: PhotoProps) {
    if (!image) return null;
    const about = {
      // With these, the page doesn't jump when the photo arrives.
      ...(image.width !== null && image.height !== null && { width: image.width, height: image.height }),
      ...more,
      alt: image.decorative ? '' : image.alt,
    };
    if (image.source === 'upload' && audienceOfUpload(image.path) !== 'public') return showProtected(image.path, about);
    const src = addressOf(image);
    if (src === null) return null;
    return <img {...(first ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })} {...about} src={src} />;
  };

export interface RichTextProps {
  blocks: readonly Block[];
  show?: Blocks;
}

export const richTextWith = (Photo: ReturnType<typeof photoWith>) =>
  function RichText({ blocks, show = {} }: RichTextProps) {
    return blocks.map((block) => {
      const own = show[block.type] as ((block: Block) => ReactNode) | undefined;
      return <Fragment key={block.id}>{own ? own(block) : standard(block, Photo)}</Fragment>;
    });
  };

function standard(block: Block, Photo: ReturnType<typeof photoWith>): ReactNode {
  switch (block.type) {
    case 'text':
      return block.parts.map((part, i) => <Part key={i} part={part} />);
    case 'image':
      return block.image && (
        <figure>
          <Photo image={block.image} />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    case 'quote':
      return (
        <figure>
          <blockquote>{block.text}</blockquote>
          {block.source && <figcaption>{block.source}</figcaption>}
        </figure>
      );
    case 'button':
      return block.link && (
        <p>
          <To href={block.link} className="button">
            {block.label}
          </To>
        </p>
      );
  }
}

function Part({ part }: { part: TextPart }) {
  if (part.type === 'list') {
    const List = part.style === 'number' ? 'ol' : 'ul';
    return (
      <List>
        {part.items.map((item, i) => (
          <li key={i}>
            <Pieces text={item.text} />
          </li>
        ))}
      </List>
    );
  }
  // A screen reader would stop at an empty heading.
  if (part.text.every(({ text }) => text.trim() === '')) return null;
  const Tag = part.type === 'paragraph' ? 'p' : part.level === 2 ? 'h2' : 'h3';
  return (
    <Tag>
      <Pieces text={part.text} />
    </Tag>
  );
}

const Pieces = ({ text }: { text: readonly TextPiece[] }) =>
  text.map((piece, i) => {
    let shown: ReactNode = piece.text;
    if (piece.italic) shown = <em>{shown}</em>;
    if (piece.bold) shown = <strong>{shown}</strong>;
    return <Fragment key={i}>{piece.link ? <To href={piece.link}>{shown}</To> : shown}</Fragment>;
  });

/** Pages of this website open without loading everything again. `parseItem` already checked the link. */
const To = ({ href, ...more }: { href: string; className?: string; children: ReactNode }) =>
  href.startsWith('/') ? <Link href={href} {...more} /> : <a href={href} {...more} />;
