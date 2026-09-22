interface TeosferIconProps {
  size?: number;
  className?: string;
  isActive?: boolean;
}

/**
 * BUGÜN
 */
export function TeosferHomeIcon({
  size = 24,
  className = "",
  isActive = false,
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {isActive ? (
        <>
          <path
            d="M12 2.45L3.7 9.35V19.15C3.7 20.12 4.48 20.9 5.45 20.9H18.55C19.52 20.9 20.3 20.12 20.3 19.15V9.35L12 2.45Z"
            fill="currentColor"
          />
          <path
            d="M10.55 20.9V16.25C10.55 15.79 10.92 15.42 11.38 15.42H12.62C13.08 15.42 13.45 15.79 13.45 16.25V20.9H10.55Z"
            fill="white"
          />
        </>
      ) : (
        <>
          <path
            d="M12 2.85L4.05 9.45V19C4.05 19.88 4.77 20.6 5.65 20.6H18.35C19.23 20.6 19.95 19.88 19.95 19V9.45L12 2.85Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.55 20.4V16.25C10.55 15.82 10.9 15.47 11.33 15.47H12.67C13.1 15.47 13.45 15.82 13.45 16.25V20.4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

/**
 * KEŞFET
 */
export function TeosferExploreIcon({
  size = 24,
  className = "",
  isActive = false,
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="12"
        cy="12"
        r="8.65"
        stroke="currentColor"
        strokeWidth={isActive ? 2 : 1.85}
      />
      <path
        d="M16.15 7.85L13.15 13.15L7.85 16.15L10.85 10.85L16.15 7.85Z"
        fill={isActive ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={isActive ? 1.35 : 1.55}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.85 10.85L13.15 13.15"
        stroke={isActive ? "white" : "currentColor"}
        strokeWidth={isActive ? 1 : 1.15}
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * DÜELLO
 */
export function TeosferDuelIcon({
  size = 24,
  className = "",
  isActive = false,
}: TeosferIconProps) {
  const bladeFill = isActive ? "currentColor" : "none";
  const bladeStroke = isActive ? 1.15 : 1.45;
  const detailStroke = isActive ? 1.85 : 1.65;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M8.35 14.9L15.35 7.9L19.65 4.35L16.1 8.65L9.1 15.65L8.35 14.9Z"
        fill={bladeFill}
        stroke="currentColor"
        strokeWidth={bladeStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.75 13.7L10.35 17.3"
        stroke="currentColor"
        strokeWidth={detailStroke}
        strokeLinecap="round"
      />
      <path
        d="M8.1 16.9L5.55 19.45"
        stroke="currentColor"
        strokeWidth={detailStroke}
        strokeLinecap="round"
      />
      <path
        d="M4.9 20.1L5.55 19.45"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />

      <path
        d="M15.65 14.9L8.65 7.9L4.35 4.35L7.9 8.65L14.9 15.65L15.65 14.9Z"
        fill={bladeFill}
        stroke="currentColor"
        strokeWidth={bladeStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.25 13.7L13.65 17.3"
        stroke="currentColor"
        strokeWidth={detailStroke}
        strokeLinecap="round"
      />
      <path
        d="M15.9 16.9L18.45 19.45"
        stroke="currentColor"
        strokeWidth={detailStroke}
        strokeLinecap="round"
      />
      <path
        d="M19.1 20.1L18.45 19.45"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * PROFİL
 */
export function TeosferProfileIcon({
  size = 24,
  className = "",
  isActive = false,
}: TeosferIconProps) {
  const strokeWidth = isActive ? 2.1 : 1.9;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="12"
        cy="7.15"
        r="3.15"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M4.85 19.9C5.2 16.25 7.9 13.75 12 13.75C16.1 13.75 18.8 16.25 19.15 19.9"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * AI KOÇ
 */
export function TeosferBrainIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M10.9 5.15C10.25 3.95 8.55 3.55 7.45 4.4C6.5 4.15 5.45 4.55 4.9 5.4C4.3 6.3 4.35 7.4 4.85 8.2C3.75 8.75 3.25 10 3.65 11.1C3.05 12.2 3.35 13.65 4.35 14.4C4.15 15.7 5.1 16.9 6.35 17.1C6.7 18.4 8.15 19.05 9.35 18.45C9.8 19.05 10.35 19.4 10.9 19.45V5.15Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.1 5.15C13.75 3.95 15.45 3.55 16.55 4.4C17.5 4.15 18.55 4.55 19.1 5.4C19.7 6.3 19.65 7.4 19.15 8.2C20.25 8.75 20.75 10 20.35 11.1C20.95 12.2 20.65 13.65 19.65 14.4C19.85 15.7 18.9 16.9 17.65 17.1C17.3 18.4 15.85 19.05 14.65 18.45C14.2 19.05 13.65 19.4 13.1 19.45V5.15Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.9 7.4C9.8 7.2 9 7.75 8.7 8.6"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M13.1 7.4C14.2 7.2 15 7.75 15.3 8.6"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M10.9 12C9.7 11.75 8.75 12.45 8.55 13.45"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M13.1 12C14.3 11.75 15.25 12.45 15.45 13.45"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M12 5V19"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * GÜNLÜK 10
 */
export function TeosferTargetIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="10.5"
        cy="13.5"
        r="6.6"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <circle
        cx="10.5"
        cy="13.5"
        r="3.35"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <circle
        cx="10.5"
        cy="13.5"
        r="1.15"
        fill="currentColor"
      />
      <path
        d="M18.9 4.9L11.35 12.45"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M16.25 4.9H18.9V7.55"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * HATA TEKRARLARI
 *
 * Referanstaki yükselen üç bar.
 */
export function TeosferReviewIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="4"
        y="13"
        width="3.4"
        height="7"
        rx="1.4"
        fill="currentColor"
        opacity="0.72"
      />
      <rect
        x="10.3"
        y="9.2"
        width="3.4"
        height="10.8"
        rx="1.4"
        fill="currentColor"
        opacity="0.86"
      />
      <rect
        x="16.6"
        y="4.6"
        width="3.4"
        height="15.4"
        rx="1.4"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * ZAYIF BRANŞ
 *
 * Kalkan + merkez hedef.
 */
export function TeosferShieldIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 3.1L19.2 5.75V10.8C19.2 15.35 16.35 18.7 12 21C7.65 18.7 4.8 15.35 4.8 10.8V5.75L12 3.1Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="11.2"
        r="3.35"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <circle
        cx="12"
        cy="11.2"
        r="1.15"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * HATA DEFTERİ
 *
 * Keşfet ekranı için:
 * - spiralli defter metaforu
 * - solda binding halkaları
 * - içeride sade hata / kayıt çizgileri
 * - 20–24px'de net okunacak geometri
 */
export function TeosferNotebookIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* Defter gövdesi */}
      <rect
        x="6.2"
        y="3.5"
        width="13.3"
        height="17"
        rx="2.2"
        stroke="currentColor"
        strokeWidth="1.65"
      />

      {/* Spiral omurga */}
      <path
        d="M6.2 6H4.55"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />

      <path
        d="M6.2 9.7H4.55"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />

      <path
        d="M6.2 13.4H4.55"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />

      <path
        d="M6.2 17.1H4.55"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />

      {/* İç kayıt çizgileri */}
      <path
        d="M10 8H16"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      <path
        d="M10 11.5H15"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      <path
        d="M10 15H13.9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Küçük hata / tekrar işareti */}
      <circle
        cx="16.15"
        cy="16.1"
        r="1.55"
        stroke="currentColor"
        strokeWidth="1.35"
      />

      <path
        d="M16.15 15.25V16.15L16.8 16.55"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}