import Image from "next/image";

type OfficialBrandLogoProps = {
  className?: string;
  width?: number;
  priority?: boolean;
};

export default function OfficialBrandLogo({
  className = "",
  width = 76,
  priority = false,
}: OfficialBrandLogoProps) {
  return (
    <Image
      src="/brand/teosfer-full-logo.svg"
      alt="TEOSFER — Daha Derin · Daha İleri"
      width={width}
      height={width}
      priority={priority}
      className={`h-auto w-auto object-contain ${className}`}
    />
  );
}