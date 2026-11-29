import Image from "next/image";

export type TeosferLogoVariant =
  | "mark"
  | "wordmark";

interface TeosferLogoProps {
  variant?: TeosferLogoVariant;
  className?: string;
  markSize?: number;
  wordmarkSize?: number;
}

interface TeosferMarkProps {
  size?: number;
  className?: string;
  title?: string;
  decorative?: boolean;
}

const MARK_WIDTH = 662;
const MARK_HEIGHT = 533;

const WORDMARK_WIDTH = 1132;
const WORDMARK_HEIGHT = 164;

export function TeosferMark({
  size = 44,
  className = "",
  title = "TEOSFER",
  decorative = false,
}: TeosferMarkProps) {
  const width = Math.round(
    size * (MARK_WIDTH / MARK_HEIGHT)
  );

  return (
    <span
      className={[
        "inline-flex shrink-0 items-center justify-center",
        className,
      ].join(" ")}
      aria-hidden={decorative ? true : undefined}
    >
      <Image
        src="/brand/teosfer-mark.svg"
        alt={decorative ? "" : title}
        width={width}
        height={size}
        style={{
          width,
          height: size,
        }}
        className="block shrink-0 object-contain dark:brightness-0 dark:invert"
      />
    </span>
  );
}

export default function TeosferLogo({
  variant = "wordmark",
  className = "",
  markSize = 44,
  wordmarkSize = 18,
}: TeosferLogoProps) {
  if (variant === "mark") {
    return (
      <TeosferMark
        size={markSize}
        className={className}
      />
    );
  }

  const width = Math.round(
    wordmarkSize *
      (WORDMARK_WIDTH / WORDMARK_HEIGHT)
  );

  return (
    <span
      className={[
        "inline-flex shrink-0 items-center justify-center",
        className,
      ].join(" ")}
    >
      <Image
        src="/brand/teosfer-wordmark.svg"
        alt="TEOSFER"
        width={width}
        height={wordmarkSize}
        style={{
          width,
          height: wordmarkSize,
        }}
        className="block shrink-0 object-contain dark:brightness-0 dark:invert"
      />
    </span>
  );
}